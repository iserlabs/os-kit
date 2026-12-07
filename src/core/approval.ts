import { OUTWARD } from "../settings/allowances";
import type { Outward } from "../settings/types";
import type { Roles } from "./roles";

/**
 * THE APPROVAL QUEUE. Every send and every payment waits for a tap, any size (Jake, 6 December 2026).
 *
 * Skipping it is impossible by construction: a platform hands its deliver function (the thing that
 * actually emails, texts or pays) to `outlet()`, and gets back an object whose only method is
 * `request()`. The deliver function is held inside this closure and is called from exactly one
 * place, `decide(id, "yes", approver)`, after the one role file says that person approves and the
 * store's claim says this tap won. There is no threshold, no "auto" option and no bypass
 * argument; passing one throws.
 *
 * A platform keeps every raw sender in the one file that registers its outlets, and the testing
 * helper `findDirectOutwardCalls` fails its build if a raw sender is called anywhere else.
 */

export type Status = "waiting" | "sending" | "sent" | "sent-back" | "declined" | "failed";
const DECISIONS = ["yes", "send-back", "no"] as const;
export type Decision = (typeof DECISIONS)[number];

export type WaitingItem<P = unknown> = {
  id: string;
  kind: Outward;
  outlet: string;
  /** What this is, in plain words: "Newsletter about Gardance". */
  what: string;
  /** Exactly what would go out, as the person will receive it. */
  preview?: string;
  /** Money in integer cents, never a float. */
  amountCents?: number;
  record?: { type: string; id: string; title: string };
  payload: P;
  by: string;
  at: string;
  status: Status;
  note?: string;
  decidedBy?: string;
  decidedAt?: string;
  error?: string;
};

type Maybe<T> = T | Promise<T>;

/**
 * Where waiting items live. Every method may be async, so a database can implement it honestly.
 * `claim` is the one that matters: a compare-and-set that moves an item from one status to
 * another only if it still has the first, and says whether this call was the one that moved it.
 * In SQL: `UPDATE ... SET status = $to WHERE id = $1 AND status = $from`, and one row changed
 * means true. It is what keeps two approvers tapping Yes together from delivering twice.
 */
export type QueueStore = {
  put(item: WaitingItem): Maybe<void>;
  get(id: string): Maybe<WaitingItem | null | undefined>;
  list(): Maybe<WaitingItem[]>;
  claim(id: string, from: Status, to: Status, patch?: Partial<WaitingItem>): Maybe<boolean>;
};

export function memoryQueueStore(): QueueStore {
  const items = new Map<string, WaitingItem>();
  return {
    put: async (i) => void items.set(i.id, structuredClone(i)),
    get: async (id) => {
      const i = items.get(id);
      return i ? structuredClone(i) : null;
    },
    list: async () => [...items.values()].map((i) => structuredClone(i)),
    claim: async (id, from, to, patch = {}) => {
      const i = items.get(id);
      if (!i || i.status !== from) return false;
      items.set(id, { ...i, ...patch, status: to });
      return true;
    },
  };
}

const OPTIONS = ["roles", "store", "now", "newId"] as const;
type Options = Pick<{ roles: Roles; store?: QueueStore; now?: () => Date; newId?: () => string }, (typeof OPTIONS)[number]>;

