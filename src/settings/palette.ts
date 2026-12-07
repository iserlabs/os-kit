import { parse, wcagContrast } from "culori";
import type { Look } from "./types";

/** The 90 North Desk tokens as shown on the picked board. Its keys are THE list of palette tokens. */
export const DEFAULT_COLORS = {
  ground: "oklch(0.962 0.004 80)",
  surface: "oklch(0.995 0.002 80)",
  ink: "oklch(0.21 0.006 60)",
  muted: "oklch(0.40 0.008 75)",
  line: "rgb(0 0 0 / 0.12)",
  accent: "oklch(0.47 0.13 45)",
  onAccent: "oklch(0.99 0.004 80)",
  tint: "oklch(0.94 0.03 45)",
  rail: "oklch(0.985 0.004 80)",
  railInk: "oklch(0.21 0.006 60)",
  railMuted: "oklch(0.40 0.008 75)",
  railOn: "oklch(0.94 0.03 45)",
  danger: "oklch(0.48 0.18 25)",
  ok: "oklch(0.42 0.09 150)",
  toast: "oklch(0.25 0.01 60)",
  onToast: "oklch(0.97 0.004 80)",
};

export type PaletteKey = keyof typeof DEFAULT_COLORS | "focus";
/** Every token a platform may set. `focus` is the focus ring on the work panes; it falls back to the accent. */
export type Palette = Record<keyof typeof DEFAULT_COLORS, string> & { focus?: string };

export const PALETTE_KEYS = [...(Object.keys(DEFAULT_COLORS) as (keyof typeof DEFAULT_COLORS)[]), "focus"] as PaletteKey[];

/** The stylesheet variable for a token: `--ok-` plus the key in kebab case (`railInk` is `--ok-rail-ink`). */
export const cssVar = (key: string) => `--ok-${key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;

/** The palette with every token set: the focus ring falls back to the accent. */
export const resolvePalette = (p: Palette): Required<Palette> => ({ ...p, focus: p.focus ?? p.accent });

type Pair = [PaletteKey, PaletteKey, number, string];

/** Text pairs every palette must pass: [text, background, minimum ratio, what it is]. */
const TEXT_PAIRS: Pair[] = [
  ["ink", "ground", 4.5, "body text on the page"],
  ["ink", "surface", 4.5, "body text on cards and the list"],
  ["ink", "tint", 4.5, "the open row's text"],
  ["muted", "ground", 4.5, "quiet text on the page"],
  ["muted", "surface", 4.5, "quiet text on cards"],
  ["accent", "ground", 4.5, "brand-colored words on the page"],
  ["accent", "surface", 4.5, "brand-colored words on cards"],
  ["onAccent", "accent", 4.5, "words on a brand-colored button"],
  ["railInk", "rail", 4.5, "menu words"],
  ["railMuted", "rail", 4.5, "menu group names and counts"],
  ["railInk", "railOn", 4.5, "the current menu item"],
  ["onToast", "toast", 4.5, "the undo strip"],
  ["danger", "surface", 4.5, "a warning"],
  ["ok", "ground", 4.5, "the saved line"],
  ["ok", "surface", 4.5, "a saved mark on a card"],
];

/** Non-text pairs (focus rings) need 3:1 against what they sit on. */
const RING_PAIRS: Pair[] = [
  ["focus", "ground", 3, "the focus ring on the page"],
  ["focus", "surface", 3, "the focus ring on cards"],
  ["railInk", "rail", 3, "the focus ring in the menu"],
];

export const ratio = (a: string, b: string): number => wcagContrast(a, b);

/** Every pair in this palette that does not read, in plain words. */
export function paletteProblems(p: Palette, name: string): string[] {
  const out: string[] = [];
  for (const k of Object.keys(p) as PaletteKey[]) {
    const v = p[k];
    if (typeof v !== "string" || parse(v) === undefined) out.push(`${name}.${k} (${String(v)}) is not a color the kit can read`);
  }
  if (out.length) return out;
  const full = resolvePalette(p);
  for (const [t, bg, min, what] of [...TEXT_PAIRS, ...RING_PAIRS]) {
    const r = ratio(full[t], full[bg]);
    if (r < min) out.push(`${name}: ${t} on ${bg} is ${r.toFixed(2)}:1, needs ${min}:1 (${what})`);
  }
  return out;
}

/** The palettes a look shows: the page's own, then (theme both) the dark one for dark devices. */
export function palettesShown(look: Look): { name: string; palette: Palette }[] {
  const light = { name: "look.colors", palette: look.colors };
  const dark = look.dark ? [{ name: "look.dark", palette: look.dark }] : [];
  return look.theme === "dark" ? dark : look.theme === "both" ? [light, ...dark] : [light];
}
