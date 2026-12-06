import { ALLOWANCES, BANNED_FACES, DEFAULT_LOOK, DEFAULT_NEEDS, MOTION, PALETTE_KEYS, STEPS, WORD_KEYS } from "./allowances";
import { paletteProblems } from "./contrast";
import { PRESET_NAMES, PRESETS, type PresetName } from "./presets";
import { ICON_NAMES, type Look, type Needs, type OsKitInput, type OsKitSettings, type Part } from "./types";

export * from "./allowances";
export * from "./contrast";
export * from "./presets";
export * from "./types";

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

// ------------------------------------------------------------------ the allowance tree
type Shape = "leaf" | { obj: Record<string, Shape> } | { arr: Shape } | { map: Shape };
const leafs = (keys: readonly string[]): { obj: Record<string, Shape> } => ({
  obj: Object.fromEntries(keys.map((k) => [k, "leaf" as Shape])),
});
const FACE: Shape = { obj: { family: "leaf", weight: "leaf", fallback: "leaf", files: { arr: leafs(["src", "weight", "style"]) } } };
const PARTS: Part[] = ["houseSwitcher", "search", "stepper", "undoStrip", "autosave", "approvalQueue", "feedback", "knowledge"];
const SHAPE: Shape = {
  obj: {
    $schema: "leaf",
    kit: "leaf",
    preset: "leaf",
    platform: leafs(["name", "short", "version", "timeZone"]),
    look: {
      obj: {
        fonts: { obj: { display: FACE, text: FACE } },
        ...leafs(["typeScale", "density", "radius", "surfaces", "accent", "icons", "motion", "theme", "rail", "recordPanel"]).obj,
        colors: leafs(PALETTE_KEYS),
        dark: leafs(PALETTE_KEYS),
      },
    },
    needs: {
      obj: {
        outward: "leaf",
        parts: leafs(PARTS),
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
        roles: { arr: leafs(["id", "name", "approves", "money", "logins", "scope", "writes"]) },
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

// ------------------------------------------------------------------ resolve
const LOOK_CHOICES = ["typeScale", "density", "radius", "surfaces", "accent", "icons", "motion", "theme", "rail", "recordPanel"] as const;

/** The platform's settings: defaults (the picked direction), then the preset, then the platform's own choices. */
export function defineOsKit(input: OsKitInput): OsKitSettings {
  const sources: Record<string, string> = {};
  const presetName = input.preset && (PRESET_NAMES as string[]).includes(input.preset) ? (input.preset as PresetName) : null;
  const preset = presetName ? PRESETS[presetName] : null;
  let look: Look = structuredClone(DEFAULT_LOOK);
  if (preset) {
    look = structuredClone(preset.look) as Look;
    for (const k of LOOK_CHOICES) if (look[k] !== DEFAULT_LOOK[k]) sources[`look.${k}`] = `preset ${presetName}`;
    if (JSON.stringify(look.fonts) !== JSON.stringify(DEFAULT_LOOK.fonts)) sources["look.fonts"] = `preset ${presetName}`;
    if (JSON.stringify(look.colors) !== JSON.stringify(DEFAULT_LOOK.colors)) sources["look.colors"] = `preset ${presetName}`;
    if (look.dark) sources["look.dark"] = `preset ${presetName}`;
  }
  const l = input.look ?? {};
  for (const k of LOOK_CHOICES) {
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
    look.dark = { ...(look.dark ?? look.colors), ...l.dark } as Look["colors"];
    sources["look.dark"] = "platform";
  }
  const n = input.needs ?? {};
  const needs: Needs = {
    outward: n.outward ?? DEFAULT_NEEDS.outward,
    parts: { ...DEFAULT_NEEDS.parts, ...(n.parts ?? {}) },
    railLinks: n.railLinks ?? [],
    screens: n.screens ?? [],
    recordTypes: Object.fromEntries(
      Object.entries(n.recordTypes ?? {}).map(([k, t]) => [k, { ...t, view: t.view ?? preset?.listView ?? "cards" }]),
    ),
    roles: n.roles ?? [],
    words: { ...DEFAULT_NEEDS.words, ...(n.words ?? {}) },
  };
  for (const k of Object.keys(n)) sources[`needs.${k}`] = "platform";
  return { kit: input.kit ?? "0.1.0", platform: input.platform, preset: presetName, look, needs, sources };
}

// ------------------------------------------------------------------ check
const oneOf = (v: unknown, steps: readonly string[], key: string, errs: string[]) => {
  if (v !== undefined && !steps.includes(v as string)) errs.push(`${key} "${String(v)}" is not a step; choose one of ${steps.join(", ")}`);
};
const SLUG = /^[a-z][a-z0-9-]{0,31}$/;

/** Problems with the resolved look, in plain words. Used by the check and by the matrix test. */
export function lookProblems(look: Look): string[] {
  const errs: string[] = [];
  for (const [role, f] of Object.entries(look.fonts)) {
    if (!f || typeof f.family !== "string" || !f.family.trim()) {
      errs.push(`look.fonts.${role} needs a family`);
      continue;
    }
    if (BANNED_FACES.some((re) => re.test(f.family.trim())))
      errs.push(`look.fonts.${role}: "${f.family}" is never a primary face (no Inter, bare system-ui, Geist, Roboto, Arial)`);
    if (!Array.isArray(f.files) || f.files.length === 0) errs.push(`look.fonts.${role} must list its self-hosted files`);
    for (const file of f.files ?? []) {
      const src = String(file?.src ?? "");
      if (/^(https?:)?\/\//.test(src) || /googleapis|gstatic|typekit|fonts\.com|bunny\.net/.test(src))
        errs.push(`look.fonts.${role}: ${src} is not self-hosted (fonts live in the platform's own folder)`);
      else if (!/^\/[^/].*\.woff2$/.test(src))
        errs.push(`look.fonts.${role}: ${src} must be a /path/to/file.woff2 on the platform's own site`);
    }
    if (typeof f.weight !== "number" || f.weight < 300 || f.weight > 800) errs.push(`look.fonts.${role}.weight must be 300 to 800`);
  }
  const r = ALLOWANCES.recordPanel;
  if (typeof look.recordPanel !== "number" || look.recordPanel < r.min || look.recordPanel > r.max)
    errs.push(`look.recordPanel ${String(look.recordPanel)} must be between ${r.min} and ${r.max} percent`);
  const m = MOTION[look.motion];
  if (m && (m.ms < ALLOWANCES.motionMs.min || m.ms > ALLOWANCES.motionMs.max))
    errs.push(`look.motion ${look.motion} runs ${m.ms} ms, outside 150 to 250`);
  if (look.theme !== "dark") errs.push(...paletteProblems(look.colors, "look.colors"));
  if (look.theme === "dark" || look.theme === "both") {
    if (!look.dark) errs.push(`look.theme "${look.theme}" needs a dark palette (look.dark)`);
    else errs.push(...paletteProblems(look.dark, "look.dark"));
  }
  return errs;
}

export function needsProblems(needs: Needs): string[] {
  const errs: string[] = [];
  const A = ALLOWANCES;
  for (const o of needs.outward) if (o !== "send" && o !== "pay") errs.push(`needs.outward "${String(o)}" must be send or pay`);
  if (needs.parts.feedback === false) errs.push("needs.parts.feedback: the Feedback button is on every screen and cannot be switched off");
  if (needs.parts.knowledge === false) errs.push("needs.parts.knowledge: every feature has a plain-words page; it cannot be switched off");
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
    if (s.id === "queue" || s.id === "knowledge") errs.push(`${at}.id is the kit's own screen; choose another id`);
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
      oneOf(f.kind, ["text", "longtext", "date", "time", "money", "choice", "count", "person", "link"], `${at}.fields[${i}].kind`, errs);
      if (f.kind === "choice" && (!f.options || f.options.length < 2))
        errs.push(`${at}.fields[${i}] is a choice and needs at least 2 options`);
    });
    if (!keys.has(t.title)) errs.push(`${at}.title "${t.title}" must name one of its fields`);
    for (const s of t.subtitle ?? []) if (!keys.has(s)) errs.push(`${at}.subtitle "${s}" must name one of its fields`);
    oneOf(t.view, STEPS.listView, `${at}.view`, errs);
    for (const v of t.views ?? []) oneOf(v, STEPS.listView, `${at}.views`, errs);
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
    if (r.scope !== "all" && r.scope !== "shared") errs.push(`needs.roles[${i}].scope must be all or shared`);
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
  for (const k of ["typeScale", "density", "radius", "surfaces", "accent", "icons", "motion", "theme", "rail"] as const)
    oneOf(look[k], STEPS[k], `look.${k}`, errs);
  if (errs.length) return errs;
  const s = defineOsKit(raw as OsKitInput);
  return [...lookProblems(s.look), ...needsProblems(s.needs)];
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
