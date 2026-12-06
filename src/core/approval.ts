import type { Outward } from "../settings/types";
import type { Roles } from "./roles";

/**
 * THE APPROVAL QUEUE. Every send and every payment waits for a tap, any size (Jake, 6 December 2026).
 *
 * Skipping it is impossible by construction: a platform hands its deliver function (the thing that
 * actually emails, texts or pays) to `outlet()`, and gets back an object whose only method is
 * `request()`. The deliver function is held inside this closure and is called from exactly one
 * place, `decide(id, "yes", approver)`, after the one role file says that person approves. There is
 * no threshold, no "auto" option and no bypass argument; passing one throws.
 *
 * A platform keeps every raw sender in the one file that registers its outlets, and the testing
 * helper `findDirectOutwardCalls` fails its build if a raw sender is called anywhere else.
 */

export type Status = "waiting" | "sending" | "sent" | "sent-back" | "declined" | "failed";
export type Decision = "yes" | "send-back" | "no";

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

export type QueueStore = {
  put(item: WaitingItem): void | Promise<void>;
  get(id: string): WaitingItem | null | undefined;
  list(): WaitingItem[];
  update(id: string, patch: Partial<WaitingItem>): void | Promise<void>;
};

export function memoryQueueStore(): QueueStore {
  const items = new Map<string, WaitingItem>();
  return {
    put: (i) => void items.set(i.id, structuredClone(i)),
    get: (id) => {
      const i = items.get(id);
      return i ? structuredClone(i) : null;
    },
    list: () => [...items.values()].map((i) => structuredClone(i)),
    update: (id, patch) => {
      const i = items.get(id);
      if (i) items.set(id, { ...i, ...patch });
    },
  };
}

type Options = { roles: Roles; store?: QueueStore; now?: () => Date; newId?: () => string };
const ALLOWED_OPTIONS = new Set(["roles", "store", "now", "newId"]);

export function createApprovalQueue(options: Options) {
  for (const k of Object.keys(options))
    if (!ALLOWED_OPTIONS.has(k))
      throw new Error(
        `createApprovalQueue: "${k}" is not an option. Every send and every payment waits for a tap, any size; there is no threshold or bypass.`,
      );
  const { roles } = options;
  const store = options.store ?? memoryQueueStore();
  const now = options.now ?? (() => new Date());
  let n = 0;
  const newId = options.newId ?? (() => `w${Date.now().toString(36)}${(n++).toString(36)}`);
  const delivers = new Map<string, (payload: unknown) => Promise<unknown>>();
  let sealed = false;

  const outlet = <P>(kind: Outward, deliver: (payload: P) => Promise<unknown>, name: string = `${kind}-${delivers.size + 1}`) => {
    if (sealed) throw new Error("createApprovalQueue: the queue is sealed; outlets are declared once, at start, in one file");
    if (kind !== "send" && kind !== "pay") throw new Error(`outlet kind must be send or pay, not ${String(kind)}`);
    if (delivers.has(name)) throw new Error(`outlet "${name}" is declared twice`);
    delivers.set(name, deliver as (p: unknown) => Promise<unknown>);
    return {
      /** Puts it in the queue. It goes out only after an approver taps Yes. */
      async request(
        payload: P,
        meta: { what: string; by: string; preview?: string; amountCents?: number; record?: WaitingItem["record"] },
      ) {
        if (meta.amountCents !== undefined && !Number.isInteger(meta.amountCents)) throw new Error("amountCents must be whole cents");
        const item: WaitingItem<P> = { id: newId(), kind, outlet: name, payload, ...meta, at: now().toISOString(), status: "waiting" };
        await store.put(item);
        return structuredClone(item);
      },
    };
  };

  const decide = async (id: string, decision: Decision, actor: string, note?: string): Promise<WaitingItem> => {
    const item = store.get(id);
    if (!item) throw new Error("That request is not in the queue.");
    if (decision !== "yes" && decision !== "no" && decision !== "send-back")
      throw new Error(`"${String(decision)}" is not a decision. The three are yes, send-back and no.`);
    if (!roles.can(actor, "approve")) throw new Error(`${roles.displayName(actor)} cannot approve sends or payments.`);
    if (item.status !== "waiting") return item;
    const decided = { decidedBy: actor, decidedAt: now().toISOString() };
    if (decision === "no") {
      await store.update(id, { status: "declined", ...decided });
    } else if (decision === "send-back") {
      await store.update(id, { status: "sent-back", note: note?.trim() || "Sent back without a note.", ...decided });
    } else {
      const deliver = delivers.get(item.outlet);
      if (!deliver) throw new Error(`No outlet "${item.outlet}" is declared, so nothing can go out.`);
      await store.update(id, { status: "sending", ...decided });
      /* Only the delivery itself can fail the item: once it went out, it is marked sent even if
         that write has to be retried, so a sent payment is never shown as failed. */
      let delivered = false;
      try {
        await deliver(item.payload);
        delivered = true;
      } catch (e) {
        await store.update(id, { status: "failed", error: e instanceof Error ? e.message : String(e) });
      }
      if (delivered) {
        try {
          await store.update(id, { status: "sent" });
        } catch {
          await store.update(id, { status: "sent" });
        }
      }
    }
    return store.get(id) as WaitingItem;
  };

  return {
    outlet,
    decide,
    waiting: () => store.list().filter((i) => i.status === "waiting"),
    get: (id: string) => store.get(id) ?? null,
    /** After start-up, no further outlet can be declared. */
    seal: () => {
      sealed = true;
    },
  };
}
export type ApprovalQueue = ReturnType<typeof createApprovalQueue>;
