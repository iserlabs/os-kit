// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  ALLOWANCES,
  BREAKPOINTS,
  checkSettings,
  defineOsKit,
  PRESET_NAMES,
  PRESETS,
  type PresetName,
  ratio,
  STEPS,
  TEXT_FLOOR,
} from "../settings";
import type { OsKitInput } from "../settings/types";
import { ListAndRecord, OsShell, StateCard } from "./index";
import { lookVars } from "./look";

/**
 * Every preset, and a seeded sample of combinations of every look choice, must still clear the
 * polish bar: text and focus contrast, 44px targets on every density, motion inside 150 to 250 ms
 * and off under reduced motion, the phone top bar and sheet, and Feedback on the screen.
 */

const CSS = readFileSync(join(import.meta.dirname, "../css/os-kit.css"), "utf8");
afterEach(cleanup);

const needs: OsKitInput["needs"] = {
  outward: ["send", "pay"],
  roles: [{ id: "jake", name: "Jake", approves: true, money: true, logins: true, writes: true }],
  screens: [
    {
      id: "happenings",
      label: "Happenings",
      path: "/happenings",
      recordType: "program",
      icon: "calendar",
      knowledge: ["Each row is one program.", "Tap a row to open it."],
    },
  ],
  recordTypes: {
    program: {
      one: "program",
      many: "programs",
      title: "title",
      view: "cards",
      views: ["cards", "table"],
      fields: [
        { key: "title", label: "Title", kind: "text" },
        { key: "start", label: "Date", kind: "date", inList: true },
        { key: "summary", label: "Summary", kind: "longtext" },
      ],
    },
  },
};
const rows = [
  {
    id: "a",
    title: "Gardance: A Site-Specific Contemporary Dance Performance in the Sculpture Garden and Courtyard",
    start: "2026-09-27",
    summary: "x",
  },
  { id: "b", title: "Sculpture in the Courtyard: Reception", start: "2026-09-27", summary: "y" },
];

const choice = <T extends readonly string[]>(xs: T) => fc.constantFrom(...xs);
const combo = fc.record({
  preset: fc.constantFrom(...PRESET_NAMES),
  typeScale: choice(STEPS.typeScale),
  density: choice(STEPS.density),
  radius: choice(STEPS.radius),
  surfaces: choice(STEPS.surfaces),
  accent: choice(STEPS.accent),
  icons: choice(STEPS.icons),
  motion: choice(STEPS.motion),
  rail: choice(STEPS.rail),
  recordPanel: fc.integer({ min: ALLOWANCES.recordPanel.min, max: ALLOWANCES.recordPanel.max }),
});

function inputFor(c: { preset: PresetName } & Record<string, unknown>): OsKitInput {
  const { preset, ...look } = c;
  const theme = PRESETS[preset].look.theme;
  return { platform: { name: "Matrix Desk", short: "Matrix", version: "0.0.0" }, preset, look: { ...look, theme }, needs };
}

function assertBar(input: OsKitInput) {
  expect(checkSettings(input)).toEqual([]);
  const s = defineOsKit(input);
  const v = lookVars(s.look);
  expect(v["--ok-tap"]).toBe("44px");
  const ms = Number.parseInt(v["--ok-dur"] ?? "", 10);
  expect(ms).toBeGreaterThanOrEqual(150);
  expect(ms).toBeLessThanOrEqual(250);
  expect(Number.parseFloat(v["--ok-fs-small"] ?? "0")).toBeGreaterThanOrEqual(TEXT_FLOOR);
  const pal = s.look.theme === "dark" && s.look.dark ? s.look.dark : s.look.colors;
  expect(ratio(pal.focus ?? pal.accent, pal.ground)).toBeGreaterThanOrEqual(3);
  expect(ratio(pal.onAccent, pal.accent)).toBeGreaterThanOrEqual(4.5);

  const { container } = render(
    <OsShell
      settings={s}
      current="happenings"
      person={{ name: "A person with a rather long name, Esq." }}
      signOutHref="/out"
      onFeedback={() => {}}
    >
      <ListAndRecord screen="happenings" recordType="program" rows={rows} initialOpen="a" />
    </OsShell>,
  );
  const app = container.querySelector(".ok-app") as HTMLElement;
  expect(app.dataset.okMotion).toBe(s.look.motion);
  // Phone: a top bar with the menu button, and the menu in a sheet.
  expect(container.querySelector(".ok-topbar [aria-label='Menu']")).toBeTruthy();
  expect(container.querySelector("dialog.ok-sheet")).toBeTruthy();
  // Feedback on the screen, in the rail and in the top bar.
  const named = (b: Element) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim();
  expect([...container.querySelectorAll("button")].filter((b) => named(b) === s.needs.words.feedback).length).toBeGreaterThanOrEqual(3);
  // Every control has a name a screen reader can say.
  for (const b of container.querySelectorAll("button, a")) {
    const name = (b.getAttribute("aria-label") ?? b.textContent ?? "").trim();
    expect(name.length, b.outerHTML.slice(0, 120)).toBeGreaterThan(0);
  }
  for (const i of container.querySelectorAll("input:not([type=radio]), textarea, select")) {
    const id = i.getAttribute("id");
    expect(id && container.querySelector(`label[for="${id}"]`), i.outerHTML.slice(0, 120)).toBeTruthy();
  }
  cleanup();
}

