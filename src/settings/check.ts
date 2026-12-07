import {
  ALLOWANCES,
  BANNED_FACE_NAMES,
  BANNED_FACES,
  CHOICES,
  DEFAULT_PARTS,
  FIELD_KINDS,
  ICON_NAMES,
  KNOWLEDGE_ID,
  LOCKED_PARTS,
  LOOK_VALUES,
  OUTWARD,
  QUEUE_ID,
  STEPS,
  VIEWS,
  WORD_KEYS,
} from "./allowances";
import { PALETTE_KEYS, paletteProblems } from "./palette";
import { PRESET_NAMES } from "./presets";
import { defineOsKit } from "./resolve";
import type { Look, Needs, OsKitInput, Palette } from "./types";

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

// ------------------------------------------------------------------ the allowance tree: which keys oskit.json may hold
type Shape = "leaf" | { obj: Record<string, Shape> } | { arr: Shape } | { map: Shape };
const leafs = (keys: readonly string[]): { obj: Record<string, Shape> } => ({
  obj: Object.fromEntries(keys.map((k) => [k, "leaf" as Shape])),
});
const FACE: Shape = { obj: { family: "leaf", weight: "leaf", fallback: "leaf", files: { arr: leafs(["src", "weight", "style"]) } } };
const SHAPE: Shape = {
  obj: {
    $schema: "leaf",
    kit: "leaf",
    preset: "leaf",
    platform: leafs(["name", "short", "version", "timeZone"]),
    look: {
      obj: {
        fonts: { obj: { display: FACE, text: FACE } },
        ...leafs(LOOK_VALUES).obj,
        colors: leafs(PALETTE_KEYS),
        dark: leafs(PALETTE_KEYS),
      },
    },
    needs: {
      obj: {
        outward: "leaf",
        parts: leafs(Object.keys(DEFAULT_PARTS)),
        railLinks: { arr: leafs(["label", "href", "group", "icon"]) },
        screens: { arr: leafs(["id", "label", "path", "group", "recordType", "knowledge", "touches", "icon"]) },
        recordTypes: {
          map: {
            obj: {
              ...leafs(["one", "many", "title", "subtitle", "kind", "view", "views", "groupBy"]).obj,
              fields: { arr: leafs(["key", "label", "kind", "options", "inList", "wide", "readOnly"]) },
              filters: { arr: leafs(["key", "label"]) },
            },
          },
        },
        roles: { arr: leafs(["id", "name", "approves", "money", "logins", "writes"]) },
        words: leafs(WORD_KEYS),
      },
    },
  },
};

function walk(v: unknown, shape: Shape, path: string, errs: string[]) {
  if (shape === "leaf") return;
  if ("obj" in shape) {
    if (!isObj(v)) return void errs.push(`${path || "oskit.json"} must be an object`);
    for (const [k, child] of Object.entries(v)) {
      const s = shape.obj[k];
      const p = path ? `${path}.${k}` : k;
      if (!s) errs.push(`${p} is not on the allowance list`);
      else walk(child, s, p, errs);
    }
  } else if ("arr" in shape) {
    if (!Array.isArray(v)) return void errs.push(`${path} must be a list`);
    for (const [i, x] of v.entries()) walk(x, shape.arr, `${path}[${i}]`, errs);
  } else {
    if (!isObj(v)) return void errs.push(`${path} must be an object`);
    for (const [k, child] of Object.entries(v)) walk(child, shape.map, `${path}.${k}`, errs);
  }
}

