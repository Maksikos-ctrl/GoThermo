import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import type { Message } from '../../types';

// jsdom has no PointerEvent: without this clientX would be lost.
if (!(window as any).PointerEvent) {
  class PE extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: any = {}) { super(type, init); this.pointerId = init.pointerId ?? 1; }
  }
  (window as any).PointerEvent = PE;
}

const getData = vi.fn();
vi.mock('../../services/api', () => ({
  api: {
    files: { getData: (id: string) => getData(id), saveToDisk: vi.fn() },
    gifs: { enabled: () => Promise.resolve(false) },
  },
}));

import { MessageItem } from '../MessageItem';
import { MessageComposer } from '../MessageComposer';

const base: Message = {
  id: 'm1', channel: 'general', reactions: {}, user: 'bob', text: '',
  timestamp: '2026-01-01T12:00:00Z', isFile: true, fileId: 'f1', fileSize: 4096,
};

function showMessage(m: Partial<Message>) {
  const noop = () => {};
  return render(
    <MessageItem
      message={{ ...base, ...m }}
      currentUser="alice"
      onAddReaction={noop}
      onEditMessage={noop}
      onDeleteMessage={noop}
      knownUsernames={['alice', 'bob']}
    />
  );
}

let play: ReturnType<typeof vi.fn>;
let pause: ReturnType<typeof vi.fn>;

beforeEach(() => {
  getData.mockReset();
  getData.mockResolvedValue('data:audio/webm;base64,AAAA');
  play = vi.fn().mockResolvedValue(undefined);
  pause = vi.fn();
  Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: play });
  Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: pause });
});

describe('voice message in a chat', () => {
  it('shows a player with the length from the file name', async () => {
    showMessage({ fileName: 'voice-1733400000-75s.webm', mimeType: 'audio/webm' });
    expect(screen.getByTestId('voice-message')).toBeTruthy();
    expect(screen.getByText('1:15')).toBeTruthy();
    await waitFor(() => expect(getData).toHaveBeenCalledWith('f1'));
    await waitFor(() => expect((screen.getByLabelText('Play voice message') as HTMLButtonElement).disabled).toBe(false));
  });

  it('plays on click and changes speed', async () => {
    showMessage({ fileName: 'voice-1733400000-5s.webm', mimeType: 'audio/webm' });
    const btn = await waitFor(() => {
      const b = screen.getByLabelText('Play voice message') as HTMLButtonElement;
      expect(b.disabled).toBe(false);
      return b;
    });
    fireEvent.click(btn);
    expect(play).toHaveBeenCalled();
    fireEvent.click(screen.getByText('1x'));
    expect(screen.getByText('1.5x')).toBeTruthy();
  });

  it('is not used for an ordinary audio file', () => {
    showMessage({ fileName: 'song.mp3', mimeType: 'audio/mpeg' });
    expect(screen.queryByTestId('voice-message')).toBeNull();
    expect(screen.getByText('song.mp3')).toBeTruthy();
  });
});

