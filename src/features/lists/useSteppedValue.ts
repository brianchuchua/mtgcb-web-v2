import { useEffect, useRef, useState } from 'react';

export const STEP_SAVE_DELAY_MS = 400;

// A number changed with a minus and a plus, saved the way the collection quantity boxes are
// (EditableCardQuantity): every click shows at once, and after a short pause the last value is
// what gets saved. Five fast clicks are one save of +5, never five saves and never fewer than five.
//
// Saves run one after another, and one that has been overtaken by a newer click is skipped, so the
// server always ends on the last value clicked. The value shown falls back to the server's once
// the save (and the re-read that `save` waits for) is done, or has failed.
export const useSteppedValue = (
  serverValue: number,
  save: (value: number) => Promise<boolean>,
  delay: number = STEP_SAVE_DELAY_MS,
) => {
  const [pending, setPending] = useState<number | null>(null);
  // The last change was saved: for a check beside the box, as the collection's boxes show.
  const [saved, setSaved] = useState(false);
  const latest = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const saveRef = useRef(save);
  const mounted = useRef(true);

  useEffect(() => {
    saveRef.current = save;
  });

  const run = (value: number) => {
    queue.current = queue.current.then(async () => {
      if (latest.current !== value) return;
      let ok = false;
      try {
        ok = await saveRef.current(value);
      } catch {
        // `save` reports its own failures. Either way the row goes back to what the server has.
      }
      if (latest.current !== value) return;
      latest.current = null;
      if (mounted.current) {
        setPending(null);
        setSaved(ok === true);
      }
    });
  };

  const set = (value: number) => {
    latest.current = value;
    setPending(value);
    setSaved(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      run(value);
    }, delay);
  };

  // A row can leave the screen mid-pause (it moves to the finished section, or the page is left).
  // What was clicked is still saved.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        if (latest.current !== null) run(latest.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { value: pending ?? serverValue, set, isPending: pending !== null, saved };
};
