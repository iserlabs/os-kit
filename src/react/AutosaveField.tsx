"use client";

import { useUnsavedWork } from "@iserlabs/web-kit/desk/unsaved";
import { useEffect, useId, useRef, useState } from "react";
import { createDebouncer, createSaveTracker, SAVE_DELAY_MS } from "../core/timing";
import type { createKnownVersions, SaveResult } from "../core/versions";
import type { Field } from "../settings/types";
import { timeNow } from "./format";
import { StateCard } from "./StateCard";

type Row = { id: string } & Record<string, unknown>;
export type SaveFn<R extends Row = Row> = (id: string, patch: Partial<R>, against: number) => Promise<SaveResult<R>>;
type Status = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: string } | { kind: "failed"; message: string };

/**
 * One long text field that saves itself: 0.8 seconds after typing stops, against the version this
 * screen last saw. A save made against an older version is refused by the store; the field then
 * shows theirs, keeps yours, and offers one step: put mine back.
 */
export function AutosaveField<R extends Row>({
  row,
  field,
  save,
  known,
  readOnly,
}: {
  row: R;
  field: Field;
  save?: SaveFn<R>;
  known: ReturnType<typeof createKnownVersions>;
  readOnly: boolean;
}) {
  const id = useId();
  const initial = String(row[field.key] ?? "");
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [conflict, setConflict] = useState<{ mine: string; by: string | null; at: string } | null>(null);
  const latest = useRef(initial);
  const tracker = useRef(createSaveTracker(initial));
  const { setDirty } = useUnsavedWork(`${row.id}:${field.key}`);

  const send = async (text: string) => {
    if (!save || !tracker.current.begin(text)) return;
    setStatus({ kind: "saving" });
    let res: SaveResult<R>;
    try {
      res = await save(row.id, { [field.key]: text } as Partial<R>, known.get(row.id));
    } catch (e) {
      tracker.current.finish(text, false);
      setStatus({ kind: "failed", message: e instanceof Error ? e.message : "the save did not reach the server" });
      return;
    }
    if (res.ok) {
      known.raise({ [row.id]: res.version });
      tracker.current.finish(text, true);
      setDirty(tracker.current.unsaved(latest.current));
      setStatus({ kind: "saved", at: timeNow() });
    } else if (res.reason === "stale") {
      known.markStale();
      known.adopt({ [row.id]: res.version });
      const theirs = String(res.theirs[field.key] ?? "");
      tracker.current = createSaveTracker(theirs);
      latest.current = theirs;
      setValue(theirs);
      setDirty(false);
      setConflict({ mine: text, by: res.by, at: res.at });
      setStatus({ kind: "idle" });
    } else {
      tracker.current.finish(text, false);
      setStatus({ kind: "failed", message: res.message });
    }
  };

  const debounce = useRef<ReturnType<typeof createDebouncer> | null>(null);
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    debounce.current = createDebouncer(() => void sendRef.current(latest.current), SAVE_DELAY_MS);
    /* Leaving the record (or the screen) sends what is waiting rather than dropping it. */
    return () => debounce.current?.flush();
  }, []);

  const label = field.label;
  const at = conflict ? new Date(conflict.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
  return (
    <div className="ok-field ok-field-long">
      {conflict ? (
        <StateCard
          kind="stale"
          title={`Someone else saved ${label.toLowerCase()} first`}
          body={
            <>
              <p>
                {conflict.by ?? "Someone"} saved theirs at {at}. Theirs is showing below; nothing of yours is lost. Yours was:
              </p>
              <blockquote className="ok-mine">{conflict.mine}</blockquote>
            </>
          }
          step={{
            label: "Put mine back",
            onClick: () => {
              const mine = conflict.mine;
              setConflict(null);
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
        className="ok-input ok-textarea"
        value={value}
        readOnly={readOnly || !save}
        data-ok-edit=""
        onChange={(e) => {
          latest.current = e.target.value;
          setValue(e.target.value);
          setDirty(true);
          debounce.current?.schedule();
        }}
        onBlur={() => debounce.current?.flush()}
      />
      <p className="ok-saveline" aria-live="polite">
        {status.kind === "saving" ? <span className="ok-muted">Saving</span> : null}
        {status.kind === "saved" ? <span className="ok-ok">Saved at {status.at}</span> : null}
        {status.kind === "failed" ? (
          <span className="ok-danger">
            Not saved: {status.message}. Your words are still here.{" "}
            <button type="button" className="ok-btn ok-btn-quiet" onClick={() => void send(latest.current)}>
              Try again
            </button>
          </span>
        ) : null}
        {status.kind === "idle" && !conflict ? (
          <span className="ok-muted">{readOnly || !save ? "Read only" : "Saves by itself as you type"}</span>
        ) : null}
      </p>
    </div>
  );
}
