// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WaitingItem } from "../core/approval";
import { defineOsKit, type OsKitInput } from "../settings";
import { AutosaveField, KnowledgeScreen, ListAndRecord, OsShell, QueueScreen } from "./index";

const input: OsKitInput = {
  platform: { name: "Test Desk", short: "Test" },
  needs: {
    outward: ["send", "pay"],
    screens: [
      { id: "happenings", label: "Happenings", path: "/happenings", recordType: "program", knowledge: ["One row is one program."] },
      { id: "payouts", label: "Payouts", path: "/payouts", touches: ["money"], knowledge: ["Payouts, in words only the money roles see."] },
    ],
    recordTypes: {
      program: {
        one: "program",
        many: "programs",
        title: "title",
        view: "cards",
        fields: [{ key: "title", label: "Title", kind: "text" }],
      },
    },
    roles: [
      { id: "jake", name: "Jake", approves: true, money: true, logins: true, writes: true },
      { id: "sil", name: "Sil", approves: true, money: false, logins: false, writes: true },
      { id: "team", name: "Team", approves: false, money: false, logins: false, writes: true },
    ],
  },
};
const settings = defineOsKit(input);

// No `roles` prop anywhere in this file: the shell reads them from the settings.
const shell = (children: ReactNode, role: string, s = settings, current = "happenings") => (
  <OsShell settings={s} current={current} person={{ name: "P", role }} signOutHref="/out" onFeedback={() => {}}>
    {children}
  </OsShell>
);

const base: WaitingItem = {
  id: "w1",
  kind: "send",
  outlet: "mail",
  what: "Newsletter",
  payload: {},
  by: "Arabela",
  at: "2026-12-06T19:00:00.000Z",
  status: "waiting",
};
const pay: WaitingItem = { ...base, id: "w2", kind: "pay", outlet: "refund", what: "Refund one ticket", amountCents: 2000 };

beforeEach(() => window.history.replaceState(null, "", "/happenings"));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the shell reads the roles from the settings, so seeing and doing agree", () => {
  it("a screen that touches money is hidden from a role without money, and shown to one with it", () => {
    const { unmount } = render(shell(<p>work</p>, "team"));
    const rail = screen.getByRole("navigation", { name: "Test menu" });
    expect(within(rail).queryByRole("link", { name: /Payouts/ })).toBeNull();
    expect(within(rail).getByRole("link", { name: /Happenings/ })).toBeTruthy();
    unmount();
    render(shell(<p>work</p>, "jake"));
    expect(within(screen.getByRole("navigation", { name: "Test menu" })).getByRole("link", { name: /Payouts/ })).toBeTruthy();
  });

  it("the same role file decides the Yes button: no roles prop, no Yes for the team, a Yes for the approver", () => {
    const { unmount } = render(
      shell(<QueueScreen items={[base]} approver="Jake" decide={() => {}} initialOpen="w1" />, "team", settings, "queue"),
    );
    expect(screen.queryByRole("button", { name: "Yes, send it" })).toBeNull();
    unmount();
    render(shell(<QueueScreen items={[base]} approver="Jake" decide={() => {}} initialOpen="w1" />, "jake", settings, "queue"));
    expect(screen.getByRole("button", { name: "Yes, send it" })).toBeTruthy();
  });

  it("the Knowledge screen lists only the screens the person may see", () => {
    const { unmount } = render(shell(<KnowledgeScreen />, "team", settings, "knowledge"));
    expect(screen.getByText("One row is one program.")).toBeTruthy();
    expect(screen.queryByText(/Payouts, in words/)).toBeNull();
    unmount();
    render(shell(<KnowledgeScreen />, "jake", settings, "knowledge"));
    expect(screen.getByText(/Payouts, in words/)).toBeTruthy();
  });

  it("the queue's help text uses the platform's own words for Yes, Not like this and No", () => {
    const worded = defineOsKit({
      ...input,
      needs: { ...input.needs, words: { approve: "Approve", sendBack: "Return it", decline: "Reject" } },
    });
    render(shell(<KnowledgeScreen />, "jake", worded, "knowledge"));
    expect(screen.getByText(/taps Approve, whatever the size/)).toBeTruthy();
    expect(screen.getByText(/Return it sends it back/)).toBeTruthy();
    expect(screen.getByText(/Reject drops it/)).toBeTruthy();
    expect(screen.queryByText(/taps Yes/)).toBeNull();
  });

  it("the shell refuses a menu link that is not a path or an https address, even if settings were built by hand", () => {
    const handBuilt = {
      ...settings,
      needs: {
        ...settings.needs,
        railLinks: [
          { label: "Fine", href: "/fine" },
          { label: "Sneaky", href: "javascript:alert(1)" },
          { label: "Away", href: "//evil.example/x" },
          { label: "Outside", href: "https://ok.example/y" },
        ],
      },
    };
    render(shell(<p>work</p>, "jake", handBuilt));
    const rail = screen.getByRole("navigation", { name: "Test menu" });
    expect(within(rail).getByRole("link", { name: /Fine/ })).toBeTruthy();
    expect(within(rail).getByRole("link", { name: /Outside/ })).toBeTruthy();
    expect(within(rail).queryByRole("link", { name: /Sneaky/ })).toBeNull();
    expect(within(rail).queryByRole("link", { name: /Away/ })).toBeNull();
  });
});

