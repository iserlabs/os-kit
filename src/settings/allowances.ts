import type { Look, Needs, Palette, Words } from "./types";

/**
 * THE ALLOWANCE LIST. Everything a platform may change, each with its limit and its default.
 * A key that is not here, or a value past its limit, fails `os-kit check`. The defaults are the
 * direction Jake picked on 6 December 2026: "Rail and record" (board d2).
 */

export const STEPS = {
  typeScale: ["tight", "regular", "generous"],
  density: ["compact", "regular", "roomy"],
  radius: ["square", "crisp", "soft", "round"],
  surfaces: ["flat", "hairline", "shadow"],
  accent: ["quiet", "balanced", "bold"],
  icons: ["fine", "regular", "bold"],
  motion: ["still", "calm", "lively"],
  theme: ["light", "dark", "both"],
  rail: ["labels", "icons-labels", "collapsible"],
  listView: ["cards", "table"],
} as const;

/** What each named step means in numbers. The CSS reads these through variables. */
export const TYPE_RATIO = { tight: 1.125, regular: 1.2, generous: 1.25 } as const;
export const DENSITY = {
  compact: { base: 15, rowY: 6, rowX: 10, gap: 10, pad: 16 },
  regular: { base: 16, rowY: 8, rowX: 10, gap: 12, pad: 24 },
  roomy: { base: 17, rowY: 12, rowX: 14, gap: 16, pad: 32 },
} as const;
export const RADIUS = { square: [0, 0], crisp: [4, 6], soft: [8, 14], round: [12, 20] } as const;
/** web-kit's motion band (motion/tokens), copied so settings run under Node without web-kit; a test compares them. */
export const UI_MIN_MS = 150;
export const UI_DEFAULT_MS = 200;
export const UI_MAX_MS = 250;
/** Motion levels, all inside web-kit's 150 to 250 ms band. `rise` is how far a record travels as it enters. */
export const MOTION = {
  still: { ms: UI_MIN_MS, rise: 0, scale: 1 },
  calm: { ms: UI_DEFAULT_MS, rise: 8, scale: 1 },
  lively: { ms: UI_MAX_MS, rise: 12, scale: 0.985 },
} as const;
export const ICON_STROKE = { fine: 1.25, regular: 1.75, bold: 2.25 } as const;

/** The smallest tap target on any density, phone or desk. Not an allowance: it never moves. */
export const TAP_MIN = 44;

export const PALETTE_KEYS: (keyof Palette)[] = [
  "ground",
  "surface",
  "ink",
  "muted",
  "line",
  "accent",
  "onAccent",
  "tint",
  "rail",
  "railInk",
  "railMuted",
  "railOn",
  "danger",
  "ok",
  "toast",
  "onToast",
  "focus",
];

export const WORD_KEYS: (keyof Words)[] = [
  "record",
  "records",
  "queue",
  "approve",
  "sendBack",
  "decline",
  "feedback",
  "search",
  "signOut",
  "house",
  "knowledge",
  "undo",
];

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
  motionMs: { min: UI_MIN_MS, max: UI_MAX_MS },
} as const;

/** The 90 North Desk tokens as shown on the picked board (from src/office/desk-new/ui/desk-new.css). */
export const DEFAULT_COLORS: Palette = {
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

export const DEFAULT_WORDS: Words = {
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

export const DEFAULT_NEEDS: Needs = {
  outward: ["send", "pay"],
  parts: {
    houseSwitcher: true,
    search: true,
    stepper: true,
    undoStrip: true,
    autosave: true,
    approvalQueue: true,
    feedback: true,
    knowledge: true,
  },
  railLinks: [],
  screens: [],
  recordTypes: {},
  roles: [],
  words: DEFAULT_WORDS,
};

/** One row per allowance, in plain words, for the README and the drift report. */
export const ALLOWANCE_TABLE: { key: string; what: string; limit: string; default: string }[] = [
  {
    key: "look.fonts",
    what: "Type pairing: a face for titles and a face for text",
    limit: "self-hosted .woff2 under the platform's own folder; never Inter, bare system-ui, Geist, Roboto, Arial",
    default: "EB Garamond titles, Archivo text",
  },
  {
    key: "look.typeScale",
    what: "How big each heading step is over the last",
    limit: "tight (1.125), regular (1.2), generous (1.25)",
    default: "regular",
  },
  {
    key: "look.density",
    what: "How tightly rows and panes are packed",
    limit: "compact, regular, roomy; tap targets stay 44px on all three",
    default: "regular",
  },
  { key: "look.radius", what: "Corner rounding", limit: "square (0), crisp (4/6px), soft (8/14px), round (12/20px)", default: "soft" },
  { key: "look.surfaces", what: "How cards sit on the page", limit: "flat, hairline, shadow", default: "flat" },
  { key: "look.accent", what: "How much the brand color is used", limit: "quiet, balanced, bold", default: "balanced" },
  { key: "look.icons", what: "Icon line weight (rail icons, arrows)", limit: "fine, regular, bold", default: "regular" },
  {
    key: "look.motion",
    what: "How things move",
    limit: `still (${MOTION.still.ms} ms fade), calm (${MOTION.calm.ms} ms, 8px rise), lively (${MOTION.lively.ms} ms, 12px rise); all off under reduced motion`,
    default: "calm",
  },
  {
    key: "look.theme",
    what: "Light, dark, or both following the device",
    limit: "light, dark, both; dark or both needs a dark palette that passes contrast",
    default: "light",
  },
  { key: "look.rail", what: "How the left menu shows", limit: "labels, icons-labels, collapsible", default: "labels" },
  {
    key: "look.recordPanel",
    what: "Share of the work area the open record takes on a wide screen",
    limit: `${ALLOWANCES.recordPanel.min} to ${ALLOWANCES.recordPanel.max} percent`,
    default: `${ALLOWANCES.recordPanel.default} percent`,
  },
  {
    key: "look.colors / look.dark",
    what: "Brand colors (16 named tokens)",
    limit: "text 4.5:1 on its background, focus ring 3:1, checked per palette",
    default: "90 North Desk tokens",
  },
  { key: "needs.outward", what: "Whether the platform sends or pays at all", limit: "send, pay, or none", default: "send and pay" },
  {
    key: "needs.parts",
    what: "Optional parts switched off by name",
    limit:
      "houseSwitcher, search, stepper, undoStrip, autosave, approvalQueue; Feedback and Knowledge never; approvalQueue never while the platform sends or pays",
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
    limit: `at most ${ALLOWANCES.recordTypes.cap} types, ${ALLOWANCES.fields.cap} fields and ${ALLOWANCES.filters.cap} filters each; 9 field kinds`,
    default: "none",
  },
  { key: "needs.recordTypes.*.view", what: "List shown as cards or a table", limit: "cards, table", default: "cards" },
  {
    key: "needs.roles",
    what: "Role names and what each may do",
    limit: `at most ${ALLOWANCES.roles.cap}; money and logins only where marked`,
    default: "none (the platform's one role file decides)",
  },
  {
    key: "needs.words",
    what: "The client's own words for the kit's words",
    limit: `12 named words, ${ALLOWANCES.wordLength.max} characters each`,
    default: "record, Waiting for you, Feedback, Search or jump, Sign out, How it works...",
  },
];
