"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { RECORD_PARAM, recordFromSearch, searchWithRecord } from "../core/record";

/**
 * The open record lives in the URL (`?record=`), so a link to it works, Back closes it, and the
 * list keeps every other filter. Uses the browser's own history, which Next.js and plain pages
 * both follow, so opening a record never reloads the page or loses the list's scroll.
 */
export function useRecordInUrl(initial: string | null): [string | null, (id: string | null, mode?: "push" | "replace") => void] {
  const [id, setId] = useState<string | null>(initial);
  useEffect(() => {
    const sync = () => setId(recordFromSearch(window.location.search));
    const fromUrl = recordFromSearch(window.location.search);
    if (fromUrl) setId(fromUrl);
    else if (initial) {
      const url = `${window.location.pathname}${searchWithRecord(window.location.search, initial)}${window.location.hash}`;
      window.history.replaceState(window.history.state, "", url);
    }
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [initial]);
  const open = useCallback((next: string | null, mode: "push" | "replace" = "push") => {
    const url = `${window.location.pathname}${searchWithRecord(window.location.search, next)}${window.location.hash}`;
    if (mode === "push") window.history.pushState(window.history.state, "", url);
    else window.history.replaceState(window.history.state, "", url);
    setId(next);
  }, []);
  return [id, open];
}

/** A list setting kept in the URL beside the record (the view, a filter), so a shared link shows the same list. */
export function setParam(name: string, value: string | null) {
  if (name === RECORD_PARAM) throw new Error("use useRecordInUrl for the record");
  const p = new URLSearchParams(window.location.search);
  if (value) p.set(name, value);
  else p.delete(name);
  const s = p.toString();
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${s ? `?${s}` : ""}${window.location.hash}`);
}

const noop = () => () => {};
/** The query string, read during render without a hydration mismatch (empty on the server). */
export function useSearch(): string {
  return useSyncExternalStore(
    (cb) => {
      if (typeof window === "undefined") return noop();
      window.addEventListener("popstate", cb);
      return () => window.removeEventListener("popstate", cb);
    },
    () => window.location.search,
    () => "",
  );
}
