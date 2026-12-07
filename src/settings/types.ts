import type { DEFAULT_PARTS, DEFAULT_WORDS, FIELD_KINDS, ICON_NAMES, LOCKED_PARTS, OUTWARD, STEPS, VIEWS } from "./allowances";
import type { Palette } from "./palette";

/** The shape of one platform's resolved os-kit settings. Every choice here is on the allowance list in allowances.ts, which derives these types. */

export type { Palette, PaletteKey } from "./palette";

type Chosen = { [K in keyof typeof STEPS]: (typeof STEPS)[K][number] };
export type TypeScale = Chosen["typeScale"];
export type Density = Chosen["density"];
export type Radius = Chosen["radius"];
export type Surfaces = Chosen["surfaces"];
export type AccentUse = Chosen["accent"];
export type IconStyle = Chosen["icons"];
export type MotionLevel = Chosen["motion"];
export type Theme = Chosen["theme"];
export type RailStyle = Chosen["rail"];
export type ListView = (typeof VIEWS)[number];
export type IconName = (typeof ICON_NAMES)[number];

export type FontFile = { src: string; weight: string; style?: "normal" | "italic" };
export type Face = { family: string; files: FontFile[]; weight: number; fallback: "serif" | "sans-serif" | "monospace" };

export type Look = Chosen & {
  fonts: { display: Face; text: Face };
  /** Share of the work area (list plus record) the open record takes on a wide screen, in percent. */
  recordPanel: number;
  colors: Palette;
  dark?: Palette;
};

export type Outward = (typeof OUTWARD)[number];
export type Part = keyof typeof DEFAULT_PARTS;
export type LockedPart = (typeof LOCKED_PARTS)[number];
export type OptionalPart = Exclude<Part, LockedPart>;

export type FieldKind = (typeof FIELD_KINDS)[number];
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
  /** A date field: rows are grouped under its month. */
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
  /** May change records at all. */
  writes: boolean;
};

export type Words = Record<keyof typeof DEFAULT_WORDS, string>;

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
  /** Where the house is: every time on a screen prints in it (see DEFAULT_TIME_ZONE). */
  timeZone?: string;
};

export type OsKitSettings = {
  kit: string;
  platform: Platform & { timeZone: string };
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
