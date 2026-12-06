import { easings, exitMs, toCss } from "@iserlabs/web-kit/motion/tokens";
import { DENSITY, ICON_STROKE, MOTION, RADIUS, TAP_MIN, TYPE_RATIO } from "../settings/allowances";
import type { Look, OsKitSettings, Palette } from "../settings/types";

/**
 * The look as CSS: every choice becomes a variable or a data attribute on the app root, and the
 * stylesheet (os-kit.css) reads only those. Pure, so the matrix test can resolve every preset and
 * combination without a browser.
 */

const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const px = (n: number) => `${Math.round(n * 100) / 100}px`;

export function paletteVars(p: Palette): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(p)) if (typeof v === "string") out[`--ok-${kebab(k)}`] = v;
  out["--ok-focus"] = p.focus ?? p.accent;
  return out;
}

/** Font sizes on the type scale, never under the 13px text floor. */
export function typeSizes(look: Look) {
  const r = TYPE_RATIO[look.typeScale];
  const base = DENSITY[look.density].base;
  const step = (n: number) => base * r ** n;
  return {
    small: Math.max(13, step(-1)),
    base,
    lead: step(1),
    h3: step(2),
    h2: step(3),
    title: step(4),
  };
}

export function lookVars(look: Look): Record<string, string> {
  const d = DENSITY[look.density];
  const [rIn, rOut] = RADIUS[look.radius];
  const m = MOTION[look.motion];
  const t = typeSizes(look);
  const face = (f: Look["fonts"]["display"]) => `"${f.family}", ${f.fallback}`;
  return {
    "--ok-display": face(look.fonts.display),
    "--ok-text": face(look.fonts.text),
    "--ok-display-weight": String(look.fonts.display.weight),
    "--ok-text-weight": String(look.fonts.text.weight),
    "--ok-fs-small": px(t.small),
    "--ok-fs": px(t.base),
    "--ok-fs-lead": px(t.lead),
    "--ok-fs-h3": px(t.h3),
    "--ok-fs-h2": px(t.h2),
    "--ok-fs-title": px(t.title),
    "--ok-row-y": px(d.rowY),
    "--ok-row-x": px(d.rowX),
    "--ok-gap": px(d.gap),
    "--ok-pad": px(d.pad),
    "--ok-tap": px(TAP_MIN),
    "--ok-r-in": px(rIn),
    "--ok-r-out": px(rOut),
    "--ok-dur": `${m.ms}ms`,
    "--ok-dur-exit": `${exitMs(m.ms)}ms`,
    "--ok-rise": px(m.rise),
    "--ok-scale": String(m.scale),
    "--ok-ease-out": toCss(easings.out),
    "--ok-ease-in": toCss(easings.in),
    "--ok-icon-stroke": String(ICON_STROKE[look.icons]),
    "--ok-record": `${look.recordPanel}%`,
  };
}

export function lookAttrs(look: Look): Record<string, string> {
  return {
    "data-ok-density": look.density,
    "data-ok-radius": look.radius,
    "data-ok-surfaces": look.surfaces,
    "data-ok-accent": look.accent,
    "data-ok-motion": look.motion,
    "data-ok-theme": look.theme,
    "data-ok-rail": look.rail,
  };
}

const block = (sel: string, vars: Record<string, string>) =>
  `${sel}{${Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(";")}}`;

/** The platform's scope id: one stylesheet block per platform, so two looks can share a page (the demo does). */
export const scopeId = (s: OsKitSettings) => s.platform.short.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** The <style> text for one platform: its faces (self-hosted), its variables, and its dark palette where it has one. */
export function lookCss(s: OsKitSettings): string {
  const look = s.look;
  const sel = `.ok-app[data-ok="${scopeId(s)}"]`;
  const faces = [look.fonts.display, look.fonts.text]
    .flatMap((f) => f.files.map((file) => ({ family: f.family, ...file })))
    .filter((f, i, all) => all.findIndex((g) => g.family === f.family && g.src === f.src) === i)
    .map(
      (f) =>
        `@font-face{font-family:"${f.family}";src:url("${f.src}") format("woff2");font-weight:${f.weight};font-style:${f.style ?? "normal"};font-display:swap}`,
    )
    .join("\n");
  const base = lookVars(look);
  const light = look.theme === "dark" && look.dark ? paletteVars(look.dark) : paletteVars(look.colors);
  const scheme = look.theme === "dark" ? "dark" : "light";
  let css = `${faces}\n${block(sel, { ...base, ...light, "color-scheme": scheme })}`;
  if (look.theme === "both" && look.dark)
    css += `\n@media (prefers-color-scheme: dark){${block(sel, { ...paletteVars(look.dark), "color-scheme": "dark" })}}`;
  return css;
}
