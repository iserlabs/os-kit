/**
 * Keyboard first (app interface standard, law 6): every shortcut and the words that name it live
 * here, so the code and the screen text cannot disagree. A letter never steals focus while a
 * field has it.
 */
export type KeyAction = "next" | "prev" | "search" | "close" | "edit";

const BINDINGS: Record<KeyAction, readonly string[]> = {
  next: ["j", "ArrowDown"],
  prev: ["k", "ArrowUp"],
  search: ["/"],
  close: ["Escape"],
  edit: ["e"],
};
const SAY: Record<string, string> = { ArrowDown: "the down arrow", ArrowUp: "the up arrow" };
/** Command K (Control K elsewhere) also searches, from inside a field. */
const SEARCH_CHORD = "k";

/** A key as a person says it: "j", "the down arrow". */
const say = (key: string) => SAY[key] ?? key;

/** What to tell a person to press for an action: "j or the down arrow", "/ or Command K". */
export const keyWords = (a: KeyAction) => [...BINDINGS[a].map(say), ...(a === "search" ? ["Command K"] : [])].join(" or ");
/** The one key that stands for an action in a hint: "/", "j". */
export const mainKey = (a: KeyAction) => BINDINGS[a][0] as string;

export function keyAction(e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; inField: boolean }): KeyAction | null {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === SEARCH_CHORD) return "search";
  if (BINDINGS.close.includes(e.key)) return "close";
  if (e.inField || e.metaKey || e.ctrlKey || e.altKey) return null;
  for (const a of ["next", "prev", "search", "edit"] as const) if (BINDINGS[a].includes(e.key)) return a;
  return null;
}

/** True when the event target is somewhere a person types. */
export function isField(t: EventTarget | null): boolean {
  if (!t || typeof (t as HTMLElement).closest !== "function") return false;
  return Boolean((t as HTMLElement).closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"));
}
