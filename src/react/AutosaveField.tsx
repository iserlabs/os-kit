"use client";

import { useUnsavedWork } from "@iserlabs/web-kit/desk/unsaved";
import { useEffect, useId, useRef, useState } from "react";
import { createDebouncer, createSaveTracker } from "../core/timing";
import { createKnownVersions, type SaveResult } from "../core/versions";
import { SAVE_DELAY_MS } from "../settings/allowances";
import type { Field } from "../settings/types";
import { useOsKit } from "./context";
import { EDIT_ATTR } from "./dom";
import { formatClock } from "./format";
import { StateCard } from "./StateCard";

export type Row = { id: string } & Record<string, unknown>;
export type SaveFn<R extends Row = Row> = (id: string, patch: Partial<R>, against: number) => Promise<SaveResult<R>>;
/** What a save met, held by the list so it is still shown after the person left and came back. */
export type SaveProblem =
  | { kind: "stale"; mine: string; by: string | null; at: string }
  | { kind: "failed"; mine: string; message: string };
type Status = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: string };

/**
 * One long text field that saves itself shortly after typing stops, against the version this
 * screen last saw. A save made against an older version is refused by the store; the field then
 * shows theirs, keeps yours, and offers one step: put mine back. After a save, Undo puts back the
 * words as they were before this round of typing. Used alone it keeps its own versions and shows
 * a failed save itself; inside ListAndRecord the list supplies both (`known`, `problem`).
 */
export function AutosaveField<R extends Row>({
  row,
  field,
  save,
  known: givenKnown,
  readOnly,
  problem = null,
  clearProblem = () => {},
}: {
  row: R;
  field: Field;
  save?: SaveFn<R>;
  known?: ReturnType<typeof createKnownVersions>;
  readOnly: boolean;
  problem?: SaveProblem | null;
  clearProblem?: () => void;
}) {
  const id = useId();
  const initial = String(row[field.key] ?? "");
  const [value, setValue] = useState(problem?.kind === "failed" ? problem.mine : initial);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const latest = useRef(value);
  const tracker = useRef(createSaveTracker(initial));
  const { setDirty } = useUnsavedWork(`${row.id}:${field.key}`);
  const { offerUndo, settings } = useOsKit();
  const timeZone = settings.platform.timeZone;
  const known = useRef(givenKnown ?? createKnownVersions({})).current;
  const [failed, setFailed] = useState<string | null>(null);
  /* The words as they stood before this round of typing: what Undo puts back. */
  const before = useRef(initial);
  const box = useRef<HTMLTextAreaElement>(null);

  const send = async (text: string, offer = true) => {
    if (!save || !tracker.current.begin(text)) return;
    setStatus({ kind: "saving" });
    setFailed(null);
    let res: SaveResult<R>;
    try {
      res = await save(row.id, { [field.key]: text } as Partial<R>, known.get(row.id));
    } catch (e) {
      res = { ok: false, reason: "refused", message: e instanceof Error ? e.message : "the save did not reach the server" };
    }
    tracker.current.finish(text, res.ok);
    if (res.ok) known.raise({ [row.id]: res.version });
    else if (res.reason === "stale") {
      known.markStale();
      known.adopt({ [row.id]: res.version });
    }
    if (!res.ok) {
      setStatus({ kind: "idle" });
      setFailed(res.reason === "stale" ? "someone else saved first" : res.message);
      return;
    }
    setDirty(tracker.current.unsaved(latest.current));
    setStatus({ kind: "saved", at: formatClock(new Date(), timeZone) });
    const was = before.current;
    if (offer && was !== text) {
      offerUndo({
        key: `save:${row.id}:${field.key}`,
        sentence: `Saved the ${field.label.toLowerCase()}.`,
        undo: () => {
          latest.current = was;
          setValue(was);
          void send(was, false);
        },
      });
    }
  };

  /* Someone else saved first: theirs is now the row's value; show it and keep mine in the card. */
  const stale = problem?.kind === "stale" ? problem : null;
  useEffect(() => {
    if (!stale) return;
    tracker.current = createSaveTracker(initial);
    latest.current = initial;
    setValue(initial);
    setDirty(false);
  }, [stale, initial, setDirty]);

  /* The row changed underneath (a save that landed after a step away and back, or a fresh read):
     follow it, unless this field holds words not yet saved. */
  useEffect(() => {
    if (tracker.current.unsaved(latest.current) || document.activeElement === box.current) return;
    if (latest.current === initial) return;
    tracker.current = createSaveTracker(initial);
    latest.current = initial;
    setValue(initial);
  }, [initial]);

  /* Words carried back from a save that failed while the person was away still need saving. */
  useEffect(() => {
    if (problem?.kind === "failed") setDirty(true);
  }, [problem, setDirty]);

  const debounce = useRef<ReturnType<typeof createDebouncer> | null>(null);
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    debounce.current = createDebouncer(() => void sendRef.current(latest.current), SAVE_DELAY_MS);
    /* Leaving the record (or the screen) sends what is waiting rather than dropping it. */
    return () => debounce.current?.flush();
  }, []);

  const label = field.label;
  const at = stale ? formatClock(stale.at, timeZone) : "";
  return (
    <div className="ok-field">
      {stale ? (
        <StateCard
          kind="stale"
          title={`Someone else saved ${label.toLowerCase()} first`}
          body={
            <>
              <p>
                {stale.by ?? "Someone"} saved theirs at {at}. Theirs is showing below; nothing of yours is lost. Yours was:
              </p>
              <blockquote className="ok-mine">{stale.mine}</blockquote>
            </>
          }
          step={{
            label: "Put mine back",
            onClick: () => {
              const mine = stale.mine;
              clearProblem();
              latest.current = mine;
              setValue(mine);
              void send(mine);
            },
          }}
        />
      ) : null}
      <label className="ok-label" htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        ref={box}
        className="ok-input ok-textarea"
        value={value}
        readOnly={readOnly || !save}
        {...{ [EDIT_ATTR]: "" }}
        onChange={(e) => {
          latest.current = e.target.value;
          setValue(e.target.value);
          setDirty(true);
          if (problem?.kind === "failed") clearProblem();
          setFailed(null);
          debounce.current?.schedule();
        }}
        onFocus={() => {
          before.current = latest.current;
        }}
        onBlur={() => debounce.current?.flush()}
      />
      <p className="ok-saveline" aria-live="polite">
        {status.kind === "saving" ? <span className="ok-muted">Saving</span> : null}
        {status.kind === "saved" && !problem ? <span className="ok-ok">Saved at {status.at}</span> : null}
        {problem?.kind === "failed" ? (
          <span className="ok-danger">
            Not saved: {problem.message}. Your words are still here.{" "}
            <button
              type="button"
              className="ok-btn ok-btn-quiet"
              onClick={() => {
                clearProblem();
                void send(latest.current);
              }}
            >
              Try again
            </button>
          </span>
        ) : null}
        {failed && !problem ? (
          <span className="ok-danger">
            Not saved: {failed}. Your words are still here.{" "}
            <button type="button" className="ok-btn ok-btn-quiet" onClick={() => void send(latest.current)}>
              Try again
            </button>
          </span>
        ) : null}
        {status.kind === "idle" && !problem && !failed ? (
          <span className="ok-muted">{readOnly || !save ? "Read only" : "Saves by itself as you type"}</span>
        ) : null}
      </p>
    </div>
  );
}
