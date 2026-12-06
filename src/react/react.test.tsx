// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WaitingItem } from "../core/approval";
import { createVersionedStore } from "../core/versions";
import { defineOsKit } from "../settings";
import { ListAndRecord, OsShell, QueueScreen, StateCard, type StateKind } from "./index";

const settings = defineOsKit({
  platform: { name: "Test Desk", short: "Test", version: "1.0.0" },
  needs: {
    outward: ["send"],
    screens: [
      {
        id: "happenings",
        label: "Happenings",
        path: "/happenings",
        recordType: "program",
        knowledge: ["Each row is one program.", "Tap a row to open it beside the list."],
      },
    ],
    recordTypes: {
      program: {
        one: "program",
        many: "programs",
        title: "title",
        kind: "type",
        subtitle: ["start"],
        view: "cards",
        groupBy: "start",
        fields: [
          { key: "title", label: "Title", kind: "text" },
          { key: "type", label: "Kind", kind: "text" },
          { key: "start", label: "Date", kind: "date", inList: true },
          { key: "venue", label: "Where", kind: "text" },
          { key: "summary", label: "Summary, as published", kind: "longtext" },
        ],
      },
    },
  },
});

const rows = Array.from({ length: 9 }, (_, i) => ({
  id: `p${i + 1}`,
  title: `Program ${i + 1}`,
  type: "Talk",
  start: `2026-0${9 - Math.floor(i / 3)}-1${i % 3}`,
  venue: i === 0 ? "" : "The Courtyard",
  summary: `Summary ${i + 1}`,
}));

const shell = (children: React.ReactNode, current = "happenings") => (
  <OsShell
    settings={settings}
    current={current}
    person={{ name: "Arabela" }}
    houses={[{ id: "n", label: "90 North" }]}
    house="n"
    signOutHref="/signout"
    onFeedback={() => {}}
  >
    {children}
  </OsShell>
);

beforeEach(() => window.history.replaceState(null, "", "/happenings"));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("shell: rail, Feedback on every screen, house, footer", () => {
  it("renders the menu, the Feedback button, the person, Sign out and the version", () => {
    render(shell(<p>work</p>));
    const rail = screen.getByRole("navigation", { name: "Test menu" });
    expect(
      within(rail)
        .getByRole("link", { name: /Happenings/ })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(within(rail).getByRole("link", { name: /Waiting for you/ })).toBeTruthy();
    expect(within(rail).getByRole("button", { name: /Feedback/ })).toBeTruthy();
    expect(within(rail).getByText("Arabela")).toBeTruthy();
    expect(within(rail).getByRole("link", { name: "Sign out" }).getAttribute("href")).toBe("/signout");
    expect(within(rail).getByText("Test Desk 1.0.0")).toBeTruthy();
    expect(within(rail).getByText(/House: 90 North/)).toBeTruthy();
    // On a phone the same menu lives in a sheet, and the top bar carries Feedback too.
    expect(document.querySelector("dialog.ok-sheet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Menu" })).toBeTruthy();
    expect(document.querySelectorAll(".ok-feedback, .ok-feedback-top").length).toBeGreaterThanOrEqual(2);
  });

  it("the Feedback button opens its box", () => {
    render(shell(<p>work</p>));
    const rail = screen.getByRole("navigation", { name: "Test menu" });
    fireEvent.click(within(rail).getByRole("button", { name: /Feedback/ }));
    expect(document.querySelector("dialog.ok-dialog")?.hasAttribute("open")).toBe(true);
  });
});

