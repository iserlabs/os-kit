"use client";

import { useId, useMemo, useState } from "react";
import type { Decision, WaitingItem } from "../core/approval";
import { useOsKit } from "./context";
import { formatMoney } from "./format";
import { KnowledgeNote, kitFeatures } from "./Knowledge";
import { ListAndRecord, type Row } from "./ListAndRecord";
import { StateCard } from "./StateCard";

type QRow = Row & { item: WaitingItem };

/**
 * The approval queue screen: what is waiting, and exactly what would go out. Yes, Not like this,
 * No. A decision waits six seconds behind Undo before it is made; the platform's `decide` (which
 * calls the queue's own decide) runs only after that.
 */
export function QueueScreen({
  items,
  canApprove,
  approver,
  decide,
  recordHref,
  initialOpen,
  note,
}: {
  items: WaitingItem[];
  canApprove: boolean;
  /** Who can say yes, named on the read-only card. */
  approver: string;
  decide: (id: string, decision: Decision, note?: string) => void | Promise<void>;
  recordHref?: (r: NonNullable<WaitingItem["record"]>) => string;
  initialOpen?: string | null;
  /** A line under the request (the demo marks its sample rows here). */
  note?: string;
}) {
  const { words, offerUndo, Link, settings } = useOsKit();
  const [done, setDone] = useState<Set<string>>(new Set());
  const rows = useMemo<QRow[]>(
    () => items.filter((i) => i.status === "waiting" && !done.has(i.id)).map((i) => ({ id: i.id, item: i })),
    [items, done],
  );

  const act = (row: QRow, decision: Decision, sentence: string, text?: string) => {
    setDone((d) => new Set(d).add(row.id));
    const putBack = () =>
      setDone((d) => {
        const n = new Set(d);
        n.delete(row.id);
        return n;
      });
    offerUndo({
      sentence,
      undo: putBack,
      commit: () => decide(row.id, decision, text),
      restore: putBack,
    });
  };

  return (
    <ListAndRecord<QRow>
      screen="queue"
      heading={words.queue}
      noun={["request", "requests"]}
      rows={rows}
      initialOpen={initialOpen}
      listState={
        rows.length === 0
          ? {
              kind: "empty",
              title: "Nothing is waiting",
              body: <p>Every send and every payment stops here first. None is waiting now.</p>,
              step: { label: "Read how this works", onClick: () => document.getElementById("ok-know")?.setAttribute("open", "") },
            }
          : null
      }
      renderRow={(r) => (
        <>
          <b className="ok-row-title">{r.item.what}</b>
          <span className="ok-row-meta">
            {r.item.kind === "pay" ? "Payment" : "Send"}
            {r.item.amountCents !== undefined ? ` · ${formatMoney(r.item.amountCents)}` : ""}
          </span>
        </>
      )}
      renderRecord={(r) => (
        <Request
          row={r}
          canApprove={canApprove}
          approver={approver}
          act={act}
          recordHref={recordHref}
          note={note}
          Link={Link}
          words={words}
          timeZone={settings.platform.timeZone}
        />
      )}
      groupOf={undefined}
    />
  );
}

function Request({
  row,
  canApprove,
  approver,
  act,
  recordHref,
  note,
  Link,
  words,
  timeZone,
}: {
  row: QRow;
  canApprove: boolean;
  approver: string;
  act: (row: QRow, d: Decision, sentence: string, note?: string) => void;
  recordHref?: (r: NonNullable<WaitingItem["record"]>) => string;
  note?: string;
  Link: ReturnType<typeof useOsKit>["Link"];
  words: ReturnType<typeof useOsKit>["words"];
  timeZone?: string;
}) {
  const i = row.item;
  const [back, setBack] = useState(false);
  const [why, setWhy] = useState("");
  const id = useId();
  const when = new Date(i.at).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: timeZone ?? "America/New_York",
  });
  const q = kitFeatures(words).find((f) => f.id === "queue");
  return (
    <div className="ok-record-body">
      <span className="ok-kind">{i.kind === "pay" ? "Payment" : "Send"}</span>
      <h2 className="ok-title" tabIndex={-1}>
        {i.what}
      </h2>
      <dl className="ok-facts">
        <div className={i.amountCents !== undefined ? "ok-fact" : "ok-fact ok-wide"}>
          <dt className="ok-label">Asked by</dt>
          <dd className="ok-fact-v">
            {i.by}, {when}
          </dd>
        </div>
        {i.amountCents !== undefined ? (
          <div className="ok-fact">
            <dt className="ok-label">Amount</dt>
            <dd className="ok-fact-v ok-money">{formatMoney(i.amountCents)}</dd>
          </div>
        ) : null}
        {i.record ? (
          <div className="ok-fact ok-wide">
            <dt className="ok-label">On the record</dt>
            <dd className="ok-fact-v">{recordHref ? <Link href={recordHref(i.record)}>{i.record.title}</Link> : i.record.title}</dd>
          </div>
        ) : null}
      </dl>
      {i.preview ? (
        <div className="ok-field">
          <span className="ok-label">Exactly what goes out</span>
          <div className="ok-preview">{i.preview}</div>
        </div>
      ) : null}
      {canApprove ? (
        back ? (
          <form
            className="ok-sendback"
            onSubmit={(e) => {
              e.preventDefault();
              act(row, "send-back", `Sent back: ${i.what}.`, why);
            }}
          >
            <label className="ok-label" htmlFor={`${id}-why`}>
              What should change?
            </label>
            <textarea id={`${id}-why`} className="ok-input ok-textarea" value={why} onChange={(e) => setWhy(e.target.value)} />
            <div className="ok-acts">
              <button type="submit" className="ok-btn ok-btn-main">
                Send it back with this note
              </button>
              <button type="button" className="ok-btn" onClick={() => setBack(false)}>
                Keep it waiting
              </button>
            </div>
          </form>
        ) : (
          <div className="ok-acts">
            <button
              type="button"
              className="ok-btn ok-btn-main"
              onClick={() => act(row, "yes", `${i.kind === "pay" ? "Paying" : "Sending"} in six seconds: ${i.what}.`)}
            >
              {words.approve}
            </button>
            <button type="button" className="ok-btn" onClick={() => setBack(true)}>
              {words.sendBack}
            </button>
            <button type="button" className="ok-btn" onClick={() => act(row, "no", `Dropped: ${i.what}.`)}>
              {words.decline}
            </button>
          </div>
        )
      ) : (
        <StateCard
          kind="readOnly"
          title={`Waiting for ${approver}`}
          body={<p>Only {approver} can say yes to a send or a payment. It stays here until then.</p>}
          step={{ label: "Back to the list", href: "?" }}
        />
      )}
      {note ? <p className="ok-small ok-muted">{note}</p> : null}
      {q ? <KnowledgeNote screen={{ label: q.title, knowledge: q.knowledge }} /> : null}
    </div>
  );
}
