// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WaitingItem } from "../core/approval";
import { defineRoles } from "../core/roles";
import { createVersionedStore } from "../core/versions";
import { defineOsKit, type OsKitInput } from "../settings";
import { AutosaveField, ListAndRecord, OsShell, QueueScreen, StateCard, type StateKind } from "./index";

const settingsInput: OsKitInput = {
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
        views: ["cards", "table"],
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
};
const settings = defineOsKit(settingsInput);

const rows = Array.from({ length: 9 }, (_, i) => ({
  id: `p${i + 1}`,
  title: `Program ${i + 1}`,
  type: "Talk",
  start: `2026-0${9 - Math.floor(i / 3)}-1${i % 3}`,
  venue: i === 0 ? "" : "The Courtyard",
  summary: `Summary ${i + 1}`,
}));

const roles = defineRoles([
  { id: "jake", name: "Jake", approves: true, money: true, logins: true, writes: true },
  { id: "team", name: "Team", approves: false, money: false, logins: false, writes: true },
]);
const shell = (children: React.ReactNode, current = "happenings", role = "jake") => (
  <OsShell
    settings={settings}
    current={current}
    roles={roles}
    person={{ name: "Arabela", role }}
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

describe("list and record: nothing typed or decided is lost from view", () => {
  it("a saved change stays when you step away and come back", async () => {
    const store = createVersionedStore(Object.fromEntries(rows.map((r) => [r.id, r])));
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
    fireEvent.change(box, { target: { value: "Summary 3, edited" } });
    await act(async () => {
      fireEvent.blur(box);
    });
    fireEvent.keyDown(window, { key: "j" });
    fireEvent.keyDown(window, { key: "k" });
    expect((screen.getByLabelText("Summary, as published") as HTMLTextAreaElement).value).toBe("Summary 3, edited");
  });

  it("a saved change offers Undo, and Undo puts the words back and saves them", async () => {
    const store = createVersionedStore(Object.fromEntries(rows.map((r) => [r.id, r])));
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
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "Rewritten" } });
    await act(async () => {
      fireEvent.blur(box);
    });
    expect(screen.getByText("Saved the summary, as published.")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    });
    expect(box.value).toBe("Summary 3");
    expect((await store.read("p3"))?.value.summary).toBe("Summary 3");
  });

  it("a wide screen with nothing in the URL opens the first record", () => {
    render(shell(<ListAndRecord screen="happenings" recordType="program" rows={rows} />));
    expect(screen.getByText("1 of 9")).toBeTruthy();
    expect(window.location.search).toBe("?record=p1");
  });

  it("a phone with nothing in the URL keeps the list in front", () => {
    const mm = window.matchMedia;
    window.matchMedia = ((q: string) => ({ ...mm(q), matches: true })) as typeof window.matchMedia;
    try {
      render(shell(<ListAndRecord screen="happenings" recordType="program" rows={rows} />));
      expect(window.location.search).toBe("");
    } finally {
      window.matchMedia = mm;
    }
  });
});

