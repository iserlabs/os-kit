"use client";

import { useEffect, useId, useRef, useState } from "react";

/** The Feedback button's dialog: on every screen, one box, one send. It goes to the platform's own list; nothing else leaves. */
export function FeedbackDialog({
  open,
  onClose,
  onSend,
  word,
}: {
  open: boolean;
  onClose: () => void;
  onSend: (text: string) => void | Promise<void>;
  word: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "failed">("idle");
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setState("idle");
      d.showModal();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape already closes a dialog natively; the click only closes it from the backdrop.
    <dialog
      className="ok-dialog"
      ref={ref}
      aria-labelledby={`${id}-h`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
    >
      <form
        method="dialog"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return;
          setState("sending");
          try {
            await onSend(text.trim());
            setText("");
            setState("done");
          } catch {
            setState("failed");
          }
        }}
      >
        <h2 id={`${id}-h`} className="ok-dialog-title">
          {word}: what is wrong or missing on this screen?
        </h2>
        {state === "done" ? (
          <p role="status" className="ok-ok">
            Added to the list. Thank you.
          </p>
        ) : (
          <>
            <label className="ok-label" htmlFor={`${id}-t`}>
              In your own words
            </label>
            <textarea id={`${id}-t`} className="ok-input ok-textarea" value={text} onChange={(e) => setText(e.target.value)} required />
            <p className="ok-small">It goes on the list with this screen's address. Nothing else is sent.</p>
            {state === "failed" ? (
              <p role="alert" className="ok-danger">
                It did not go through. Your words are still here; try again.
              </p>
            ) : null}
          </>
        )}
        <div className="ok-dialog-row">
          <button type="button" className="ok-btn" onClick={() => ref.current?.close()}>
            Close
          </button>
          {state === "done" ? null : (
            <button type="submit" className="ok-btn ok-btn-main" disabled={state === "sending" || !text.trim()}>
              {state === "sending" ? "Adding" : "Add to the list"}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
