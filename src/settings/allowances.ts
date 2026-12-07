import { DEFAULT_COLORS, PALETTE_KEYS } from "./palette";
import type { Look, Needs } from "./types";

/**
 * THE ALLOWANCE LIST. Everything a platform may change, each with its limit and its default.
 * A key that is not here, or a value past its limit, fails `os-kit check`. The defaults are the
 * direction Jake picked on 6 December 2026: "Rail and record" (board d2). The types in types.ts,
 * the check in check.ts, the README tables and the stylesheet's variables all derive from the
 * tables below, so a choice is added in exactly one place.
 */

const names = <T extends object>(t: T) => Object.keys(t) as (keyof T & string)[];
const list = (xs: readonly string[]) => xs.join(", ");

// ------------------------------------------------------------------ the look choices
/** web-kit's motion band (motion/tokens), copied so settings run under Node without web-kit; a test compares them. */
export const UI_MIN_MS = 150;
export const UI_DEFAULT_MS = 200;
export const UI_MAX_MS = 250;

export const TYPE_RATIO = { tight: 1.125, regular: 1.2, generous: 1.25 } as const;
export const DENSITY = {
  compact: { base: 15, rowY: 6, rowX: 10, gap: 10, pad: 16 },
  regular: { base: 16, rowY: 8, rowX: 10, gap: 12, pad: 24 },
  roomy: { base: 17, rowY: 12, rowX: 14, gap: 16, pad: 32 },
} as const;
/** [inner, outer] corner radius in px. */
export const RADIUS = { square: [0, 0], crisp: [4, 6], soft: [8, 14], round: [12, 20] } as const;
/** Motion levels, all inside web-kit's band. `rise` is how far a record travels as it enters. */
export const MOTION = {
  still: { ms: UI_MIN_MS, rise: 0, scale: 1 },
  calm: { ms: UI_DEFAULT_MS, rise: 8, scale: 1 },
  lively: { ms: UI_MAX_MS, rise: 12, scale: 0.985 },
} as const;
export const ICON_STROKE = { fine: 1.25, regular: 1.75, bold: 2.25 } as const;

/** Every look choice and its named steps. The type of each choice is derived from here. */
export const STEPS = {
  typeScale: names(TYPE_RATIO),
  density: names(DENSITY),
  radius: names(RADIUS),
  surfaces: ["flat", "hairline", "shadow"],
  accent: ["quiet", "balanced", "bold"],
  icons: names(ICON_STROKE),
  motion: names(MOTION),
  theme: ["light", "dark", "both"],
  rail: ["labels", "icons-labels", "collapsible"],
} as const;
export const CHOICES = names(STEPS);
/** Every key under `look` that is a single value (the choices plus the record width). */
export const LOOK_VALUES = [...CHOICES, "recordPanel"] as const;

export const VIEWS = ["cards", "table"] as const;
export const OUTWARD = ["send", "pay"] as const;
export const FIELD_KINDS = ["text", "longtext", "date", "time", "money", "choice", "count", "person", "link"] as const;
export const ICON_NAMES = [
  "today",
  "list",
  "calendar",
  "people",
  "document",
  "mail",
  "queue",
  "book",
  "money",
  "home",
  "box",
  "chart",
] as const;

/** Every part, on. The optional ones can be switched off by name; the locked ones never. */
export const DEFAULT_PARTS = {
  houseSwitcher: true,
  search: true,
  stepper: true,
  undoStrip: true,
  autosave: true,
  approvalQueue: true,
  feedback: true,
  knowledge: true,
};
export const LOCKED_PARTS = ["feedback", "knowledge"] as const;
const OPTIONAL_PARTS = names(DEFAULT_PARTS).filter((k) => !(LOCKED_PARTS as readonly string[]).includes(k));

// ------------------------------------------------------------------ fixed rules (not allowances: they never move)
/** A rail link goes to a path on the platform (`/x`, never `//host`) or to a secure address (`https://...`). Nothing else may be a menu link. */
export const isRailHref = (href: unknown): href is string => typeof href === "string" && /^(\/(?!\/)|https:\/\/\S)/.test(href);