export function createApprovalQueue(options: Options) {
  for (const k of Object.keys(options))
    if (!(OPTIONS as readonly string[]).includes(k))
      throw new Error(
        `createApprovalQueue: "${k}" is not an option. Every send and every payment waits for a tap, any size; there is no threshold or bypass.`,
      );
  const { roles } = options;
  const store = options.store ?? memoryQueueStore();
  const now = options.now ?? (() => new Date());
  const newId = options.newId ?? (() => crypto.randomUUID());
  const delivers = new Map<string, (payload: unknown) => Promise<unknown>>();
  /* Outlets are declared once, at start-up; the first request or decision closes the list. */
  let started = false;

  /** `name` is stored on every waiting item, so it must stay the same across deploys. */
  const outlet = <P>(kind: Outward, name: string, deliver: (payload: P) => Promise<unknown>) => {
    if (started) throw new Error("createApprovalQueue: outlets are declared once, at start-up, before the first request");
    if (!OUTWARD.includes(kind)) throw new Error(`outlet kind must be ${OUTWARD.join(" or ")}, not ${String(kind)}`);
    if (delivers.has(name)) throw new Error(`outlet "${name}" is declared twice`);
    delivers.set(name, deliver as (p: unknown) => Promise<unknown>);
    return {
      /** Puts it in the queue. It goes out only after an approver taps Yes. */
      async request(
        payload: P,
        meta: { what: string; by: string; preview?: string; amountCents?: number; record?: WaitingItem["record"] },
      ) {
        started = true;
        if (meta.amountCents !== undefined && !Number.isInteger(meta.amountCents)) throw new Error("amountCents must be whole cents");
        const item: WaitingItem<P> = { id: newId(), kind, outlet: name, payload, ...meta, at: now().toISOString(), status: "waiting" };
        await store.put(item);
        return structuredClone(item);
      },
    };
  };

  const decide = async (id: string, decision: Decision, actor: string, note?: string): Promise<WaitingItem> => {
    started = true;
    const item = await store.get(id);
    if (!item) throw new Error("That request is not in the queue.");
    if (!DECISIONS.includes(decision)) throw new Error(`"${String(decision)}" is not a decision. The three are ${DECISIONS.join(", ")}.`);
    if (!roles.can(actor, "approve")) throw new Error(`${roles.displayName(actor)} cannot approve sends or payments.`);
    if (item.kind === "pay" && !roles.can(actor, "money")) throw new Error(`${roles.displayName(actor)} cannot decide on payments.`);
    const decided = { decidedBy: actor, decidedAt: now().toISOString() };
    const current = async () => (await store.get(id)) as WaitingItem;
    if (decision === "no") {
      await store.claim(id, "waiting", "declined", decided);
      return current();
    }
    if (decision === "send-back") {
      await store.claim(id, "waiting", "sent-back", { note: note?.trim() || "Sent back without a note.", ...decided });
      return current();
    }
    const deliver = delivers.get(item.outlet);
    if (!deliver) throw new Error(`No outlet "${item.outlet}" is declared, so nothing can go out.`);
    /* Only the tap that wins the claim delivers; a second Yes finds it already taken and does nothing. */
    if (!(await store.claim(id, "waiting", "sending", decided))) return current();
    try {
      await deliver(item.payload);
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      try {
        await store.claim(id, "sending", "failed", { error });
      } catch (writeError) {
        throw new Error(
          `It did not go out (${error}), and the queue could not record that (${writeError instanceof Error ? writeError.message : String(writeError)}). It stays marked sending; check before sending it again.`,
          { cause: e },
        );
      }
      return current();
    }
    try {
      await store.claim(id, "sending", "sent");
    } catch (e) {
      throw new Error(
        `It went out, but the queue could not record it (${e instanceof Error ? e.message : String(e)}). It stays marked sending; do not send it again.`,
      );
    }
    return current();
  };

  /* A person who may not handle money never sees payments, in any list. */
  const visibleTo = (actor: string | undefined) => (i: WaitingItem) => !actor || i.kind !== "pay" || roles.can(actor, "money");
  const listed = async (statuses: Status[], actor?: string) =>
    (await store.list()).filter((i) => statuses.includes(i.status) && visibleTo(actor)(i));

  return {
    outlet,
    decide,
    /** What waits for a tap. Pass the person asking, and payments are left out unless their role handles money. */
    waiting: (actor?: string) => listed(["waiting"], actor),
    /** Items a person must look at: stuck while sending (the app stopped mid-delivery) or failed. Never sent again by itself. */
    needsAttention: (actor?: string) => listed(["sending", "failed"], actor),
    get: async (id: string) => (await store.get(id)) ?? null,
  };
}
export type ApprovalQueue = ReturnType<typeof createApprovalQueue>;
