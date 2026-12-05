import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { Message } from '../../types';

const getData = vi.fn();
const saveToDisk = vi.fn();
vi.mock('../../services/api', () => ({
  api: { files: { getData: (id: string) => getData(id), saveToDisk: (id: string) => saveToDisk(id) } },
}));

import { MessageItem } from '../MessageItem';

const photo: Message = {
  id: 'm1',
  channel: 'general',
  reactions: {},
  user: 'bob',
  text: '',
  timestamp: '2026-01-01T12:00:00Z',
  isFile: true,
  fileId: 'f1',
  fileName: 'cat.png',
  fileSize: 2048,
  mimeType: 'image/png',
};

function show() {
  const noop = () => {};
  return render(
    <MessageItem
      message={photo}
      currentUser="alice"
      onAddReaction={noop}
      onEditMessage={noop}
      onDeleteMessage={noop}
      knownUsernames={['alice', 'bob']}
    />
  );
}

describe('opening a photo', () => {
  beforeEach(() => {
    getData.mockReset().mockResolvedValue('data:image/png;base64,AAAA');
    saveToDisk.mockReset();
  });

  it('opens a viewer on click and does not download', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { container } = show();
    await waitFor(() => expect(container.querySelector('.message-file-attachment img')).not.toBeNull());
    expect(screen.queryByTestId('image-viewer')).toBeNull();

    fireEvent.click(container.querySelector('.message-file-attachment img') as HTMLElement);
    expect(screen.getByTestId('image-viewer')).not.toBeNull();
    expect(click).not.toHaveBeenCalled();
    click.mockRestore();
  });

  it('closes with the button, with Escape and by clicking outside', async () => {
    const { container } = show();
    await waitFor(() => expect(container.querySelector('.message-file-attachment img')).not.toBeNull());
    const open = () => fireEvent.click(container.querySelector('.message-file-attachment img') as HTMLElement);

    open();
    fireEvent.click(screen.getByTestId('image-viewer-close'));
    expect(screen.queryByTestId('image-viewer')).toBeNull();

    open();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('image-viewer')).toBeNull();

    open();
    fireEvent.click(screen.getByTestId('image-viewer'));
    expect(screen.queryByTestId('image-viewer')).toBeNull();
  });

  it('clicking the picture itself keeps the viewer open', async () => {
    const { container } = show();
    await waitFor(() => expect(container.querySelector('.message-file-attachment img')).not.toBeNull());
    fireEvent.click(container.querySelector('.message-file-attachment img') as HTMLElement);
    fireEvent.click(screen.getByTestId('image-viewer').querySelector('img') as HTMLElement);
    expect(screen.getByTestId('image-viewer')).not.toBeNull();
  });

  it('downloads only from the Download button', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    (globalThis as any).fetch = vi.fn().mockResolvedValue({ blob: async () => new Blob(['x']) });
    (URL as any).createObjectURL = vi.fn(() => 'blob:x');
    (URL as any).revokeObjectURL = vi.fn();
    const { container } = show();
    await waitFor(() => expect(container.querySelector('.message-file-attachment img')).not.toBeNull());
    fireEvent.click(container.querySelector('.message-file-attachment img') as HTMLElement);
    fireEvent.click(screen.getByTestId('image-viewer-download'));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    click.mockRestore();
  });
});
