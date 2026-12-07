"use client";

import { useId, useMemo, useState } from "react";
import type { Decision, Status, WaitingItem } from "../core/approval";
import { KNOWLEDGE_ID, QUEUE_ID, spoken, UNDO_MS } from "../settings/allowances";
import { useOsKit } from "./context";
import { formatMoney, formatStamp } from "./format";
import { kitFeatures } from "./Knowledge";
import { ListAndRecord, type Row } from "./ListAndRecord";
import { StateCard } from "./StateCard";

type QRow = Row & { item: WaitingItem };

const ATTENTION_GROUP = "Needs a look";
/** What each status means to the person reading it. */
const STATUS_WORDS: Record<Status, string> = {
  waiting: "waiting for a decision",
  sending: "stuck while sending: it may or may not have gone out",
  sent: "sent",
  "sent-back": "sent back",
  declined: "dropped",
  failed: "did not go out",
};
/** What a decision should leave behind; anything else means the item was not as the screen showed. */
const EXPECTED: Record<Decision, Status> = { yes: "sent", "send-back": "sent-back", no: "declined" };

/**
 * The approval queue screen: what is waiting, and exactly what would go out. Yes, Not like this,
 * No. A decision waits behind Undo before it is made; the platform's `decide` (which calls the
 * queue's own decide) runs only after that. Whether a person may decide comes from the one role
 * file the shell holds (`can("approve")`), and a payment is shown only to a role that handles money.
 * Items that are stuck while sending or failed sit in their own group, "Needs a look", in plain
 * words; the screen never sends them again.
 */
export function QueueScreen({
  items,
  approver,
  decide,
  recordHref,
  initialOpen,
  note,
}: {
  items: WaitingItem[];
  /** Who can say yes, named on the read-only card. */
  approver: string;
  /** Calls the queue's decide. Return what it returns: the screen says so when the item was not waiting any more. */
  decide: (id: string, decision: Decision, note?: string) => unknown;
  recordHref?: (r: NonNullable<WaitingItem["record"]>) => string;
  initialOpen?: string | null;
  /** A line under the request (the demo marks its sample rows here). */
  note?: string;
}) {
  const { settings, offerUndo, base, can } = useOsKit();
  const words = settings.needs.words;
  const [done, setDone] = useState<Set<string>>(new Set());
  const money = can("money");
  const rows = useMemo<QRow[]>(() => {
    const mine = items.filter((i) => (money || i.kind !== "pay") && !done.has(i.id));
    return [...mine.filter((i) => i.status === "waiting"), ...mine.filter((i) => i.status === "sending" || i.status === "failed")].map(
      (i) => ({ id: i.id, item: i }),
    );
  }, [items, done, money]);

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
      commit: async () => {
        const answer = await decide(row.id, decision, text);
        const now = answer && typeof answer === "object" && "status" in answer ? (answer as WaitingItem) : null;
        if (!now || now.status === EXPECTED[decision]) return;
        throw new Error(
          now.status === "failed"
            ? `It did not go out${now.error ? ` (${now.error})` : ""}. It is under ${ATTENTION_GROUP}; nothing was sent twice.`
            : `It was no longer waiting: it is ${STATUS_WORDS[now.status]}.`,
        );
      },
      restore: putBack,
    });
  };

  const page = kitFeatures(words).find((f) => f.id === QUEUE_ID);
  return (
    <ListAndRecord<QRow>
      screen={QUEUE_ID}
      rows={rows}
      initialOpen={initialOpen}
      listState={
        rows.length === 0
          ? {
              kind: "empty",
              title: "Nothing is waiting",
              body: <p>Every send and every payment stops here first. None is waiting now.</p>,
              step: { label: "Read how this works", href: `${base}/${KNOWLEDGE_ID}` },
            }
          : null
      }
      custom={{
        label: words.queue,
        noun: ["request", "requests"],
        knowledge: page?.knowledge ?? [],
        group: (r) => (r.item.status === "waiting" ? "" : ATTENTION_GROUP),
        row: (r) => (
          <>
            <b className="ok-row-title">{r.item.what}</b>
            <span className="ok-row-meta">
              {r.item.status === "waiting" ? kindWord(r.item) : `${kindWord(r.item)} · ${STATUS_WORDS[r.item.status]}`}
              {r.item.amountCents !== undefined ? ` · ${formatMoney(r.item.amountCents)}` : ""}
            </span>
          </>
        ),
        record: (r) => <Request row={r} approver={approver} act={act} recordHref={recordHref} note={note} />,
      }}
    />
  );
}

const kindWord = (i: WaitingItem) => (i.kind === "pay" ? "Payment" : "Send");

function Request({
  row,
  approver,
  act,
  recordHref,
  note,
}: {
  row: QRow;
  approver: string;
  act: (row: QRow, d: Decision, sentence: string, note?: string) => void;
  recordHref?: (r: NonNullable<WaitingItem["record"]>) => string;
  note?: string;
}) {
  const { settings, can, Link } = useOsKit();
  const words = settings.needs.words;
  const i = row.item;
  const [back, setBack] = useState(false);
  const [why, setWhy] = useState("");
  const id = useId();
  const when = formatStamp(i.at, settings.platform.timeZone);
  return (
    <div className="ok-record-body">
      <span className="ok-kind">{kindWord(i)}</span>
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
      {i.status !== "waiting" ? (
        <div className="ok-field">
          <span className="ok-label">Where it stands</span>
          <p className={i.status === "failed" ? "ok-danger" : undefined}>
            {i.status === "failed"
              ? `It did not go out${i.error ? `: ${i.error}` : ""}. Nothing was sent.`
              : "It was handed over to send, then the app stopped before it could note the result. It may have gone out."}
          </p>
          <p className="ok-small ok-muted">
            Check where it was meant to go before sending it again. The kit never sends it a second time by itself.
          </p>
        </div>
      ) : can("approve") ? (
        back ? (
          <form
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
              onClick={() => act(row, "yes", `${i.kind === "pay" ? "Paying" : "Sending"} in ${spoken(UNDO_MS)}: ${i.what}.`)}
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
    </div>
  );
}