describe("the code pass: waits, failures and races", () => {
  const item: WaitingItem = {
    id: "w1",
    kind: "pay",
    outlet: "refund",
    what: "Refund one ticket",
    preview: "$20 back to the card.",
    payload: {},
    by: "Arabela",
    at: "2026-12-06T19:20:00.000Z",
    status: "waiting",
    amountCents: 2000,
  };
  const second: WaitingItem = { ...item, id: "w2", what: "Second refund", preview: "$10 back." };

  it("a second Yes never cuts the first one's six seconds short", () => {
    vi.useFakeTimers();
    const decide = vi.fn();
    render(shell(<QueueScreen items={[item, second]} approver="Jake" decide={decide} initialOpen="w1" />, "queue"));
    fireEvent.click(screen.getByRole("button", { name: "Yes, send it" }));
    act(() => vi.advanceTimersByTime(3000));
    fireEvent.click(screen.getByRole("button", { name: "Yes, send it" }));
    expect(decide).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(3000));
    expect(decide).toHaveBeenCalledTimes(1);
    expect(decide).toHaveBeenCalledWith("w1", "yes", undefined);
    act(() => vi.advanceTimersByTime(3000));
    expect(decide).toHaveBeenCalledTimes(2);
  });

  it("a Yes whose decide fails comes back to the list and says it did not go through", async () => {
    vi.useFakeTimers();
    const decide = vi.fn().mockRejectedValue(new Error("The card company said no."));
    render(shell(<QueueScreen items={[item]} approver="Jake" decide={decide} initialOpen="w1" />, "queue"));
    fireEvent.click(screen.getByRole("button", { name: "Yes, send it" }));
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByRole("alert").textContent).toMatch(/did not go through.*card company said no/i);
    expect(screen.getAllByText("Refund one ticket").length).toBeGreaterThan(0);
  });

  it("leaving the page while a Yes waits asks first", () => {
    vi.useFakeTimers();
    render(shell(<QueueScreen items={[item]} approver="Jake" decide={() => {}} initialOpen="w1" />, "queue"));
    fireEvent.click(screen.getByRole("button", { name: "Yes, send it" }));
    const e = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  it("a record named in the address wins over opening the first", () => {
    window.history.replaceState(null, "", "/happenings?record=p5");
    render(shell(<ListAndRecord screen="happenings" recordType="program" rows={rows} />));
    expect(screen.getByText("5 of 9")).toBeTruthy();
    expect(window.location.search).toBe("?record=p5");
  });

  it("two saves sent before the first comes back are never a false clash", async () => {
    vi.useFakeTimers();
    const store = createVersionedStore(Object.fromEntries(rows.map((r) => [r.id, r])));
    const slow = (id: string, patch: Partial<(typeof rows)[number]>, against: number) =>
      new Promise<Awaited<ReturnType<typeof store.save>>>((ok) => setTimeout(() => ok(store.save(id, against, patch, "Arabela")), 20));
    render(shell(<ListAndRecord screen="happenings" recordType="program" rows={rows} initialOpen="p3" versions={{ p3: 1 }} save={slow} />));
    const box = screen.getByLabelText("Summary, as published") as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: "One" } });
    fireEvent.blur(box);
    fireEvent.change(box, { target: { value: "One two" } });
    fireEvent.blur(box);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(screen.queryByText(/Someone else saved/)).toBeNull();
    expect((await store.read("p3"))?.value.summary).toBe("One two");
  });

  it("a clash met after stepping away is waiting on the record when you come back", async () => {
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
    fireEvent.change(screen.getByLabelText("Summary, as published"), { target: { value: "Mine" } });
    await act(async () => {
      fireEvent.keyDown(window, { key: "j" });
    });
    expect(screen.getByText("Not saved. Open it to see why.")).toBeTruthy();
    await act(async () => {
      fireEvent.keyDown(window, { key: "k" });
    });
    expect(screen.getByText(/Someone else saved summary, as published first/i)).toBeTruthy();
    expect((screen.getByLabelText("Summary, as published") as HTMLTextAreaElement).value).toBe("Theirs");
  });

  it("a person with no role sees no screens in the menu", () => {
    render(
      <OsShell
        settings={settings}
        current="happenings"
        person={{ name: "Someone" }}
        roles={roles}
        houses={[]}
        house=""
        signOutHref="/signout"
        onFeedback={() => {}}
      >
        <p>work</p>
      </OsShell>,
    );
    const rail = screen.getByRole("navigation", { name: "Test menu" });
    expect(within(rail).queryByRole("link", { name: /Happenings/ })).toBeNull();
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
    render(shell(<QueueScreen items={[item]} approver="Jake" decide={decide} initialOpen="w1" />, "queue"));
    expect(screen.getByText("Gardance is on Sunday.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Yes, send it" }));
    expect(decide).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(6000));
    expect(decide).toHaveBeenCalledWith("w1", "yes", undefined);
  });
  it("a decided request leaves the list and the next one opens", () => {
    vi.useFakeTimers();
    const second = { ...item, id: "w2", what: "RSVP confirmations", preview: "See you Thursday." };
    render(shell(<QueueScreen items={[item, second]} approver="Jake" decide={() => {}} initialOpen="w1" />, "queue"));
    fireEvent.click(screen.getByRole("button", { name: "Yes, send it" }));
    expect(screen.getByText("See you Thursday.")).toBeTruthy();
    expect(screen.getByText("1 of 1")).toBeTruthy();
  });
  it("someone who cannot approve sees who can, and no Yes", () => {
    render(shell(<QueueScreen items={[item]} approver="Jake" decide={() => {}} initialOpen="w1" />, "queue", "team"));
    expect(screen.getByText("Waiting for Jake")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Yes, send it" })).toBeNull();
  });
});

