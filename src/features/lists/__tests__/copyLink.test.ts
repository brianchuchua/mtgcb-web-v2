/**
 * @jest-environment jsdom
 */
import { copyText, copyWhenReady } from '@/features/lists/copyLink';

const LINK = 'https://mtgcb.com/lists/shared/abc';

const setClipboard = (clipboard: unknown) =>
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });

const setClipboardItem = (value: unknown) => {
  (globalThis as { ClipboardItem?: unknown }).ClipboardItem = value;
};

class FakeClipboardItem {
  constructor(public items: Record<string, Promise<Blob>>) {}
}

describe('copyWhenReady', () => {
  let execCommand: jest.Mock;

  beforeEach(() => {
    execCommand = jest.fn(() => true);
    (document as unknown as { execCommand: unknown }).execCommand = execCommand;
    setClipboard(undefined);
    setClipboardItem(undefined);
  });

  it('starts the copy before the text is known when the browser can take a promise', async () => {
    const order: string[] = [];
    const write = jest.fn(async (items: FakeClipboardItem[]) => {
      order.push('write started');
      const blob = await items[0].items['text/plain'];
      order.push(`got ${blob.size} bytes`);
    });
    setClipboard({ write, writeText: jest.fn() });
    setClipboardItem(FakeClipboardItem);

    let deliver: (value: string) => void = () => undefined;
    const text = new Promise<string | null>((resolve) => {
      deliver = resolve;
    });
    const copied = copyWhenReady(text);
    await Promise.resolve();
    order.push('text arrived');
    deliver(LINK);

    expect(await copied).toBe(true);
    expect(order).toEqual(['write started', 'text arrived', `got ${LINK.length} bytes`]);
    expect(execCommand).not.toHaveBeenCalled();
  });

  it('falls back to writeText when the promise copy is refused', async () => {
    const writeText = jest.fn(async () => undefined);
    setClipboard({ write: jest.fn().mockRejectedValue(new Error('NotAllowedError')), writeText });
    setClipboardItem(FakeClipboardItem);

    expect(await copyWhenReady(Promise.resolve(LINK))).toBe(true);
    expect(writeText).toHaveBeenCalledWith(LINK);
  });

  it('uses writeText where there is no ClipboardItem', async () => {
    const writeText = jest.fn(async () => undefined);
    setClipboard({ writeText });

    expect(await copyWhenReady(Promise.resolve(LINK))).toBe(true);
    expect(writeText).toHaveBeenCalledWith(LINK);
  });

  it('falls back to the selection copy on a page with no clipboard API', async () => {
    expect(await copyWhenReady(Promise.resolve(LINK))).toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('falls back to the selection copy when writeText is refused', async () => {
    setClipboard({ writeText: jest.fn().mockRejectedValue(new Error('NotAllowedError')) });

    expect(await copyWhenReady(Promise.resolve(LINK))).toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
  });

  it('copies from inside an open dialog so its focus trap does not take the selection', async () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);
    let host: Element | null = null;
    execCommand.mockImplementation(() => {
      host = document.querySelector('textarea')?.parentElement ?? null;
      return true;
    });

    expect(await copyText(LINK)).toBe(true);
    expect(host).toBe(dialog);
    dialog.remove();
  });

  it('says no when every way of copying fails', async () => {
    setClipboard({ writeText: jest.fn().mockRejectedValue(new Error('NotAllowedError')) });
    execCommand.mockReturnValue(false);
    expect(await copyWhenReady(Promise.resolve(LINK))).toBe(false);

    execCommand.mockImplementation(() => {
      throw new Error('not supported');
    });
    expect(await copyWhenReady(Promise.resolve(LINK))).toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('copies nothing when there turns out to be no link', async () => {
    const write = jest.fn(async (items: FakeClipboardItem[]) => {
      await items[0].items['text/plain'];
    });
    const writeText = jest.fn();
    setClipboard({ write, writeText });
    setClipboardItem(FakeClipboardItem);

    expect(await copyWhenReady(Promise.resolve(null))).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
    expect(execCommand).not.toHaveBeenCalled();
  });

  it('copies nothing, and does not throw, when the save behind the link failed', async () => {
    setClipboard({ writeText: jest.fn() });
    await expect(copyWhenReady(Promise.reject(new Error('500')))).resolves.toBe(false);
    expect(execCommand).not.toHaveBeenCalled();
  });
});
