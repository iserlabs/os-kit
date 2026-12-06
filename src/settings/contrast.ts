import { parse, wcagContrast } from "culori";
import type { Palette } from "./types";

/** Text pairs every palette must pass: [text, background, minimum ratio, what it is]. */
export const TEXT_PAIRS: [keyof Palette, keyof Palette, number, string][] = [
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
export const RING_PAIRS: [keyof Palette, keyof Palette, number, string][] = [
  ["focus", "ground", 3, "the focus ring on the page"],
  ["focus", "surface", 3, "the focus ring on cards"],
  ["railInk", "rail", 3, "the focus ring in the menu"],
];

export function readable(color: string): boolean {
  return parse(color) !== undefined;
}

export function ratio(a: string, b: string): number {
  return wcagContrast(a, b);
}

/** Every pair in this palette that does not read, in plain words. */
export function paletteProblems(p: Palette, name: string): string[] {
  const out: string[] = [];
  const get = (k: keyof Palette) => (k === "focus" ? (p.focus ?? p.accent) : p[k]);
  for (const k of Object.keys(p) as (keyof Palette)[]) {
    const v = p[k];
    if (typeof v !== "string" || !readable(v)) out.push(`${name}.${k} (${String(v)}) is not a color the kit can read`);
  }
  if (out.length) return out;
  for (const [t, bg, min, what] of [...TEXT_PAIRS, ...RING_PAIRS]) {
    const r = ratio(get(t), get(bg));
    if (r < min) out.push(`${name}: ${t} on ${bg} is ${r.toFixed(2)}:1, needs ${min}:1 (${what})`);
  }
  return out;
}
