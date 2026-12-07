/**
 * Save and undo timing, taken from the Bodhicitta planner (src/components/desk/planner/timing.ts),
 * where it has run since the planner shipped. No React, so each rule is tested on its own.
 */

import { SAVE_DELAY_MS, UNDO_MS } from "../settings/allowances";

/** Runs `fn` once, `ms` after the last schedule(). flush() runs a waiting call now. */
export function createDebouncer(fn: () => void, ms: number = SAVE_DELAY_MS) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return {
    schedule() {
      cancel();
      timer = setTimeout(() => {
        timer = null;
        fn();
      }, ms);
    },
    flush() {
      if (timer === null) return;
      cancel();
      fn();
    },
    cancel,
    pending: () => timer !== null,
  };
}

/** The Undo offer lasts six seconds. While the person is on the button it waits, then gives a fresh six. */
export function createUndoWindow(onExpire: () => void, ms: number = UNDO_MS) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const start = () => {
    stop();
    timer = setTimeout(() => {
      timer = null;
      onExpire();
    }, ms);
  };
  return { start, hold: stop, release: start, cancel: stop };
}

/** What one text field knows about its saves: what the server holds, and what is on its way. */
export function createSaveTracker(initial: string) {
  let committed = initial;
  let pending: string | null = null;
  return {
    /** True when `next` should be sent. False when the server already holds it or is about to. */
    begin(next: string): boolean {
      if (next === (pending ?? committed)) return false;
      pending = next;
      return true;
    },
    finish(next: string, ok: boolean) {
      if (ok) committed = next;
      if (pending === next) pending = null;
    },
    /** Words the server does not hold yet: in flight, failed, or never sent. */
    unsaved(latest: string): boolean {
      return pending !== null || latest !== committed;
    },
    /** Take in a value changed elsewhere, unless the person has words of their own waiting. */
    adopt(value: string, latest: string): boolean {
      if (pending !== null || latest !== committed) return false;
      committed = value;
      return true;
    },
    committed: () => committed,
  };
}
