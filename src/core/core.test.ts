import { describe, expect, it, vi } from "vitest";
import { UNDO_MS } from "../settings/allowances";
import { createApprovalQueue, memoryQueueStore } from "./approval";
import { keyAction, keyWords } from "./keys";
import { knowledgeProblems } from "./knowledge";
import { position, recordFromSearch, searchWithRecord, stepId } from "./record";
import { defineRoles } from "./roles";
import { createDebouncer, createSaveTracker, createUndoWindow } from "./timing";
import { createKnownVersions, createVersionedStore } from "./versions";

const ids = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];

describe("record: '3 of 9', step up and down, the URL holds the open record", () => {
  it("says where the open record sits", () => {
    expect(position(ids, "c")).toEqual({ index: 3, total: 9, label: "3 of 9" });
    expect(position(ids, "zz")).toBeNull();
  });
  it("steps one up or down and stops at either end", () => {
    expect(stepId(ids, "c", 1)).toBe("d");
    expect(stepId(ids, "c", -1)).toBe("b");
    expect(stepId(ids, "a", -1)).toBeNull();
    expect(stepId(ids, "i", 1)).toBeNull();
    expect(stepId(ids, null, 1)).toBe("a");
  });
  it("reads and writes the record in the query, keeping the list's filters", () => {
    expect(recordFromSearch("?view=table&record=gardance")).toBe("gardance");
    expect(searchWithRecord("?view=table&q=dance", "gardance")).toBe("?view=table&q=dance&record=gardance");
    expect(searchWithRecord("?view=table&record=gardance", null)).toBe("?view=table");
  });
});

describe("keys: j/k and arrows move, / searches, a letter never steals a field", () => {
  const k = (key: string, extra: Partial<Parameters<typeof keyAction>[0]> = {}) =>
    keyAction({ key, metaKey: false, ctrlKey: false, altKey: false, inField: false, ...extra });
  it("maps the keys", () => {
    expect(k("j")).toBe("next");
    expect(k("ArrowDown")).toBe("next");
    expect(k("k")).toBe("prev");
    expect(k("ArrowUp")).toBe("prev");
    expect(k("/")).toBe("search");
    expect(k("k", { metaKey: true })).toBe("search");
    expect(k("Escape")).toBe("close");
    expect(k("e")).toBe("edit");
  });
  it("says each shortcut in words from the same table the keys come from", () => {
    expect(keyWords("next")).toBe("j or the down arrow");
    expect(keyWords("prev")).toBe("k or the up arrow");
    expect(keyWords("search")).toBe("/ or Command K");
  });
  it("ignores letters while typing, but Escape and Cmd-K still work", () => {
    expect(k("j", { inField: true })).toBeNull();
    expect(k("ArrowDown", { inField: true })).toBeNull();
    expect(k("Escape", { inField: true })).toBe("close");
    expect(k("k", { inField: true, metaKey: true })).toBe("search");
  });
});

