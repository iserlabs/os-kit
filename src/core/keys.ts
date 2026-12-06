/**
 * Keyboard first (app interface standard, law 6): j/k or arrows move, / or Cmd-K searches,
 * e edits, Escape closes. A letter never steals focus while a field has it.
 */
export type KeyAction = "next" | "prev" | "search" | "close" | "edit";

export function keyAction(e: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; inField: boolean }): KeyAction | null {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") return "search";
  if (e.key === "Escape") return "close";
  if (e.inField || e.metaKey || e.ctrlKey || e.altKey) return null;
  switch (e.key) {
    case "j":
    case "ArrowDown":
      return "next";
    case "k":
    case "ArrowUp":
      return "prev";
    case "/":
      return "search";
    case "e":
      return "edit";
    default:
      return null;
  }
}

/** True when the event target is somewhere a person types. */
export function isField(t: EventTarget | null): boolean {
  if (!t || typeof (t as HTMLElement).closest !== "function") return false;
  const el = t as HTMLElement;
  return Boolean(el.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"));
}