/** The smallest tap target on any density, phone or desk. */
export const TAP_MIN = 44;
/** The smallest text on any type scale, in px. */
export const TEXT_FLOOR = 13;
/** Where the layout changes: phone is a top bar and the record over the list; tablet is the menu in a sheet. The stylesheet repeats them in its @media rules; a test keeps them equal. */
export const BREAKPOINTS = { phone: 759, tablet: 1099 } as const;
export const UNDO_MS = 6000;
export const SAVE_DELAY_MS = 800;

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** A span in words for screen text: 6000 -> "six seconds", 800 -> "0.8 seconds". */
export function spoken(ms: number): string {
  const s = ms / 1000;
  return `${Number.isInteger(s) ? (ONES[s] ?? s) : s} ${s === 1 ? "second" : "seconds"}`;
}

/** The screens the kit owns; a platform mounts routes at `<base>/queue` and `<base>/knowledge` and cannot use these ids. */
export const QUEUE_ID = "queue";
export const KNOWLEDGE_ID = "knowledge";
export const DEFAULT_TIME_ZONE = "America/New_York";

export const BANNED_FACES = [
  /^inter$/i,
  /^inter var/i,
  /^system-ui$/i,
  /^-apple-system$/i,
  /^geist/i,
  /^blinkmacsystemfont$/i,
  /^roboto$/i,
  /^arial$/i,
  /^helvetica/i,
];
export const BANNED_FACE_NAMES = "Inter, bare system-ui, Geist, Roboto, Arial";

/** Caps and ranges. */
export const ALLOWANCES = {
  recordPanel: { min: 55, max: 78, default: 70 },
  railLinks: { cap: 4 },
  screens: { cap: 12 },
  recordTypes: { cap: 6 },
  fields: { cap: 16 },
  filters: { cap: 4 },
  roles: { cap: 8 },
  wordLength: { max: 32 },
  knowledgeLines: { min: 2, max: 8, lineMax: 160 },
} as const;

// ------------------------------------------------------------------ defaults
export const DEFAULT_WORDS = {
  record: "record",
  records: "records",
  queue: "Waiting for you",
  approve: "Yes, send it",
  sendBack: "Not like this",
  decline: "No",
  feedback: "Feedback",
  search: "Search or jump",
  signOut: "Sign out",
  house: "House",
  knowledge: "How it works",
  undo: "Undo",
};
export const WORD_KEYS = names(DEFAULT_WORDS);

export const DEFAULT_LOOK: Look = {
  fonts: {
    display: { family: "EB Garamond", files: [{ src: "/fonts/EBGaramond-500.woff2", weight: "400 600" }], weight: 500, fallback: "serif" },
    text: { family: "Archivo", files: [{ src: "/fonts/Archivo-var.woff2", weight: "400 700" }], weight: 400, fallback: "sans-serif" },
  },
  typeScale: "regular",
  density: "regular",
  radius: "soft",
  surfaces: "flat",
  accent: "balanced",
  icons: "regular",
  motion: "calm",
  theme: "light",
  rail: "labels",
  recordPanel: ALLOWANCES.recordPanel.default,
  colors: DEFAULT_COLORS,
};

export const DEFAULT_NEEDS: Needs = {
  outward: [...OUTWARD],
  parts: { ...DEFAULT_PARTS },
  railLinks: [],
  screens: [],
  recordTypes: {},
  roles: [],
  words: DEFAULT_WORDS,
};

// ------------------------------------------------------------------ the allowance table (README and `os-kit allowances`)
const px = ([a, b]: readonly [number, number]) => (a === 0 && b === 0 ? "0" : `${a}/${b}px`);
const motionWords = (m: { ms: number; rise: number }) => (m.rise ? `${m.ms} ms, ${m.rise}px rise` : `${m.ms} ms fade`);
const withDetail = <T extends object>(t: T, detail: (v: T[keyof T]) => string) =>
  names(t)
    .map((k) => `${k} (${detail(t[k])})`)
    .join(", ");
const cap = (s: string) => s[0]?.toUpperCase() + s.slice(1);

