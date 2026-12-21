/**
 * @jest-environment jsdom
 */
import { act, renderHook } from '@testing-library/react';
import { STEP_SAVE_DELAY_MS, useSteppedValue } from '@/features/lists/useSteppedValue';

// A save the test finishes by hand, to stand in for a slow request.
const deferredSave = () => {
  const calls: { value: number; finish: (ok: boolean) => void }[] = [];
  const save = jest.fn(
    (value: number) =>
      new Promise<boolean>((resolve) => {
        calls.push({ value, finish: resolve });
      }),
  );
  return { save, calls };
};

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const pause = async (ms: number = STEP_SAVE_DELAY_MS) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await flush();
};

describe('useSteppedValue', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows the server value until something is clicked', () => {
    const { save } = deferredSave();
    const { result } = renderHook(() => useSteppedValue(3, save));
    expect(result.current.value).toBe(3);
    expect(result.current.isPending).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it('shows a click at once and saves it after the pause', async () => {
    const { save, calls } = deferredSave();
    const { result } = renderHook(() => useSteppedValue(3, save));

    act(() => result.current.set(4));
    expect(result.current.value).toBe(4);
    expect(result.current.isPending).toBe(true);
    expect(save).not.toHaveBeenCalled();

    await pause(STEP_SAVE_DELAY_MS - 1);
    expect(save).not.toHaveBeenCalled();
    await pause(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(4);
    expect(calls).toHaveLength(1);
  });

  it('five fast clicks are one save of the last value', async () => {
    const { save } = deferredSave();
    const { result } = renderHook(() => useSteppedValue(1, save));

    for (let click = 0; click < 5; click++) {
      act(() => result.current.set(result.current.value + 1));
      await pause(60);
    }
    expect(result.current.value).toBe(6);
    expect(save).not.toHaveBeenCalled();

    await pause();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(6);
  });

  it('keeps showing the clicked value until the save is done, then follows the server', async () => {
    const { save, calls } = deferredSave();
    const { result, rerender } = renderHook(({ server }) => useSteppedValue(server, save), {
      initialProps: { server: 3 },
    });

    act(() => result.current.set(5));
    await pause();
    expect(result.current.value).toBe(5);

    // The list is read again before the save resolves, and now says 5.
    rerender({ server: 5 });
    await act(async () => calls[0].finish(true));
    await flush();
    expect(result.current.isPending).toBe(false);
    expect(result.current.value).toBe(5);

    rerender({ server: 9 });
    expect(result.current.value).toBe(9);
  });

  it('goes back to the server value when the save fails', async () => {
    const { save, calls } = deferredSave();
    const { result } = renderHook(() => useSteppedValue(3, save));

    act(() => result.current.set(4));
    await pause();
    await act(async () => calls[0].finish(false));
    await flush();
    expect(result.current.value).toBe(3);
    expect(result.current.isPending).toBe(false);
  });

  it('goes back to the server value when the save throws', async () => {
    const save = jest.fn().mockRejectedValue(new Error('network'));
    const { result } = renderHook(() => useSteppedValue(3, save));

    act(() => result.current.set(4));
    await pause();
    expect(save).toHaveBeenCalledWith(4);
    expect(result.current.value).toBe(3);
  });

  it('clicks during a save are kept, and saved after it, in order', async () => {
    const { save, calls } = deferredSave();
    const { result } = renderHook(() => useSteppedValue(1, save));

    act(() => result.current.set(2));
    await pause();
    expect(calls.map((call) => call.value)).toEqual([2]);

    // The first save is still running when more clicks arrive.
    act(() => result.current.set(3));
    act(() => result.current.set(4));
    await pause();
    // Not started yet: saves go one at a time.
    expect(calls.map((call) => call.value)).toEqual([2]);
    expect(result.current.value).toBe(4);

    await act(async () => calls[0].finish(true));
    await flush();
    expect(calls.map((call) => call.value)).toEqual([2, 4]);
    // The first save finishing does not pull the number back while a newer click is waiting.
    expect(result.current.value).toBe(4);
    expect(result.current.isPending).toBe(true);

    await act(async () => calls[1].finish(true));
    await flush();
    expect(result.current.isPending).toBe(false);
  });

  it('skips a save that a newer click has overtaken', async () => {
    const { save, calls } = deferredSave();
    const { result } = renderHook(() => useSteppedValue(1, save));

    act(() => result.current.set(2));
    await pause();
    act(() => result.current.set(3));
    await pause();
    act(() => result.current.set(4));
    await pause();

    await act(async () => calls[0].finish(true));
    await flush();
    // 3 was queued behind the first save, but 4 came after it: only 4 is sent.
    expect(calls.map((call) => call.value)).toEqual([2, 4]);
  });

  it('a click back to the starting value is still saved, because the server may hold another', async () => {
    const { save } = deferredSave();
    const { result } = renderHook(() => useSteppedValue(3, save));

    act(() => result.current.set(4));
    act(() => result.current.set(3));
    await pause();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(3);
  });

  it('saves what was clicked when the row leaves the screen before the pause is over', async () => {
    const { save } = deferredSave();
    const { result, unmount } = renderHook(() => useSteppedValue(3, save));

    act(() => result.current.set(6));
    unmount();
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(6);

    // And only once: the timer that was waiting is gone.
    await pause();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('saves nothing on leaving when nothing was clicked, or it was already sent', async () => {
    const first = deferredSave();
    renderHook(() => useSteppedValue(3, first.save)).unmount();
    await flush();
    expect(first.save).not.toHaveBeenCalled();

    const second = deferredSave();
    const { result, unmount } = renderHook(() => useSteppedValue(3, second.save));
    act(() => result.current.set(4));
    await pause();
    unmount();
    await flush();
    expect(second.save).toHaveBeenCalledTimes(1);
  });

  it('uses the newest save function, so a row that re-rendered saves to the right card', async () => {
    const first = jest.fn().mockResolvedValue(true);
    const second = jest.fn().mockResolvedValue(true);
    const { result, rerender } = renderHook(({ save }) => useSteppedValue(3, save), {
      initialProps: { save: first },
    });

    act(() => result.current.set(4));
    rerender({ save: second });
    await pause();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(4);
  });

  it('says a change was saved once its save comes back, and not while one is waiting or after a failure', async () => {
    const { save, calls } = deferredSave();
    const { result } = renderHook(() => useSteppedValue(2, save));
    expect(result.current.saved).toBe(false);

    act(() => result.current.set(3));
    await pause();
    expect(result.current.saved).toBe(false);
    await act(async () => calls[0].finish(true));
    await flush();
    expect(result.current.saved).toBe(true);

    // The next click takes the check away until it is saved too.
    act(() => result.current.set(4));
    expect(result.current.saved).toBe(false);
    await pause();
    await act(async () => calls[1].finish(false));
    await flush();
    expect(result.current.saved).toBe(false);
  });
});