describe('seeking in a voice message', () => {
  async function ready() {
    showMessage({ fileName: 'voice-1733400000-20s.webm', mimeType: 'audio/webm' });
    await waitFor(() => expect((screen.getByLabelText('Play voice message') as HTMLButtonElement).disabled).toBe(false));
    const audio = document.querySelector('audio') as HTMLAudioElement;
    Object.defineProperty(audio, 'duration', { configurable: true, value: 20 });
    let t = 0;
    Object.defineProperty(audio, 'currentTime', { configurable: true, get: () => t, set: v => { t = v; } });
    const bar = screen.getByLabelText('Seek voice message');
    bar.getBoundingClientRect = () => ({ left: 100, width: 200, top: 0, height: 20, right: 300, bottom: 20, x: 100, y: 0, toJSON() {} }) as DOMRect;
    return { audio, bar, get time() { return t; } };
  }

  it('jumps to where the bar is pressed', async () => {
    const r = await ready();
    fireEvent.pointerDown(r.bar, { clientX: 200, pointerId: 1 }); // middle
    expect(r.time).toBeCloseTo(10, 5);
    fireEvent.pointerUp(r.bar, { pointerId: 1 });
  });

  it('follows the pointer while dragging, and stops after release', async () => {
    const r = await ready();
    fireEvent.pointerDown(r.bar, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(r.bar, { clientX: 250, pointerId: 1 });
    expect(r.time).toBeCloseTo(15, 5);
    fireEvent.pointerUp(r.bar, { pointerId: 1 });
    fireEvent.pointerMove(r.bar, { clientX: 120, pointerId: 1 });
    expect(r.time).toBeCloseTo(15, 5);
  });

  it('never leaves the recording, even when dragged outside the bar', async () => {
    const r = await ready();
    fireEvent.pointerDown(r.bar, { clientX: 500, pointerId: 1 });
    expect(r.time).toBeCloseTo(20, 5);
    fireEvent.pointerMove(r.bar, { clientX: -40, pointerId: 1 });
    expect(r.time).toBe(0);
  });

  it('arrow keys move by 5 seconds', async () => {
    const r = await ready();
    fireEvent.pointerDown(r.bar, { clientX: 200, pointerId: 1 });
    fireEvent.pointerUp(r.bar, { pointerId: 1 });
    fireEvent.keyDown(r.bar, { key: 'ArrowRight' });
    expect(r.time).toBeCloseTo(15, 5);
    fireEvent.keyDown(r.bar, { key: 'ArrowLeft' });
    fireEvent.keyDown(r.bar, { key: 'ArrowLeft' });
    fireEvent.keyDown(r.bar, { key: 'ArrowLeft' });
    fireEvent.keyDown(r.bar, { key: 'ArrowLeft' });
    expect(r.time).toBe(0);
  });
});

describe('video circle in a chat', () => {
  it('shows a round video that plays on click', async () => {
    getData.mockResolvedValue('data:video/webm;base64,AAAA');
    showMessage({ fileName: 'circle-1733400000-20s.webm', mimeType: 'video/webm' });
    expect(screen.getByTestId('circle-message')).toBeTruthy();
    expect(screen.getByText('0:20')).toBeTruthy();
    const btn = await waitFor(() => {
      const b = screen.getByLabelText('Play video message') as HTMLButtonElement;
      expect(b.disabled).toBe(false);
      return b;
    });
    fireEvent.click(btn);
    expect(play).toHaveBeenCalled();
  });
});

// ---------- recording in the composer ----------

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(_s: unknown, opts?: { mimeType?: string }) {
    this.mimeType = opts?.mimeType || 'audio/webm';
    FakeRecorder.instances.push(this);
  }
  static isTypeSupported() { return true; }
  pause() { this.state = 'paused' as any; }
  resume() { this.state = 'recording'; }
  start() { this.state = 'recording'; this.ondataavailable?.({ data: new Blob(['abc'], { type: this.mimeType }) }); }
  stop() { this.state = 'inactive'; this.onstop?.(); }
}

function fakeStream() {
  const track = { stop: vi.fn() };
  return { stream: { getTracks: () => [track] } as unknown as MediaStream, track };
}

function mountComposer(onSendFile = vi.fn()) {
  render(
    <MessageComposer
      currentChannel="general"
      isPostMode={false}
      message=""
      onSend={() => {}}
      onMessageChange={() => {}}
      onTogglePostMode={() => {}}
      onSendFile={onSendFile}
    />
  );
  return onSendFile;
}