describe("list and record: '3 of 9', j and k, the URL holds the open record", () => {
  it("opens the record named in the URL beside the list and steps with j and k", () => {
    window.history.replaceState(null, "", "/happenings?view=cards&record=p3");
    render(shell(<ListAndRecord screen="happenings" recordType="program" rows={rows} initialOpen="p3" />));
    expect(screen.getByText("3 of 9")).toBeTruthy();
    fireEvent.keyDown(window, { key: "j" });
    expect(screen.getByText("4 of 9")).toBeTruthy();
    expect(window.location.search).toBe("?view=cards&record=p4");
    fireEvent.keyDown(window, { key: "ArrowUp" });
    fireEvent.keyDown(window, { key: "k" });
    expect(screen.getByText("2 of 9")).toBeTruthy();
  });

  it("a letter typed in a field never moves the record", () => {
    render(shell(<ListAndRecord screen="happenings" recordType="program" rows={rows} initialOpen="p3" />));
    const box = screen.getByLabelText("Summary, as published");
    fireEvent.keyDown(box, { key: "j" });
    expect(screen.getByText("3 of 9")).toBeTruthy();
  });

  it("a blank fact says it is missing on purpose", () => {
    render(shell(<ListAndRecord screen="happenings" recordType="program" rows={rows} initialOpen="p1" />));
    expect(screen.getByText("No where on record")).toBeTruthy();
  });

  it("archive takes the row out, offers Undo for six seconds, and only then archives", () => {
    vi.useFakeTimers();
    const onArchive = vi.fn();
    render(shell(<ListAndRecord screen="happenings" recordType="program" rows={rows} initialOpen="p3" onArchive={onArchive} />));
    fireEvent.click(screen.getByRole("button", { name: "Archive this program" }));
    expect(screen.getByText("Archived Program 3.")).toBeTruthy();
    expect(screen.getByText("3 of 8")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("3 of 9")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Archive this program" }));
    act(() => vi.advanceTimersByTime(5999));
    expect(onArchive).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onArchive).toHaveBeenCalledOnce();
  });

  it("a stale save is refused and shown as a card with one step: put mine back", async () => {
    const store = createVersionedStore(Object.fromEntries(rows.map((r) => [r.id, r])));
    await store.save("p3", 1, { summary: "Theirs" }, "Robin");
    render(
      shell(
        <ListAndRecord
          screen="happenings"
          recordType="program"
          rows={rows}
          initialOpen="p3"
          versions={{ p3: 1 }}
          save={(id, patch, against) => store.save(id, against, patch, "Arabela")}
        />,
      ),
    );
    const box = screen.getByLabelText("Summary, as published") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "Mine" } });
    await act(async () => {
      fireEvent.blur(box);
    });
    expect(await screen.findByText(/Someone else saved summary, as published first/i)).toBeTruthy();
    expect(box.value).toBe("Theirs");
    expect(screen.getByText("Mine")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Put mine back" })).toBeTruthy();
  });
});

describe("states: each is a card with exactly one next step", () => {
  it.each(["loading", "empty", "error", "readOnly", "notAllowed", "stale"] as StateKind[])("%s", (kind) => {
    render(shell(<StateCard kind={kind} title={`The ${kind} card`} step={{ label: "The one step", onClick: () => {} }} />));
    const card = screen.getByText(`The ${kind} card`).closest(".ok-state") as HTMLElement;
    expect(card.querySelectorAll("button, a").length).toBe(1);
  });
});

describe("approval queue screen: Yes waits behind Undo, then decides", () => {
  const item: WaitingItem = {
    id: "w1",
    kind: "send",
    outlet: "newsletter",
    what: "Newsletter about Gardance",
    preview: "Gardance is on Sunday.",
    payload: {},
    by: "Arabela",
    at: "2026-12-06T19:00:00.000Z",
    status: "waiting",
  };
  it("nothing is decided until the six seconds pass", () => {
    vi.useFakeTimers();
    const decide = vi.fn();
    render(shell(<QueueScreen items={[item]} canApprove approver="Jake" decide={decide} initialOpen="w1" />, "queue"));
    expect(screen.getByText("Gardance is on Sunday.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Yes, send it" }));
    expect(decide).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(6000));
    expect(decide).toHaveBeenCalledWith("w1", "yes", undefined);
  });
  it("someone who cannot approve sees who can, and no Yes", () => {
    render(shell(<QueueScreen items={[item]} canApprove={false} approver="Jake" decide={() => {}} initialOpen="w1" />, "queue"));
    expect(screen.getByText("Waiting for Jake")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Yes, send it" })).toBeNull();
  });
});
