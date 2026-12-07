import { readFileSync } from "node:fs";
import { UI_DEFAULT_MS, UI_MAX_MS, UI_MIN_MS } from "@iserlabs/web-kit/motion/tokens";
import { describe, expect, it } from "vitest";
import * as A from "./allowances";
import { ALLOWANCES, checkSettings, DEFAULT_LOOK, defineOsKit, drift, PRESET_NAMES, PRESETS } from "./index";
import { palettesShown } from "./palette";

const base = { kit: "0.2.0", platform: { name: "Test Desk", short: "Test" } };

describe("settings: defaults are the picked direction (Rail and record)", () => {
  it("a file naming only the platform resolves to the d2 defaults", () => {
    const s = defineOsKit(base);
    expect(s.look.density).toBe("regular");
    expect(s.look.motion).toBe("calm");
    expect(s.look.rail).toBe("labels");
    expect(s.look.recordPanel).toBe(DEFAULT_LOOK.recordPanel);
    expect(s.needs.parts.feedback).toBe(true);
    expect(s.needs.parts.approvalQueue).toBe(true);
    expect(checkSettings(base)).toEqual([]);
  });

  it("a preset fills the look, and the file's own choices win over it", () => {
    const s = defineOsKit({ ...base, preset: "back-office", look: { density: "regular" } });
    expect(s.look.theme).toBe(PRESETS["back-office"].look.theme);
    expect(s.look.density).toBe("regular");
  });

  it("ships three to four named presets, each passing its own check", () => {
    expect(PRESET_NAMES.length).toBeGreaterThanOrEqual(3);
    expect(PRESET_NAMES.length).toBeLessThanOrEqual(4);
    for (const p of PRESET_NAMES) expect(checkSettings({ ...base, preset: p }), p).toEqual([]);
  });
});

describe("settings: anything not on the allowance list, or past its limit, fails", () => {
  it("a platform time zone must be a real one", () => {
    expect(checkSettings({ platform: { name: "A", short: "A", timeZone: "America/New_York" } })).toEqual([]);
    expect(checkSettings({ platform: { name: "A", short: "A", timeZone: "Mars/Olympus" } }).join(" ")).toMatch(/not a time zone/);
  });

  it("an unknown key is refused by name", () => {
    expect(checkSettings({ ...base, look: { glow: true } }).join("\n")).toMatch(/look\.glow is not on the allowance list/);
    expect(checkSettings({ ...base, needs: { autoApproveUnder: 50 } }).join("\n")).toMatch(
      /needs\.autoApproveUnder is not on the allowance list/,
    );
  });

  it("a named choice outside its steps is refused, naming the steps", () => {
    expect(checkSettings({ ...base, look: { density: "ultra" } }).join("\n")).toMatch(/density.*compact, regular, roomy/);
    expect(checkSettings({ ...base, look: { motion: "wild" } }).join("\n")).toMatch(/motion.*still, calm, lively/);
  });

  it("a bounded number outside its range is refused", () => {
    expect(checkSettings({ ...base, look: { recordPanel: 90 } }).join("\n")).toMatch(/recordPanel.*between/);
  });

  it("caps hold: extra rail links, screens, roles", () => {
    const links = Array.from({ length: ALLOWANCES.railLinks.cap + 1 }, (_, i) => ({ label: `L${i}`, href: `/l${i}` }));
    expect(checkSettings({ ...base, needs: { railLinks: links } }).join("\n")).toMatch(/railLinks.*at most/);
  });

  it("Feedback can never be switched off", () => {
    expect(checkSettings({ ...base, needs: { parts: { feedback: false } } }).join("\n")).toMatch(/Feedback/);
  });

  it("the approval queue cannot be switched off where sends or payments exist", () => {
    expect(checkSettings({ ...base, needs: { outward: ["send"], parts: { approvalQueue: false } } }).join("\n")).toMatch(/approval queue/i);
    expect(checkSettings({ ...base, needs: { outward: [], parts: { approvalQueue: false } } })).toEqual([]);
  });

  it("fonts are self-hosted only, and never Inter, bare system-ui or Geist", () => {
    const face = (family: string, src: string) => ({ family, files: [{ src, weight: "400" }], weight: 400, fallback: "sans-serif" });
    const g = checkSettings({ ...base, look: { fonts: { text: face("Lora", "https://fonts.gstatic.com/s/lora.woff2") } } });
    expect(g.join("\n")).toMatch(/self-hosted/);
    const i = checkSettings({ ...base, look: { fonts: { text: face("Inter", "/fonts/inter.woff2") } } });
    expect(i.join("\n")).toMatch(/Inter/);
  });

  it("every own screen carries a plain-words knowledge page", () => {
    const s = { ...base, needs: { screens: [{ id: "rooms", label: "Rooms", path: "/rooms" }] } };
    expect(checkSettings(s).join("\n")).toMatch(/rooms.*knowledge/i);
  });

  it("brand colors must still read: dark text on a light accent fails", () => {
    const r = checkSettings({ ...base, look: { colors: { accent: "#f4d35e", onAccent: "#ffffff" } } });
    expect(r.join("\n")).toMatch(/onAccent on accent/);
  });

  it("a dark or both theme needs a dark palette", () => {
    expect(checkSettings({ ...base, look: { theme: "both" } }).join("\n")).toMatch(/dark palette/);
  });
});

describe("settings: drift is visible", () => {
  it("lists every choice that differs from the default, with where it came from", () => {
    const d = drift(defineOsKit({ ...base, preset: "sangha", look: { density: "compact" } }));
    expect(d.find((x) => x.key === "look.density")).toMatchObject({ value: "compact", from: "platform" });
    expect(d.some((x) => x.from === "preset sangha")).toBe(true);
  });
});

describe("settings: the motion band is web-kit's", () => {
  it("the three numbers copied into settings equal web-kit's motion tokens", () => {
    expect([A.UI_MIN_MS, A.UI_DEFAULT_MS, A.UI_MAX_MS]).toEqual([UI_MIN_MS, UI_DEFAULT_MS, UI_MAX_MS]);
  });
});

describe("rail links go only to a path or a secure address", () => {
  it("the check names a link that does not, including a protocol-relative one", () => {
    for (const href of ["javascript:alert(1)", "//evil.example/x", "http://plain.example", "mailto:a@b.c", ""]) {
      expect(checkSettings({ ...base, needs: { railLinks: [{ label: "Bad", href }] } }).join("\n"), href).toMatch(/railLinks\[0\]\.href/);
    }
    expect(
      checkSettings({
        ...base,
        needs: {
          railLinks: [
            { label: "A", href: "/a" },
            { label: "B", href: "https://b.example/x" },
          ],
        },
      }),
    ).toEqual([]);
  });

  it("resolving settings refuses one too, so a platform cannot skip the check", () => {
    expect(() => defineOsKit({ ...base, needs: { railLinks: [{ label: "Bad", href: "javascript:alert(1)" }] } })).toThrow(
      /rail link "Bad"/,
    );
  });
});

describe("palettesShown lives with the palette, so browser code never imports the validator", () => {
  it("names the page palette, then the dark one for a theme that has both", () => {
    const look = defineOsKit({ ...base, preset: "back-office" }).look;
    expect(palettesShown(look).map((p) => p.name)).toEqual(["look.dark"]);
    expect(palettesShown(defineOsKit(base).look).map((p) => p.name)).toEqual(["look.colors"]);
  });

  it("the look code does not import the check", () => {
    expect(readFileSync(new URL("../react/look.ts", import.meta.url), "utf8")).not.toMatch(/settings\/check/);
  });
});