describe("matrix: every preset passes the polish bar", () => {
  it.each(PRESET_NAMES)("%s", (p) => assertBar(inputFor({ preset: p })));
});

describe("matrix: a seeded sample of combinations passes the polish bar", () => {
  it("120 combinations", () => {
    fc.assert(
      fc.property(combo, (c) => {
        assertBar(inputFor(c));
      }),
      { numRuns: 120, seed: 20261206 },
    );
  });
});

describe("the stylesheet holds the bar for every combination", () => {
  it("every control is at least 44px tall on every density (the tap size is not an allowance)", () => {
    for (const sel of [
      ".ok-btn {",
      ".ok-iconbtn {",
      ".ok-input {",
      ".ok-navlink {",
      ".ok-row {",
      ".ok-house > summary {",
      ".ok-jump-hit {",
      ".ok-view span {",
      ".ok-know summary {",
      ".ok-app .ok-signout {",
    ]) {
      const at = CSS.indexOf(sel);
      expect(at, sel).toBeGreaterThan(-1);
      const block = CSS.slice(at, CSS.indexOf("}", at));
      expect(block, sel).toMatch(/(min-height|height):\s*var\(--ok-tap\)/);
    }
  });

  it("every animation and transition runs on the kit's duration, and reduced motion stops them all", () => {
    const timed = (CSS.match(/(animation|transition)[^;{]*:[^;]*;/g) ?? []).filter((t) => !t.startsWith("animation-name"));
    for (const t of timed) if (!/none/.test(t)) expect(t, t).toMatch(/var\(--ok-dur(-exit)?\)/);
    expect(CSS).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*{[^}]*\.ok-app \*[\s\S]*?animation: none !important;\s*transition: none !important;/,
    );
  });

  it("every @media width in the stylesheet is one of BREAKPOINTS", () => {
    const widths = [...CSS.matchAll(/@media \(max-width: (\d+)px\)/g)].map((m) => Number(m[1]));
    expect(widths.length).toBeGreaterThan(0);
    for (const w of widths) expect(Object.values(BREAKPOINTS)).toContain(w);
    for (const w of Object.values(BREAKPOINTS)) expect(widths).toContain(w);
  });

  it("the phone layout opens the record over the list, and the top bar replaces the rail", () => {
    expect(CSS).toMatch(/@media \(max-width: 759px\)[\s\S]*\.ok-work\[data-open="true"\] \.ok-record\s*{\s*display: block;/);
    expect(CSS).toMatch(/@media \(max-width: 1099px\)[\s\S]*\.ok-rail\s*{\s*display: none;/);
  });

  it("a state card in any look still has exactly one step", () => {
    const s = defineOsKit(inputFor({ preset: "field" }));
    const { container } = render(
      <OsShell settings={s} current="happenings" person={{ name: "A" }} signOutHref="/out" onFeedback={() => {}}>
        <StateCard kind="error" title="Did not load" step={{ label: "Try again", onClick: () => {} }} />
      </OsShell>,
    );
    expect(container.querySelector(".ok-state")?.querySelectorAll("button, a").length).toBe(1);
  });
});