describe("the queue screen: payments, items that need a look, and a decision that met a changed item", () => {
  it("a role that approves but does not handle money sees only the sends", () => {
    render(shell(<QueueScreen items={[base, pay]} approver="Jake" decide={() => {}} />, "sil", settings, "queue"));
    expect(screen.getAllByText("Newsletter").length).toBeGreaterThan(0);
    expect(screen.queryByText("Refund one ticket")).toBeNull();
  });

  it("stuck and failed items sit in their own group in plain words, with no Yes to send them again", () => {
    const stuck: WaitingItem = { ...base, id: "w3", what: "Stuck mail", status: "sending" };
    const failed: WaitingItem = { ...base, id: "w4", what: "Failed text", status: "failed", error: "carrier down" };
    render(
      shell(<QueueScreen items={[stuck, base, failed]} approver="Jake" decide={() => {}} initialOpen="w4" />, "jake", settings, "queue"),
    );
    expect(screen.getByRole("heading", { name: "Needs a look" })).toBeTruthy();
    expect(screen.getByText(/Send · stuck while sending/)).toBeTruthy();
    expect(screen.getByText(/Send · did not go out/)).toBeTruthy();
    expect(screen.getByText(/It did not go out: carrier down\. Nothing was sent\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Yes, send it" })).toBeNull();
  });

  it("a No on an item that was already sent says so instead of doing nothing", async () => {
    vi.useFakeTimers();
    const decide = vi.fn().mockResolvedValue({ ...base, status: "sent" });
    render(shell(<QueueScreen items={[base]} approver="Jake" decide={decide} initialOpen="w1" />, "jake", settings, "queue"));
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    expect(decide).toHaveBeenCalledWith("w1", "no", undefined);
    expect(screen.getByRole("alert").textContent).toMatch(/no longer waiting: it is sent/);
  });

  it("a Yes whose delivery failed says it did not go out and where it is now", async () => {
    vi.useFakeTimers();
    const decide = vi.fn().mockResolvedValue({ ...base, status: "failed", error: "mail server down" });
    render(shell(<QueueScreen items={[base]} approver="Jake" decide={decide} initialOpen="w1" />, "jake", settings, "queue"));
    fireEvent.click(screen.getByRole("button", { name: "Yes, send it" }));
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByRole("alert").textContent).toMatch(/did not go out \(mail server down\).*Needs a look/);
  });
});

describe("leaving while a decision waits never makes it early", () => {
  it("the shell going away inside the six seconds does not send the Yes, and it stays waiting", () => {
    vi.useFakeTimers();
    const decide = vi.fn();
    const { unmount } = render(
      shell(<QueueScreen items={[base]} approver="Jake" decide={decide} initialOpen="w1" />, "jake", settings, "queue"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Yes, send it" }));
    unmount();
    act(() => vi.advanceTimersByTime(10000));
    expect(decide).not.toHaveBeenCalled();
  });

  it("an Archive still inside its window is not made either", () => {
    vi.useFakeTimers();
    const onArchive = vi.fn();
    const { unmount } = render(
      shell(
        <ListAndRecord screen="happenings" recordType="program" rows={[{ id: "a", title: "A" }]} initialOpen="a" onArchive={onArchive} />,
        "jake",
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Archive this program" }));
    unmount();
    act(() => vi.advanceTimersByTime(10000));
    expect(onArchive).not.toHaveBeenCalled();
  });
});

describe("a field used alone keeps its own version", () => {
  it("every save goes against the version the last one returned, never a false clash", async () => {
    vi.useFakeTimers();
    const row = { id: "a", summary: "" };
    const field = { key: "summary", label: "Summary", kind: "longtext" as const };
    let version = 0;
    const seen: number[] = [];
    const save = vi.fn(async (_id: string, patch: Record<string, unknown>, against: number) => {
      seen.push(against);
      if (against !== version) return { ok: false as const, reason: "stale" as const, version, theirs: row, by: null, at: "x" };
      version += 1;
      return { ok: true as const, version, value: { ...row, ...patch }, at: "x" };
    });
    render(shell(<AutosaveField row={row} field={field} save={save} readOnly={false} />, "jake"));
    for (const text of ["One", "Two", "Three"]) {
      fireEvent.change(screen.getByLabelText("Summary"), { target: { value: text } });
      await act(async () => {
        vi.advanceTimersByTime(900);
      });
    }
    expect(seen).toEqual([0, 1, 2]);
  });
});
