import { describe, it, expect } from 'vitest';
import {
  mediaInfo, recordingFileName, extensionForMime, pickRecorderMime, formatDuration, recordErrorText,
} from '../voiceMessage';

describe('mediaInfo', () => {
  it('recognises a voice message and its length', () => {
    expect(mediaInfo('voice-1733400000-12s.webm', 'audio/webm')).toEqual({ kind: 'voice', seconds: 12 });
  });
  it('recognises a circle', () => {
    expect(mediaInfo('circle-1733400000-34s.mp4', 'video/mp4')).toEqual({ kind: 'circle', seconds: 34 });
  });
  it('accepts a name without the length', () => {
    expect(mediaInfo('voice-1733400000.m4a', 'audio/mp4')).toEqual({ kind: 'voice', seconds: null });
  });
  it('leaves other files alone', () => {
    expect(mediaInfo('song.mp3', 'audio/mpeg')).toBeNull();
    expect(mediaInfo('voice-notes.txt', 'text/plain')).toBeNull();
    expect(mediaInfo(undefined, undefined)).toBeNull();
  });
  it('needs a matching mime type, so a renamed file is not played', () => {
    expect(mediaInfo('voice-1733400000-5s.webm', 'application/octet-stream')).toBeNull();
    expect(mediaInfo('circle-1733400000-5s.webm', 'audio/webm')).toBeNull();
  });
});

describe('recordingFileName', () => {
  it('builds a name that mediaInfo reads back', () => {
    const name = recordingFileName('voice', 'audio/webm;codecs=opus', 11.6, 1733400000999);
    expect(name).toBe('voice-1733400000-12s.webm');
    expect(mediaInfo(name, 'audio/webm')?.seconds).toBe(12);
  });
  it('never writes 0s', () => {
    expect(recordingFileName('circle', 'video/mp4', 0.1, 5000)).toBe('circle-5-1s.mp4');
  });
});

describe('extensionForMime', () => {
  it('handles codecs and odd types', () => {
    expect(extensionForMime('video/webm;codecs=vp9,opus')).toBe('webm');
    expect(extensionForMime('audio/x-m4a')).toBe('m4a');
    expect(extensionForMime('')).toBe('webm');
  });
});

describe('pickRecorderMime', () => {
  it('takes the first format the browser supports', () => {
    expect(pickRecorderMime('voice', m => m === 'audio/mp4')).toBe('audio/mp4');
    expect(pickRecorderMime('circle', m => m.startsWith('video/webm'))).toBe('video/webm;codecs=vp9,opus');
  });
  it('returns an empty string when none is known', () => {
    expect(pickRecorderMime('voice', () => false)).toBe('');
  });
});

describe('formatDuration', () => {
  it('formats minutes and seconds', () => {
    expect(formatDuration(7)).toBe('0:07');
    expect(formatDuration(75.9)).toBe('1:15');
    expect(formatDuration(-3)).toBe('0:00');
    expect(formatDuration(NaN)).toBe('0:00');
  });
});

describe('recordErrorText', () => {
  it('explains the common failures', () => {
    expect(recordErrorText({ name: 'NotAllowedError' }, 'voice')).toMatch(/microphone/);
    expect(recordErrorText({ name: 'NotFoundError' }, 'circle')).toMatch(/No camera/);
    expect(recordErrorText(new Error('x'), 'circle')).toMatch(/Could not start/);
  });
});
