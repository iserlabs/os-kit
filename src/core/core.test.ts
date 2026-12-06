import { describe, expect, it, vi } from "vitest";
import {
  createApprovalQueue,
  createDebouncer,
  createKnownVersions,
  createSaveTracker,
  createUndoWindow,
  createVersionedStore,
  defineFeatures,
  defineRoles,
  keyAction,
  knowledgeProblems,
  memoryQueueStore,
  position,
  recordFromSearch,
  searchWithRecord,
  stepId,
  UNDO_MS,
} from "./index";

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
    { id: "arabela", name: "Arabela", approves: false, money: true, logins: false, scope: "all", writes: true },
    { id: "robin", name: "Robin", approves: true, money: true, logins: true, scope: "all", writes: true },
    { id: "kathie", name: "Kathie", approves: false, money: false, logins: false, scope: "shared", writes: false },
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
    { id: "jake", name: "Jake", approves: true, money: true, logins: true, scope: "all", writes: true },
    { id: "arabela", name: "Arabela", approves: false, money: true, logins: false, scope: "all", writes: true },
  ]);
  const setup = () => {
    const sent: unknown[] = [];
    const q = createApprovalQueue({ roles });
    const newsletter = q.outlet("send", async (p: { to: string; body: string }) => void sent.push(p));
    const refund = q.outlet("pay", async (p: { cents: number }) => void sent.push(p));
    return { q, newsletter, refund, sent };
  };

  it("a request never goes out by itself, even one cent", async () => {
    const { q, refund, sent } = setup();
    const w = await refund.request({ cents: 1 }, { what: "Refund one cent", by: "arabela" });
    expect(w.status).toBe("waiting");
    expect(sent).toEqual([]);
    expect(q.waiting().map((x) => x.id)).toEqual([w.id]);
  });

  it("an outlet hands back only `request`: the deliver function cannot be reached", () => {
    const { q, newsletter } = setup();
    expect(Object.keys(newsletter)).toEqual(["request"]);
    expect(Object.keys(q).sort()).toEqual(["decide", "get", "outlet", "seal", "waiting"]);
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
    expect(q.get(w.id)?.status).toBe("sent");
  });

  it("'Not like this' sends it back with a note; 'No' drops it; neither sends", async () => {
    const { q, newsletter, sent } = setup();
    const a = await newsletter.request({ to: "list", body: "x" }, { what: "A", by: "arabela" });
    const b = await newsletter.request({ to: "list", body: "y" }, { what: "B", by: "arabela" });
    await q.decide(a.id, "send-back", "jake", "Change the date");
    await q.decide(b.id, "no", "jake");
    expect(q.get(a.id)).toMatchObject({ status: "sent-back", note: "Change the date", decidedBy: "jake" });
    expect(q.get(b.id)?.status).toBe("declined");
    expect(sent).toEqual([]);
  });

  it("a decision that is not yes, send-back or no is refused and sends nothing", async () => {
    const { q, newsletter, sent } = setup();
    const w = await newsletter.request({ to: "list", body: "x" }, { what: "A", by: "arabela" });
    await expect(q.decide(w.id, "decline" as never, "jake")).rejects.toThrow(/not a decision/);
    await expect(q.decide(w.id, undefined as never, "jake")).rejects.toThrow(/not a decision/);
    expect(sent).toEqual([]);
    expect(q.get(w.id)?.status).toBe("waiting");
  });

  it("once it went out it is marked sent, even if the first write of that fails", async () => {
    const base = memoryQueueStore();
    let failOnce = true;
    const store = {
      ...base,
      update: async (id: string, patch: Parameters<typeof base.update>[1]) => {
        if (patch.status === "sent" && failOnce) {
          failOnce = false;
          throw new Error("database blinked");
        }
        return base.update(id, patch);
      },
    };
    const q = createApprovalQueue({ roles, store });
    const sent: unknown[] = [];
    const out = q.outlet("send", async (p: unknown) => void sent.push(p));
    const w = await out.request({ body: "x" }, { what: "A", by: "arabela" });
    await q.decide(w.id, "yes", "jake");
    expect(sent).toHaveLength(1);
    expect(q.get(w.id)?.status).toBe("sent");
  });

  it("there is no size threshold: the options refuse one", () => {
    expect(() => createApprovalQueue({ roles, autoApproveUnder: 100 } as never)).toThrow(/every send and every payment/i);
  });

  it("after seal() no new outlet can be added (outlets are declared in one file at start)", () => {
    const { q } = setup();
    q.seal();
    expect(() => q.outlet("send", async () => {})).toThrow(/sealed/);
  });
});

describe("knowledge: every feature registers one plain-words page", () => {
  it("names each feature that has none, or one too thin to help", () => {
    const features = defineFeatures([
      { id: "happenings", title: "Happenings", knowledge: ["Each row is one program.", "Tap a row to open it."] },
      { id: "rooms", title: "Rooms", knowledge: [] },
      { id: "doors", title: "Doors" } as never,
    ]);
    const p = knowledgeProblems(features);
    expect(p.join("\n")).toMatch(/rooms/);
    expect(p.join("\n")).toMatch(/doors/);
    expect(p.join("\n")).not.toMatch(/happenings/);
  });
});
