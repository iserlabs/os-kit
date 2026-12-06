/** The shape of one platform's resolved os-kit settings. Every choice here is on the allowance list in allowances.ts. */

export type TypeScale = "tight" | "regular" | "generous";
export type Density = "compact" | "regular" | "roomy";
export type Radius = "square" | "crisp" | "soft" | "round";
export type Surfaces = "flat" | "hairline" | "shadow";
export type AccentUse = "quiet" | "balanced" | "bold";
export type IconStyle = "fine" | "regular" | "bold";
export type MotionLevel = "still" | "calm" | "lively";
export type Theme = "light" | "dark" | "both";
export type RailStyle = "labels" | "icons-labels" | "collapsible";
export type ListView = "cards" | "table";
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
export type IconName = (typeof ICON_NAMES)[number];

export type Palette = {
  ground: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  onAccent: string;
  tint: string;
  rail: string;
  railInk: string;
  railMuted: string;
  railOn: string;
  danger: string;
  ok: string;
  toast: string;
  onToast: string;
  /** Focus ring on the work panes. Falls back to accent. */
  focus?: string;
};

export type FontFile = { src: string; weight: string; style?: "normal" | "italic" };
export type Face = { family: string; files: FontFile[]; weight: number; fallback: "serif" | "sans-serif" | "monospace" };

export type Look = {
  fonts: { display: Face; text: Face };
  typeScale: TypeScale;
  density: Density;
  radius: Radius;
  surfaces: Surfaces;
  accent: AccentUse;
  icons: IconStyle;
  motion: MotionLevel;
  theme: Theme;
  rail: RailStyle;
  /** Share of the work area (list plus record) the open record takes on a wide screen, in percent. */
  recordPanel: number;
  colors: Palette;
  dark?: Palette;
};

export type Outward = "send" | "pay";
export type OptionalPart = "houseSwitcher" | "search" | "stepper" | "undoStrip" | "autosave" | "approvalQueue";
export type LockedPart = "feedback" | "knowledge";
export type Part = OptionalPart | LockedPart;

export type FieldKind = "text" | "longtext" | "date" | "time" | "money" | "choice" | "count" | "person" | "link";
export type Field = {
  key: string;
  label: string;
  kind: FieldKind;
  options?: string[];
  /** Shown on the row in the list (cards or table). */
  inList?: boolean;
  /** Takes the full width of the record's fact grid. */
  wide?: boolean;
  /** Read only on the record. */
  readOnly?: boolean;
};
export type RecordType = {
  one: string;
  many: string;
  title: string;
  subtitle?: string[];
  kind?: string;
  fields: Field[];
  view: ListView;
  views?: ListView[];
  filters?: { key: string; label: string }[];
  groupBy?: string;
};

export type Screen = {
  id: string;
  label: string;
  path: string;
  group?: string;
  recordType?: string;
  /** The plain-words page for this screen: 2 to 8 short lines. Required. */
  knowledge: string[];
  /** Only people whose role may handle money (or logins) see it. Everyone else sees every screen from day one. */
  touches?: ("money" | "logins")[];
  /** One of the kit's named icons, shown when the rail style uses icons. */
  icon?: IconName;
};
export type RailLink = { label: string; href: string; group?: string; icon?: IconName };

export type RoleDef = {
  id: string;
  name: string;
  /** Approves sends and payments in the queue. */
  approves: boolean;
  money: boolean;
  logins: boolean;
  /** Sees every record, or only the ones shared with them. */
  scope: "all" | "shared";
  /** May change records at all. */
  writes: boolean;
};

export type Words = {
  record: string;
  records: string;
  queue: string;
  approve: string;
  sendBack: string;
  decline: string;
  feedback: string;
  search: string;
  signOut: string;
  house: string;
  knowledge: string;
  undo: string;
};

export type Needs = {
  outward: Outward[];
  parts: Record<Part, boolean>;
  railLinks: RailLink[];
  screens: Screen[];
  recordTypes: Record<string, RecordType>;
  roles: RoleDef[];
  words: Words;
};

export type Platform = {
  name: string;
  short: string;
  version?: string;
  /** Where the house is: times the server and the browser both print in (default America/New_York). */
  timeZone?: string;
};

export type OsKitSettings = {
  kit: string;
  platform: Platform;
  preset: string | null;
  look: Look;
  needs: Needs;
  /** Where each non-default choice came from, for the drift report. */
  sources: Record<string, string>;
};

/** What a platform writes in oskit.json: platform is required; everything else falls back to the preset, then the defaults. */
export type OsKitInput = {
  kit?: string;
  platform: Platform;
  preset?: string;
  look?: Partial<Omit<Look, "fonts" | "colors" | "dark">> & {
    fonts?: Partial<Look["fonts"]>;
    colors?: Partial<Palette>;
    dark?: Partial<Palette>;
  };
  needs?: Partial<Omit<Needs, "parts" | "words">> & { parts?: Partial<Record<Part, boolean>>; words?: Partial<Words> };
};