// ------------------------------------------------------------------ the limits
const oneOf = (v: unknown, steps: readonly string[], key: string, errs: string[]) => {
  if (v !== undefined && !steps.includes(v as string)) errs.push(`${key} "${String(v)}" is not a step; choose one of ${steps.join(", ")}`);
};
const SLUG = /^[a-z][a-z0-9-]{0,31}$/;
/** Characters that would break out of the quoted family name or the url() in the generated @font-face. */
const UNSAFE_IN_CSS = /["'()\\;{}]/;

/** The palettes a look shows: the page's own, then (theme both) the dark one for dark devices. */
export function palettesShown(look: Look): { name: string; palette: Palette }[] {
  const light = { name: "look.colors", palette: look.colors };
  const dark = look.dark ? [{ name: "look.dark", palette: look.dark }] : [];
  return look.theme === "dark" ? dark : look.theme === "both" ? [light, ...dark] : [light];
}

/** Problems with the resolved look, in plain words. Used by the check and by the matrix test. */
export function lookProblems(look: Look): string[] {
  const errs: string[] = [];
  for (const [role, f] of Object.entries(look.fonts)) {
    if (!f || typeof f.family !== "string" || !f.family.trim()) {
      errs.push(`look.fonts.${role} needs a family`);
      continue;
    }
    if (BANNED_FACES.some((re) => re.test(f.family.trim())))
      errs.push(`look.fonts.${role}: "${f.family}" is never a primary face (no ${BANNED_FACE_NAMES})`);
    if (UNSAFE_IN_CSS.test(f.family)) errs.push(`look.fonts.${role}: the family name may not hold quotes, brackets or semicolons`);
    if (!Array.isArray(f.files) || f.files.length === 0) errs.push(`look.fonts.${role} must list its self-hosted files`);
    for (const file of f.files ?? []) {
      const src = String(file?.src ?? "");
      if (/^(https?:)?\/\//.test(src) || /googleapis|gstatic|typekit|fonts\.com|bunny\.net/.test(src))
        errs.push(`look.fonts.${role}: ${src} is not self-hosted (fonts live in the platform's own folder)`);
      else if (!/^\/[^/].*\.woff2$/.test(src) || UNSAFE_IN_CSS.test(src))
        errs.push(`look.fonts.${role}: ${src} must be a /path/to/file.woff2 on the platform's own site, with no quotes or brackets`);
    }
    if (typeof f.weight !== "number" || f.weight < 300 || f.weight > 800) errs.push(`look.fonts.${role}.weight must be 300 to 800`);
  }
  const r = ALLOWANCES.recordPanel;
  if (typeof look.recordPanel !== "number" || look.recordPanel < r.min || look.recordPanel > r.max)
    errs.push(`look.recordPanel ${String(look.recordPanel)} must be between ${r.min} and ${r.max} percent`);
  if (look.theme !== "light" && !look.dark) errs.push(`look.theme "${look.theme}" needs a dark palette (look.dark)`);
  for (const { name, palette } of palettesShown(look)) errs.push(...paletteProblems(palette, name));
  return errs;
}

export function needsProblems(needs: Needs): string[] {
  const errs: string[] = [];
  const A = ALLOWANCES;
  for (const o of needs.outward) oneOf(o, OUTWARD, "needs.outward", errs);
  for (const k of LOCKED_PARTS)
    if (needs.parts[k] === false)
      errs.push(`needs.parts.${k}: the ${k[0]?.toUpperCase()}${k.slice(1)} part is on every screen; it cannot be switched off`);
  if (needs.parts.approvalQueue === false && needs.outward.length > 0)
    errs.push(`needs.parts.approvalQueue: this platform can ${needs.outward.join(" and ")}, so the approval queue cannot be switched off`);
  if (needs.railLinks.length > A.railLinks.cap)
    errs.push(`needs.railLinks: at most ${A.railLinks.cap} extra rail links (has ${needs.railLinks.length})`);
  needs.railLinks.forEach((l, i) => {
    if (!l.label?.trim() || l.label.length > A.wordLength.max)
      errs.push(`needs.railLinks[${i}].label must be 1 to ${A.wordLength.max} characters`);
    if (!/^(\/|https:\/\/)/.test(l.href ?? "")) errs.push(`needs.railLinks[${i}].href must start with / or https://`);
    if (l.icon !== undefined) oneOf(l.icon, ICON_NAMES, `needs.railLinks[${i}].icon`, errs);
  });
  if (needs.screens.length > A.screens.cap) errs.push(`needs.screens: at most ${A.screens.cap} own screens (has ${needs.screens.length})`);
  const ids = new Set<string>();
  needs.screens.forEach((s, i) => {
    const at = `needs.screens[${i}] (${s.id ?? "?"})`;
    if (!SLUG.test(s.id ?? "")) errs.push(`${at}.id must be a short lowercase slug`);
    if (ids.has(s.id)) errs.push(`${at}.id is used twice`);
    if (s.id === QUEUE_ID || s.id === KNOWLEDGE_ID) errs.push(`${at}.id is the kit's own screen; choose another id`);
    ids.add(s.id);
    if (!s.label?.trim() || s.label.length > A.wordLength.max) errs.push(`${at}.label must be 1 to ${A.wordLength.max} characters`);
    if (!/^\//.test(s.path ?? "")) errs.push(`${at}.path must start with /`);
    const k = s.knowledge;
    if (!Array.isArray(k) || k.length < A.knowledgeLines.min)
      errs.push(`${at} has no knowledge page: give ${A.knowledgeLines.min} to ${A.knowledgeLines.max} plain-words lines`);
    else if (k.length > A.knowledgeLines.max || k.some((x) => typeof x !== "string" || !x.trim() || x.length > A.knowledgeLines.lineMax))
      errs.push(
        `${at}.knowledge: ${A.knowledgeLines.min} to ${A.knowledgeLines.max} lines, each under ${A.knowledgeLines.lineMax} characters`,
      );
    if (s.recordType && !needs.recordTypes[s.recordType])
      errs.push(`${at}.recordType "${s.recordType}" is not declared in needs.recordTypes`);
    for (const t of s.touches ?? []) if (t !== "money" && t !== "logins") errs.push(`${at}.touches can name money or logins only`);
    if (s.touches?.length && needs.roles.length === 0)
      errs.push(`${at}.touches ${s.touches.join(" and ")}, so the platform must declare needs.roles to say who may see it`);
    if (s.icon !== undefined) oneOf(s.icon, ICON_NAMES, `${at}.icon`, errs);
  });
  const types = Object.entries(needs.recordTypes);
  if (types.length > A.recordTypes.cap) errs.push(`needs.recordTypes: at most ${A.recordTypes.cap} record types`);
  for (const [name, t] of types) {
    const at = `needs.recordTypes.${name}`;
    if (!t.one?.trim() || !t.many?.trim()) errs.push(`${at} needs its words for one and many`);
    const fields = t.fields ?? [];
    if (fields.length === 0 || fields.length > A.fields.cap) errs.push(`${at}.fields: 1 to ${A.fields.cap} fields`);
    const keys = new Set(fields.map((f) => f.key));
    fields.forEach((f, i) => {
      oneOf(f.kind, FIELD_KINDS, `${at}.fields[${i}].kind`, errs);
      if (f.kind === "choice" && (!f.options || f.options.length < 2))
        errs.push(`${at}.fields[${i}] is a choice and needs at least 2 options`);
    });
    if (!keys.has(t.title)) errs.push(`${at}.title "${t.title}" must name one of its fields`);
    for (const s of t.subtitle ?? []) if (!keys.has(s)) errs.push(`${at}.subtitle "${s}" must name one of its fields`);
    oneOf(t.view, VIEWS, `${at}.view`, errs);
    for (const v of t.views ?? []) oneOf(v, VIEWS, `${at}.views`, errs);
    if ((t.filters ?? []).length > A.filters.cap) errs.push(`${at}.filters: at most ${A.filters.cap}`);
    for (const f of t.filters ?? []) if (!keys.has(f.key)) errs.push(`${at}.filters "${f.key}" must name one of its fields`);
    if (t.groupBy && fields.find((f) => f.key === t.groupBy)?.kind !== "date") errs.push(`${at}.groupBy must name a date field`);
  }
  if (needs.roles.length > A.roles.cap) errs.push(`needs.roles: at most ${A.roles.cap} roles`);
  if (needs.roles.length > 0 && needs.outward.length > 0 && !needs.roles.some((r) => r.approves))
    errs.push("needs.roles: no role approves, so nothing waiting could ever go out; mark the approver");
  needs.roles.forEach((r, i) => {
    if (!SLUG.test(r.id ?? "")) errs.push(`needs.roles[${i}].id must be a short lowercase slug`);
    for (const b of ["approves", "money", "logins", "writes"] as const)
      if (typeof r[b] !== "boolean") errs.push(`needs.roles[${i}].${b} must be true or false`);
  });
  for (const [k, w] of Object.entries(needs.words))
    if (typeof w !== "string" || !w.trim() || w.length > A.wordLength.max)
      errs.push(`needs.words.${k} must be 1 to ${A.wordLength.max} characters`);
  return errs;
}

/** Every problem with an oskit.json, in plain words. Empty = it passes. */
export function checkSettings(raw: unknown): string[] {
  const errs: string[] = [];
  walk(raw, SHAPE, "", errs);
  if (!isObj(raw)) return errs;
  const p = raw.platform;
  if (!isObj(p) || typeof p.name !== "string" || !p.name.trim() || typeof p.short !== "string" || !p.short.trim())
    errs.push("platform.name and platform.short are required");
  if (isObj(p) && p.timeZone !== undefined) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: String(p.timeZone) });
    } catch {
      errs.push(`platform.timeZone "${String(p.timeZone)}" is not a time zone (for example America/New_York)`);
    }
  }
  if (raw.preset !== undefined && !(PRESET_NAMES as string[]).includes(raw.preset as string))
    errs.push(`preset "${String(raw.preset)}" is not a preset; choose one of ${PRESET_NAMES.join(", ")}`);
  const look = isObj(raw.look) ? raw.look : {};
  for (const k of CHOICES) oneOf(look[k], STEPS[k], `look.${k}`, errs);
  if (errs.length) return errs;
  const s = defineOsKit(raw as OsKitInput);
  return [...lookProblems(s.look), ...needsProblems(s.needs)];
}
