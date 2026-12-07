"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createUndoWindow } from "../core/timing";
import { UNDO_MS } from "../settings/allowances";
import type { UndoOffer } from "./context";

type Entry = { n: number; offer: UndoOffer; win: ReturnType<typeof createUndoWindow> };
type Notice = { sentence: string };

/**
 * The Undo strip for deletes, moves and anything that waits (a Yes in the queue). Every change
 * keeps its own window: a second change never cuts the first one short. The strip shows the
 * newest; Undo takes back the newest. While the pointer or focus is on the strip, every clock
 * waits, then each gets a fresh window (the Bodhicitta planner's undo-strip behavior). A commit
 * that fails puts the change back and says so until it is closed. Leaving the page while a change
 * still waits asks first, and if the whole shell goes away first the change is not made (it is put back). When the platform switched the strip off (`enabled` false), every offer
 * is committed at once and nothing is shown.
 */
export function useUndoHost(undoWord: string, enabled: boolean) {
  const entries = useRef<Entry[]>([]);
  const [shown, setShown] = useState<{ sentence: string; waiting: number } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const seq = useRef(0);

  const sync = useCallback(() => {
    const top = entries.current[entries.current.length - 1];
    setShown(top ? { sentence: top.offer.sentence, waiting: entries.current.length } : null);
  }, []);

  const run = useCallback(async (o: UndoOffer) => {
    if (!o.commit) return;
    try {
      await o.commit();
    } catch (e) {
      o.restore?.();
      const why = e instanceof Error ? e.message : String(e);
      setNotice({ sentence: `That did not go through: ${o.sentence} ${why}`.trim() });
    }
  }, []);

  const take = useCallback(
    (n: number) => {
      const at = entries.current.findIndex((x) => x.n === n);
      if (at < 0) return null;
      const [e] = entries.current.splice(at, 1);
      e?.win.cancel();
      sync();
      return e ?? null;
    },
    [sync],
  );

  const offerUndo = useCallback(
    (offer: UndoOffer) => {
      if (!enabled) return void run(offer);
      if (offer.key) {
        const same = entries.current.find((x) => x.offer.key === offer.key);
        if (same) {
          take(same.n);
          void run(same.offer);
        }
      }
      const n = ++seq.current;
      const win = createUndoWindow(() => {
        const e = take(n);
        if (e) void run(e.offer);
      }, UNDO_MS);
      entries.current.push({ n, offer, win });
      win.start();
      sync();
    },
    [enabled, run, sync, take],
  );

  const undo = useCallback(() => {
    const top = entries.current[entries.current.length - 1];
    if (!top) return;
    take(top.n);
    void top.offer.undo();
  }, [take]);

  const hold = useCallback(() => {
    for (const e of entries.current) e.win.hold();
  }, []);
  const release = useCallback(() => {
    for (const e of entries.current) e.win.release();
  }, []);

  /* Unmount (the shell goes away inside the app): a decision still inside its six seconds is not
     made. A Yes stays waiting in the queue and an Archive puts the row back, so nothing moves
     money or deletes without its full window, and nothing is lost: the list shows it again. */
  useEffect(
    () => () => {
      for (const e of entries.current.splice(0)) {
        e.win.cancel();
        if (e.offer.commit) e.offer.restore?.();
      }
    },
    [],
  );

  /* Closing the tab or leaving the site while a change waits: the browser asks first. */
  const waiting = shown !== null;
  useEffect(() => {
    if (!waiting) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [waiting]);

  const strip = enabled ? (
    <div className="ok-undo" data-open={shown || notice ? "true" : "false"}>
      <div aria-live="polite">
        {shown ? (
          <div className="ok-undo-in" onPointerEnter={hold} onPointerLeave={release}>
            <span>
              {shown.sentence}
              {shown.waiting > 1 ? <span className="ok-undo-more"> {shown.waiting - 1} more waiting.</span> : null}
            </span>
            <button type="button" className="ok-btn ok-undo-btn" onFocus={hold} onBlur={release} onClick={undo}>
              {undoWord}
            </button>
          </div>
        ) : null}
      </div>
      <div role="alert">
        {notice ? (
          <div className="ok-undo-in ok-undo-fail">
            <span>{notice.sentence}</span>
            <button type="button" className="ok-btn ok-undo-btn" onClick={() => setNotice(null)}>
              Close
            </button>
          </div>
        ) : null}
      </div>
    </div>
  ) : null;
  return { offerUndo, strip };
}
