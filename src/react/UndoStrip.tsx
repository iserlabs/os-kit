"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createUndoWindow, UNDO_MS } from "../core/timing";
import type { UndoOffer } from "./context";

/**
 * The six-second Undo strip for deletes, moves and anything that waits (a Yes in the queue).
 * One at a time: a new offer settles the last one first. It waits while the pointer or focus is
 * on it, then gives a fresh six seconds (the Bodhicitta planner's undo-strip.tsx behavior).
 */
export function useUndoHost(undoWord: string) {
  const [offer, setOffer] = useState<UndoOffer | null>(null);
  const current = useRef<UndoOffer | null>(null);
  const win = useRef<ReturnType<typeof createUndoWindow> | null>(null);

  const settle = useCallback(() => {
    const o = current.current;
    current.current = null;
    win.current?.cancel();
    setOffer(null);
    if (o?.commit) void o.commit();
  }, []);

  useEffect(() => {
    win.current = createUndoWindow(settle, UNDO_MS);
    return () => {
      win.current?.cancel();
      const o = current.current;
      current.current = null;
      if (o?.commit) void o.commit();
    };
  }, [settle]);

  const offerUndo = useCallback(
    (o: UndoOffer) => {
      if (current.current) settle();
      current.current = o;
      setOffer(o);
      win.current?.start();
    },
    [settle],
  );

  const undo = useCallback(() => {
    const o = current.current;
    current.current = null;
    win.current?.cancel();
    setOffer(null);
    if (o) void o.undo();
  }, []);

  const strip = (
    <div className="ok-undo" data-open={offer ? "true" : "false"} aria-live="polite">
      {offer ? (
        <div className="ok-undo-in" onPointerEnter={() => win.current?.hold()} onPointerLeave={() => win.current?.release()}>
          <span>{offer.sentence}</span>
          <button
            type="button"
            className="ok-btn ok-undo-btn"
            onFocus={() => win.current?.hold()}
            onBlur={() => win.current?.release()}
            onClick={undo}
          >
            {undoWord}
          </button>
        </div>
      ) : null}
    </div>
  );
  return { offerUndo, strip, open: offer !== null };
}