describe("the kit's own rules, kept honest", () => {
  const program = rows[2] as (typeof rows)[number];
  const field = { key: "summary", label: "Summary", kind: "longtext" as const };

  it("a link field never becomes a script address", () => {
    const linkSettings = defineOsKit({
      platform: { name: "Test Desk", short: "Test" },
      needs: {
        screens: [{ id: "links", label: "Links", path: "/links", recordType: "site", knowledge: ["One line.", "Two lines."] }],
        recordTypes: {
          site: {
            one: "site",
            many: "sites",
            title: "name",
            view: "cards",
            fields: [
              { key: "name", label: "Name", kind: "text" },
              { key: "url", label: "Address", kind: "link" },
            ],
          },
        },
      },
    });
    render(
      <OsShell settings={linkSettings} current="links" person={{ name: "A" }} signOutHref="/out" onFeedback={() => {}}>
        <ListAndRecord screen="links" recordType="site" rows={[{ id: "a", name: "A", url: "javascript:alert(1)" }]} initialOpen="a" />
      </OsShell>,
    );
    expect(screen.getByText("javascript:alert(1)").closest("a")).toBeNull();
  });

  it("AutosaveField used alone says a failed save did not go through and offers another try", async () => {
    vi.useFakeTimers();
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error("the server is away"))
      .mockResolvedValue({ ok: true, version: 2, value: program, at: "x" });
    render(shell(<AutosaveField row={program} field={field} save={save} readOnly={false} />));
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "Mine" } });
    await act(async () => {
      vi.advanceTimersByTime(900);
    });
    expect(screen.getByText(/Not saved: the server is away/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await act(async () => {});
    expect(save).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Saved at/)).toBeTruthy();
  });

  it("Saved at prints in the platform's time zone", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-06T19:10:00.000Z") });
    const zoned = defineOsKit({ platform: { name: "Test Desk", short: "Test", timeZone: "Asia/Tokyo" } });
    const save = vi.fn().mockResolvedValue({ ok: true, version: 2, value: program, at: "x" });
    render(
      <OsShell settings={zoned} current="x" person={{ name: "A" }} signOutHref="/out" onFeedback={() => {}}>
        <AutosaveField row={program} field={field} save={save} readOnly={false} />
      </OsShell>,
    );
    fireEvent.change(screen.getByLabelText("Summary"), { target: { value: "Mine" } });
    await act(async () => {
      vi.advanceTimersByTime(900);
    });
    expect(screen.getByText("Saved at 4:10 AM")).toBeTruthy();
  });

  it("switching the Undo strip off applies a change at once and shows no strip", () => {
    const off = defineOsKit({ ...settingsInput, needs: { ...settingsInput.needs, parts: { undoStrip: false } } });
    const onArchive = vi.fn();
    render(
      <OsShell settings={off} current="happenings" person={{ name: "A" }} signOutHref="/out" onFeedback={() => {}}>
        <ListAndRecord screen="happenings" recordType="program" rows={rows} initialOpen="p3" onArchive={onArchive} />
      </OsShell>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Archive this program" }));
    expect(onArchive).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(document.querySelector(".ok-undo")).toBeNull();
  });

  it("the list reads the view back from the address", () => {
    window.history.replaceState(null, "", "/happenings?view=table");
    render(shell(<ListAndRecord screen="happenings" recordType="program" rows={rows} />));
    expect(document.querySelector("table.ok-table")).toBeTruthy();
  });
});