/** One row per allowance, in plain words. Every number in it is read from the tables above. */
export const ALLOWANCE_TABLE: { key: string; what: string; limit: string; default: string }[] = [
  {
    key: "look.fonts",
    what: "Type pairing: a face for titles and a face for text",
    limit: `self-hosted .woff2 under the platform's own folder; never ${BANNED_FACE_NAMES}`,
    default: "EB Garamond titles, Archivo text",
  },
  {
    key: "look.typeScale",
    what: "How big each heading step is over the last",
    limit: withDetail(TYPE_RATIO, String),
    default: DEFAULT_LOOK.typeScale,
  },
  {
    key: "look.density",
    what: "How tightly rows and panes are packed",
    limit: `${list(STEPS.density)}; tap targets stay ${TAP_MIN}px on every density`,
    default: DEFAULT_LOOK.density,
  },
  { key: "look.radius", what: "Corner rounding", limit: withDetail(RADIUS, px), default: DEFAULT_LOOK.radius },
  { key: "look.surfaces", what: "How cards sit on the page", limit: list(STEPS.surfaces), default: DEFAULT_LOOK.surfaces },
  { key: "look.accent", what: "How much the brand color is used", limit: list(STEPS.accent), default: DEFAULT_LOOK.accent },
  { key: "look.icons", what: "Icon line weight (rail icons, arrows)", limit: list(STEPS.icons), default: DEFAULT_LOOK.icons },
  {
    key: "look.motion",
    what: "How things move",
    limit: `${withDetail(MOTION, motionWords)}; all off under reduced motion`,
    default: DEFAULT_LOOK.motion,
  },
  {
    key: "look.theme",
    what: "Light, dark, or both following the device",
    limit: `${list(STEPS.theme)}; dark or both needs a dark palette that passes contrast`,
    default: DEFAULT_LOOK.theme,
  },
  { key: "look.rail", what: "How the left menu shows", limit: list(STEPS.rail), default: DEFAULT_LOOK.rail },
  {
    key: "look.recordPanel",
    what: "Share of the work area the open record takes on a wide screen",
    limit: `${ALLOWANCES.recordPanel.min} to ${ALLOWANCES.recordPanel.max} percent`,
    default: `${ALLOWANCES.recordPanel.default} percent`,
  },
  {
    key: "look.colors / look.dark",
    what: `Brand colors (${PALETTE_KEYS.length} named tokens)`,
    limit: "text 4.5:1 on its background, focus ring 3:1, checked per palette",
    default: "90 North Desk tokens",
  },
  {
    key: "needs.outward",
    what: "Whether the platform sends or pays at all",
    limit: `${list(OUTWARD)}, or none`,
    default: `${OUTWARD.join(" and ")}`,
  },
  {
    key: "needs.parts",
    what: "Optional parts switched off by name",
    limit: `${list(OPTIONAL_PARTS)}; ${LOCKED_PARTS.map(cap).join(" and ")} never; approvalQueue never while the platform sends or pays`,
    default: "all on",
  },
  {
    key: "needs.railLinks",
    what: "Extra rail links beyond the platform's screens",
    limit: `at most ${ALLOWANCES.railLinks.cap}`,
    default: "none",
  },
  {
    key: "needs.screens",
    what: "The platform's own screens, inside the shell",
    limit: `at most ${ALLOWANCES.screens.cap}; each needs a ${ALLOWANCES.knowledgeLines.min} to ${ALLOWANCES.knowledgeLines.max} line plain-words page`,
    default: "none",
  },
  {
    key: "needs.recordTypes",
    what: "The platform's record types and their fields",
    limit: `at most ${ALLOWANCES.recordTypes.cap} types, ${ALLOWANCES.fields.cap} fields and ${ALLOWANCES.filters.cap} filters each; ${FIELD_KINDS.length} field kinds`,
    default: "none",
  },
  { key: "needs.recordTypes.*.view", what: "List shown as cards or a table", limit: list(VIEWS), default: VIEWS[0] },
  {
    key: "needs.roles",
    what: "Role names and what each may do",
    limit: `at most ${ALLOWANCES.roles.cap}; money and logins only where marked; a screen that touches either needs roles declared`,
    default: "none (the platform's one role file decides)",
  },
  {
    key: "needs.words",
    what: "The client's own words for the kit's words",
    limit: `${WORD_KEYS.length} named words, ${ALLOWANCES.wordLength.max} characters each`,
    default: "record, Waiting for you, Feedback, Search or jump, Sign out, How it works...",
  },
];
