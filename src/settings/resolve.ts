import pkg from "../../package.json";
import { DEFAULT_LOOK, DEFAULT_NEEDS, DEFAULT_TIME_ZONE, isRailHref, LOOK_VALUES } from "./allowances";
import { PRESET_NAMES, PRESETS, type PresetName } from "./presets";
import type { Look, Needs, OsKitInput, OsKitSettings } from "./types";

/** The kit's own version: what `kit` falls back to, and what `os-kit check` compares a platform's `kit` with. */
export const KIT_VERSION: string = pkg.version;

const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

/** The platform's settings: defaults (the picked direction), then the preset, then the platform's own choices. */
export function defineOsKit(input: OsKitInput): OsKitSettings {
  const sources: Record<string, string> = {};
  const presetName = input.preset || null;
  if (presetName !== null && !(PRESET_NAMES as string[]).includes(presetName))
    throw new Error(`defineOsKit: preset "${presetName}" is not a preset; choose one of ${PRESET_NAMES.join(", ")}`);
  const preset = presetName ? PRESETS[presetName as PresetName] : null;
  let look: Look = structuredClone(DEFAULT_LOOK);
  if (preset) {
    look = structuredClone(preset.look) as Look;
    for (const k of LOOK_VALUES) if (look[k] !== DEFAULT_LOOK[k]) sources[`look.${k}`] = `preset ${presetName}`;
    if (differs(look.fonts, DEFAULT_LOOK.fonts)) sources["look.fonts"] = `preset ${presetName}`;
    if (differs(look.colors, DEFAULT_LOOK.colors)) sources["look.colors"] = `preset ${presetName}`;
    if (look.dark) sources["look.dark"] = `preset ${presetName}`;
  }
  const l = input.look ?? {};
  for (const k of LOOK_VALUES) {
    if (l[k] !== undefined) {
      (look as Record<string, unknown>)[k] = l[k];
      sources[`look.${k}`] = "platform";
    }
  }
  if (l.fonts) {
    look.fonts = { ...look.fonts, ...l.fonts };
    sources["look.fonts"] = "platform";
  }
  if (l.colors) {
    look.colors = { ...look.colors, ...l.colors };
    sources["look.colors"] = "platform";
  }
  if (l.dark) {
    look.dark = { ...(look.dark ?? look.colors), ...l.dark };
    sources["look.dark"] = "platform";
  }
  const n = input.needs ?? {};
  for (const l of n.railLinks ?? [])
    if (!isRailHref(l?.href))
      throw new Error(`defineOsKit: rail link "${l?.label}" must go to a path starting with / or an address starting with https://`);
  const needs: Needs = {
    outward: n.outward ?? DEFAULT_NEEDS.outward,
    parts: { ...DEFAULT_NEEDS.parts, ...n.parts },
    railLinks: n.railLinks ?? [],
    screens: n.screens ?? [],
    recordTypes: Object.fromEntries(
      Object.entries(n.recordTypes ?? {}).map(([k, t]) => [k, { ...t, view: t.view ?? preset?.listView ?? "cards" }]),
    ),
    roles: n.roles ?? [],
    words: { ...DEFAULT_NEEDS.words, ...n.words },
  };
  for (const k of Object.keys(n)) sources[`needs.${k}`] = "platform";
  const platform = { ...input.platform, timeZone: input.platform.timeZone ?? DEFAULT_TIME_ZONE };
  return { kit: input.kit ?? KIT_VERSION, platform, preset: presetName as PresetName | null, look, needs, sources };
}

/** Every choice that differs from the default, and where it came from. Drift is written down, never silent. */
export function drift(s: OsKitSettings): { key: string; value: string; from: string }[] {
  return Object.entries(s.sources).map(([key, from]) => {
    const [area, k] = key.split(".") as ["look" | "needs", string];
    const v = (s[area] as Record<string, unknown>)[k];
    const value = typeof v === "string" || typeof v === "number" ? String(v) : Array.isArray(v) ? `${v.length} item(s)` : "set";
    return { key, value, from };
  });
}
