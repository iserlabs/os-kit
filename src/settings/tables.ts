import { ALLOWANCE_TABLE, DEFAULT_LOOK, LOOK_VALUES } from "./allowances";
import { PRESETS } from "./presets";
import type { Look } from "./types";

/** The two tables the README prints, written by one function so the README can only say what the code says (a test compares them). */
const table = (head: string[], rows: string[][]) =>
  [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");

export const allowancesMarkdown = () =>
  table(
    ["Allowance", "What it changes", "Limit", "Default"],
    ALLOWANCE_TABLE.map((a) => [a.key, a.what, a.limit, a.default]),
  );

const words = (key: string) => key.replace(/[A-Z]/g, (m) => ` ${m.toLowerCase()}`);
/** What a preset chooses: every look value that differs from the default, then its faces. */
function choices(look: Look): string {
  const changed = LOOK_VALUES.filter((k) => look[k] !== DEFAULT_LOOK[k]).map(
    (k) => `${words(k)} ${look[k]}${k === "recordPanel" ? "%" : ""}`,
  );
  const faces = [...new Set([look.fonts.display.family, look.fonts.text.family])].join(" and ");
  return `${changed.join(", ")}; ${faces}`;
}

export const presetsMarkdown = () =>
  table(
    ["Preset", "For", "Choices"],
    Object.entries(PRESETS).map(([name, p]) => [name, p.for, choices(p.look)]),
  );
