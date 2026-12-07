/** Where the open record sits in its list, and how to step to the next one. Pure, so every list shares one behavior. */

export function position(ids: readonly string[], id: string | null): { index: number; total: number; label: string } | null {
  if (!id) return null;
  const i = ids.indexOf(id);
  if (i < 0) return null;
  return { index: i + 1, total: ids.length, label: `${i + 1} of ${ids.length}` };
}

/** One step up (-1) or down (+1). Null at either end. With nothing open, down opens the first and up the last. */
export function stepId(ids: readonly string[], id: string | null, dir: -1 | 1): string | null {
  if (ids.length === 0) return null;
  const i = id ? ids.indexOf(id) : -1;
  if (i < 0) return dir === 1 ? (ids[0] ?? null) : (ids[ids.length - 1] ?? null);
  return ids[i + dir] ?? null;
}

/** The URL holds the open record (`?record=`), so a link to it works and Back closes it. A platform's server reads the same name. */
export const RECORD_PARAM = "record";
/** The URL holds the list's view (`?view=cards|table`), so a shared link shows the same list. */
export const VIEW_PARAM = "view";

export function recordFromSearch(search: string): string | null {
  const v = new URLSearchParams(search).get(RECORD_PARAM);
  return v?.trim() ? v : null;
}

/** The same query with the record set (or cleared), every other filter kept in place. */
export function searchWithRecord(search: string, id: string | null): string {
  const p = new URLSearchParams(search);
  p.delete(RECORD_PARAM);
  if (id) p.set(RECORD_PARAM, id);
  const s = p.toString();
  return s ? `?${s}` : "";
}