describe("undo strip: six seconds, waits while the person is on it", () => {
  it("expires six seconds after it starts, and holding pauses it", () => {
    vi.useFakeTimers();
    const gone = vi.fn();
    const w = createUndoWindow(gone);
    expect(UNDO_MS).toBe(6000);
    w.start();
    vi.advanceTimersByTime(5000);
    w.hold();
    vi.advanceTimersByTime(20000);
    expect(gone).not.toHaveBeenCalled();
    w.release();
    vi.advanceTimersByTime(5999);
    expect(gone).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(gone).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});

describe("autosave: one save model, a stale save is refused and shown", () => {
  it("debounces and flushes", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = createDebouncer(fn, 800);
    d.schedule();
    d.schedule();
    vi.advanceTimersByTime(799);
    expect(fn).not.toHaveBeenCalled();
    d.flush();
    expect(fn).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
  it("tracks what the server holds", () => {
    const t = createSaveTracker("a");
    expect(t.begin("a")).toBe(false);
    expect(t.begin("ab")).toBe(true);
    expect(t.unsaved("ab")).toBe(true);
    t.finish("ab", true);
    expect(t.unsaved("ab")).toBe(false);
  });
  it("the store refuses a save made against an older version, and says whose is showing", async () => {
    const store = createVersionedStore({ gardance: { summary: "one" } });
    const first = await store.save("gardance", 1, { summary: "two" }, "Arabela");
    expect(first).toMatchObject({ ok: true, version: 2 });
    const stale = await store.save("gardance", 1, { summary: "mine" }, "Robin");
    expect(stale).toMatchObject({ ok: false, reason: "stale", theirs: { summary: "two" }, by: "Arabela" });
    expect((await store.read("gardance"))?.value.summary).toBe("two");
  });
  it("known versions raise from results and are replaced after a conflict", () => {
    const kv = createKnownVersions({ gardance: 3 });
    kv.raise({ gardance: 5 });
    expect(kv.get("gardance")).toBe(5);
    kv.adopt({ gardance: 4 });
    expect(kv.get("gardance")).toBe(5);
    kv.markStale();
    kv.adopt({ gardance: 4 });
    expect(kv.get("gardance")).toBe(4);
  });
});

describe("roles: one place a role is decided", () => {
  const roles = defineRoles([
    { id: "arabela", name: "Arabela", approves: false, money: true, logins: false, writes: true },
    { id: "robin", name: "Robin", approves: true, money: true, logins: true, writes: true },
    { id: "kathie", name: "Kathie", approves: false, money: false, logins: false, writes: false },
  ]);
  it("everyone sees a new feature from day one unless it touches money or logins", () => {
    expect(roles.sees("kathie", { touches: [] })).toBe(true);
    expect(roles.sees("kathie", { touches: ["money"] })).toBe(false);
    expect(roles.sees("arabela", { touches: ["money"] })).toBe(true);
    expect(roles.sees("arabela", { touches: ["logins"] })).toBe(false);
  });
  it("answers each question from the one file, and an unknown person may do nothing", () => {
    expect(roles.can("robin", "approve")).toBe(true);
    expect(roles.can("arabela", "approve")).toBe(false);
    expect(roles.can("kathie", "write")).toBe(false);
    expect(roles.can("nobody", "read")).toBe(false);
  });
});

describe("approval queue: every send and every payment waits for a tap, any size", () => {
  const roles = defineRoles([
    { id: "jake", name: "Jake", approves: true, money: true, logins: true, writes: true },
    { id: "arabela", name: "Arabela", approves: false, money: true, logins: false, writes: true },
  ]);
  const setup = () => {
    const sent: unknown[] = [];
    const q = createApprovalQueue({ roles });
    const newsletter = q.outlet("send", "newsletter", async (p: { to: string; body: string }) => void sent.push(p));
    const refund = q.outlet("pay", "refund", async (p: { cents: number }) => void sent.push(p));
    return { q, newsletter, refund, sent };
  };

  it("a request never goes out by itself, even one cent", async () => {
    const { q, refund, sent } = setup();
    const w = await refund.request({ cents: 1 }, { what: "Refund one cent", by: "arabela" });
    expect(w.status).toBe("waiting");
    expect(sent).toEqual([]);
    expect((await q.waiting()).map((x) => x.id)).toEqual([w.id]);
  });

  it("an outlet hands back only `request`: the deliver function cannot be reached", () => {
    const { q, newsletter } = setup();
    expect(Object.keys(newsletter)).toEqual(["request"]);
    expect(Object.keys(q).sort()).toEqual(["decide", "get", "needsAttention", "outlet", "waiting"]);
    expect(JSON.stringify(q)).not.toMatch(/deliver/);
  });

  it("only an approver's Yes sends it, once", async () => {
    const { q, newsletter, sent } = setup();
    const w = await newsletter.request({ to: "list", body: "Gardance" }, { what: "Newsletter", by: "arabela" });
    await expect(q.decide(w.id, "yes", "arabela")).rejects.toThrow(/cannot approve/);
    expect(sent).toEqual([]);
    await q.decide(w.id, "yes", "jake");
    await q.decide(w.id, "yes", "jake");
    expect(sent).toHaveLength(1);
    expect((await q.get(w.id))?.status).toBe("sent");
  });

  it("'Not like this' sends it back with a note; 'No' drops it; neither sends", async () => {
    const { q, newsletter, sent } = setup();
    const a = await newsletter.request({ to: "list", body: "x" }, { what: "A", by: "arabela" });
    const b = await newsletter.request({ to: "list", body: "y" }, { what: "B", by: "arabela" });
    await q.decide(a.id, "send-back", "jake", "Change the date");
    await q.decide(b.id, "no", "jake");
    expect(await q.get(a.id)).toMatchObject({ status: "sent-back", note: "Change the date", decidedBy: "jake" });
    expect((await q.get(b.id))?.status).toBe("declined");
    expect(sent).toEqual([]);
  });

  it("a decision that is not yes, send-back or no is refused and sends nothing", async () => {
    const { q, newsletter, sent } = setup();
    const w = await newsletter.request({ to: "list", body: "x" }, { what: "A", by: "arabela" });
    await expect(q.decide(w.id, "decline" as never, "jake")).rejects.toThrow(/not a decision/);
    await expect(q.decide(w.id, undefined as never, "jake")).rejects.toThrow(/not a decision/);
    expect(sent).toEqual([]);
    expect((await q.get(w.id))?.status).toBe("waiting");
  });

  it("two approvers tapping Yes together on a slow store deliver once", async () => {
    const base = memoryQueueStore();
    const slow = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const store = {
      ...base,
      get: async (id: string) => {
        const item = await base.get(id);
        await slow(10);
        return item;
      },
      claim: async (...args: Parameters<typeof base.claim>) => {
        await slow(5);
        return base.claim(...args);
      },
    };
    const roles2 = defineRoles([
      { id: "jake", name: "Jake", approves: true, money: true, logins: true, writes: true },
      { id: "sil", name: "Sil", approves: true, money: true, logins: false, writes: true },
    ]);
    const q = createApprovalQueue({ roles: roles2, store });
    const sent: unknown[] = [];
    const out = q.outlet("pay", "refund", async (p: unknown) => void sent.push(p));
    const w = await out.request({ cents: 500 }, { what: "Refund", by: "jake", amountCents: 500 });
    await Promise.all([q.decide(w.id, "yes", "jake"), q.decide(w.id, "yes", "sil")]);
    expect(sent).toHaveLength(1);
    expect((await q.get(w.id))?.status).toBe("sent");
  });

  it("a failed delivery is marked failed with its reason, and can be asked again", async () => {
    const q = createApprovalQueue({ roles });
    const out = q.outlet("send", "mail", async () => {
      throw new Error("mail server down");
    });
    const w = await out.request({}, { what: "A", by: "arabela" });
    expect(await q.decide(w.id, "yes", "jake")).toMatchObject({ status: "failed", error: "mail server down" });
  });

  it("when the write after delivery fails it is reported, never retried, and the item stays 'sending'", async () => {
    const base = memoryQueueStore();
    const store = {
      ...base,
      claim: async (id: string, from: Parameters<typeof base.claim>[1], to: Parameters<typeof base.claim>[2], patch?: object) => {
        if (to === "sent") throw new Error("database blinked");
        return base.claim(id, from, to, patch);
      },
    };
    const q = createApprovalQueue({ roles, store });
    const sent: unknown[] = [];
    const out = q.outlet("send", "mail", async (p: unknown) => void sent.push(p));
    const w = await out.request({ body: "x" }, { what: "A", by: "arabela" });
    await expect(q.decide(w.id, "yes", "jake")).rejects.toThrow(/went out, but the queue could not record it/);
    expect(sent).toHaveLength(1);
    expect((await q.get(w.id))?.status).toBe("sending");
    await q.decide(w.id, "yes", "jake");
    expect(sent).toHaveLength(1);
  });

  it("a role that approves but does not handle money can neither see nor decide a payment", async () => {
    const twoRoles = defineRoles([
      { id: "jake", name: "Jake", approves: true, money: true, logins: true, writes: true },
      { id: "sil", name: "Sil", approves: true, money: false, logins: false, writes: true },
    ]);
    const q = createApprovalQueue({ roles: twoRoles });
    const sent: unknown[] = [];
    const mail = q.outlet("send", "mail", async (p: unknown) => void sent.push(p));
    const refund = q.outlet("pay", "refund", async (p: unknown) => void sent.push(p));
    const m = await mail.request({ body: "hi" }, { what: "Newsletter", by: "sil" });
    const r = await refund.request({ cents: 500 }, { what: "Refund", by: "sil", amountCents: 500 });
    expect((await q.waiting("sil")).map((x) => x.id)).toEqual([m.id]);
    expect((await q.waiting("jake")).map((x) => x.id).sort()).toEqual([m.id, r.id].sort());
    for (const d of ["yes", "no", "send-back"] as const)
      await expect(q.decide(r.id, d, "sil")).rejects.toThrow(/cannot decide on payments/);
    expect((await q.get(r.id))?.status).toBe("waiting");
    expect(sent).toEqual([]);
    await q.decide(m.id, "yes", "sil");
    expect(sent).toHaveLength(1);
  });

  it("items stuck while sending or failed are listed for a look, never sent again by themselves", async () => {
    const base = memoryQueueStore();
    let crash = true;
    const store = {
      ...base,
      claim: async (id: string, from: Parameters<typeof base.claim>[1], to: Parameters<typeof base.claim>[2], patch?: object) => {
        if (to === "sent" && crash) throw new Error("power cut");
        return base.claim(id, from, to, patch);
      },
    };
    const q = createApprovalQueue({ roles, store });
    const sent: unknown[] = [];
    const ok = q.outlet("send", "mail", async (p: unknown) => void sent.push(p));
    const bad = q.outlet("send", "sms", async () => {
      throw new Error("carrier down");
    });
    const a = await ok.request({ n: 1 }, { what: "A", by: "arabela" });
    const b = await bad.request({ n: 2 }, { what: "B", by: "arabela" });
    const c = await ok.request({ n: 3 }, { what: "C", by: "arabela" });
    await expect(q.decide(a.id, "yes", "jake")).rejects.toThrow();
    await q.decide(b.id, "yes", "jake");
    const attention = await q.needsAttention();
    expect(attention.map((x) => [x.id, x.status]).sort()).toEqual(
      [
        [a.id, "sending"],
        [b.id, "failed"],
      ].sort(),
    );
    expect((await q.waiting()).map((x) => x.id)).toEqual([c.id]);
    crash = false;
    await q.decide(a.id, "yes", "jake");
    await q.decide(b.id, "yes", "jake");
    expect(sent).toHaveLength(1);
  });

  it("when the failed mark cannot be written, the delivery error is kept in what is thrown", async () => {
    const base = memoryQueueStore();
    const store = {
      ...base,
      claim: async (id: string, from: Parameters<typeof base.claim>[1], to: Parameters<typeof base.claim>[2], patch?: object) => {
        if (to === "failed") throw new Error("database blinked");
        return base.claim(id, from, to, patch);
      },
    };
    const q = createApprovalQueue({ roles, store });
    const out = q.outlet("send", "mail", async () => {
      throw new Error("mail server down");
    });
    const w = await out.request({}, { what: "A", by: "arabela" });
    const err = await q.decide(w.id, "yes", "jake").catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/mail server down/);
    expect((err as Error).message).toMatch(/database blinked/);
    expect(((err as Error).cause as Error).message).toBe("mail server down");
    expect((await q.get(w.id))?.status).toBe("sending");
  });

  it("default ids do not collide across queues made at the same moment", async () => {
    const make = () => {
      const q = createApprovalQueue({ roles, now: () => new Date(0) });
      return q.outlet("send", "mail", async () => {});
    };
    const ids = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        make()
          .request({}, { what: `x${i}`, by: "arabela" })
          .then((w) => w.id),
      ),
    );
    expect(new Set(ids).size).toBe(50);
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("No or Send back on an item that is no longer waiting answers with its real status", async () => {
    const { q, newsletter } = setup();
    const w = await newsletter.request({ to: "l", body: "x" }, { what: "A", by: "arabela" });
    await q.decide(w.id, "yes", "jake");
    expect((await q.decide(w.id, "no", "jake")).status).toBe("sent");
    expect((await q.decide(w.id, "send-back", "jake", "late")).status).toBe("sent");
  });

  it("an outlet must be named and named once", () => {
    const q = createApprovalQueue({ roles });
    q.outlet("send", "mail", async () => {});
    expect(() => q.outlet("send", "mail", async () => {})).toThrow(/twice/);
  });

  it("there is no size threshold: the options refuse one", () => {
    expect(() => createApprovalQueue({ roles, autoApproveUnder: 100 } as never)).toThrow(/every send and every payment/i);
  });

  it("outlets are declared at start-up: the first request closes the list", async () => {
    const { q, newsletter } = setup();
    await newsletter.request({ to: "list", body: "x" }, { what: "A", by: "arabela" });
    expect(() => q.outlet("send", "late", async () => {})).toThrow(/at start-up/);
  });
});

describe("knowledge: every feature registers one plain-words page", () => {
  it("names each feature that has none, or one too thin to help", () => {
    const features = [
      { id: "happenings", title: "Happenings", knowledge: ["Each row is one program.", "Tap a row to open it."] },
      { id: "rooms", title: "Rooms", knowledge: [] },
      { id: "doors", title: "Doors" } as never,
    ];
    const p = knowledgeProblems(features);
    expect(p.join("\n")).toMatch(/rooms/);
    expect(p.join("\n")).toMatch(/doors/);
    expect(p.join("\n")).not.toMatch(/happenings/);
  });
});