describe('recording from the composer', () => {
  let getUserMedia: ReturnType<typeof vi.fn>;
  let track: { stop: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    FakeRecorder.instances = [];
    const s = fakeStream();
    track = s.track;
    getUserMedia = vi.fn().mockResolvedValue(s.stream);
    (globalThis as any).MediaRecorder = FakeRecorder;
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  });
  afterEach(() => {
    delete (globalThis as any).MediaRecorder;
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
  });

  it('sends a recorded voice message as a voice-… file', async () => {
    const onSendFile = mountComposer();
    fireEvent.click(screen.getByLabelText('Record voice message'));
    await waitFor(() => expect((screen.getByLabelText('Send recording') as HTMLButtonElement).disabled).toBe(false));
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: expect.anything() }));
    fireEvent.click(screen.getByLabelText('Send recording'));
    await waitFor(() => expect(onSendFile).toHaveBeenCalled());
    const [name, mime, data] = onSendFile.mock.calls[0];
    expect(name).toMatch(/^voice-\d+-\d+s\.webm$/);
    expect(mime).toBe('audio/webm');
    expect(data).toMatch(/^data:audio\/webm;base64,/);
    expect(track.stop).toHaveBeenCalled();
    expect(screen.queryByLabelText('Send recording')).toBeNull();
  });

  it('asks for the camera too when recording a circle', async () => {
    mountComposer();
    fireEvent.click(screen.getByLabelText('Record video message'));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    expect(getUserMedia.mock.calls[0][0].video).toBeTruthy();
    expect(screen.getByTestId('recording-preview')).toBeTruthy();
  });

  it('cancel sends nothing and releases the devices', async () => {
    const onSendFile = mountComposer();
    fireEvent.click(screen.getByLabelText('Record voice message'));
    await waitFor(() => expect((screen.getByLabelText('Send recording') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByLabelText('Cancel recording'));
    await waitFor(() => expect(screen.queryByLabelText('Send recording')).toBeNull());
    expect(onSendFile).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalled();
  });

  it('can be paused and resumed before sending', async () => {
    const onSendFile = mountComposer();
    fireEvent.click(screen.getByLabelText('Record voice message'));
    await waitFor(() => expect((screen.getByLabelText('Send recording') as HTMLButtonElement).disabled).toBe(false));
    const rec = FakeRecorder.instances[0];
    fireEvent.click(screen.getByLabelText('Pause recording'));
    expect(rec.state).toBe('paused');
    expect(screen.getByLabelText('Resume recording')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Resume recording'));
    expect(rec.state).toBe('recording');
    fireEvent.click(screen.getByLabelText('Pause recording'));
    fireEvent.click(screen.getByLabelText('Send recording')); // send while paused works
    await waitFor(() => expect(onSendFile).toHaveBeenCalledTimes(1));
  });

  it('Escape discards and Enter sends, like the two buttons', async () => {
    const onSendFile = mountComposer();
    fireEvent.click(screen.getByLabelText('Record video message'));
    await waitFor(() => expect((screen.getByLabelText('Send recording') as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onSendFile).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText('Record video message'));
    await waitFor(() => expect((screen.getByLabelText('Send recording') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.keyDown(window, { key: 'Enter' });
    await waitFor(() => expect(onSendFile).toHaveBeenCalledTimes(1));
    expect(onSendFile.mock.calls[0][0]).toMatch(/^circle-\d+-\d+s\./);
  });

  it('sends only once when Send is pressed twice', async () => {
    const onSendFile = mountComposer();
    fireEvent.click(screen.getByLabelText('Record voice message'));
    await waitFor(() => expect((screen.getByLabelText('Send recording') as HTMLButtonElement).disabled).toBe(false));
    const sendBtn = screen.getByLabelText('Send recording');
    fireEvent.click(sendBtn);
    fireEvent.click(sendBtn);
    await waitFor(() => expect(onSendFile).toHaveBeenCalled());
    expect(onSendFile).toHaveBeenCalledTimes(1);
  });

  it('shows a clear message when the microphone is refused', async () => {
    getUserMedia.mockRejectedValue(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    mountComposer();
    fireEvent.click(screen.getByLabelText('Record voice message'));
    await waitFor(() => expect(screen.getByText(/Allow access to the microphone/)).toBeTruthy());
    expect(screen.queryByLabelText('Send recording')).toBeNull();
  });

  it('hides the record buttons where recording is impossible', () => {
    delete (globalThis as any).MediaRecorder;
    mountComposer();
    expect(screen.queryByLabelText('Record voice message')).toBeNull();
    expect(screen.queryByLabelText('Record video message')).toBeNull();
  });
});
