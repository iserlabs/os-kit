/**
 * One save model: every save names the version it was made against, and the store refuses a save
 * made against an older one ("someone else saved first") instead of merging it. The client keeps
 * one counter per record, as the Bodhicitta planner does (known-versions.ts): a result raises only
 * its own record's counter, and after a conflict the next fresh read replaces the counters.
 */

export type SaveResult<V> =
  | { ok: true; version: number; value: V; at: string }
  | { ok: false; reason: "stale"; version: number; theirs: V; by: string | null; at: string }
  | { ok: false; reason: "missing" | "refused"; message: string };

export function createKnownVersions(seen: Record<string, number>) {
  const now: Record<string, number> = { ...seen };
  let stale = false;
  return {
    get: (id: string): number => now[id] ?? 0,
    /** Raise from a save's result, so a second save before the refresh lands is not a false conflict. */
    raise(versions: Record<string, number>) {
      for (const [id, v] of Object.entries(versions)) now[id] = Math.max(now[id] ?? 0, v);
    },
    markStale() {
      stale = true;
    },
    /** Each fresh read: normally only raises; after a conflict it replaces. */
    adopt(read: Record<string, number>) {
      for (const [id, v] of Object.entries(read)) now[id] = stale ? v : Math.max(now[id] ?? 0, v);
      stale = false;
    },
  };
}

type Row<V> = { value: V; version: number; by: string | null; at: string };

/**
 * A versioned store in memory: the reference the platform's own store must behave like, used by
 * the demo and the tests. A platform's database does the same with one conditional update:
 * `UPDATE ... SET ..., version = version + 1 WHERE id = $1 AND version = $2`, and zero rows
 * updated means stale.
 */
export function createVersionedStore<V extends Record<string, unknown>>(initial: Record<string, V>, now: () => Date = () => new Date()) {
  const rows = new Map<string, Row<V>>();
  for (const [id, value] of Object.entries(initial))
    rows.set(id, { value: structuredClone(value), version: 1, by: null, at: now().toISOString() });
  return {
    async read(id: string): Promise<Row<V> | null> {
      const r = rows.get(id);
      return r ? structuredClone(r) : null;
    },
    async save(id: string, against: number, patch: Partial<V>, by: string): Promise<SaveResult<V>> {
      const r = rows.get(id);
      if (!r) return { ok: false, reason: "missing", message: "That record is gone." };
      if (r.version !== against)
        return { ok: false, reason: "stale", version: r.version, theirs: structuredClone(r.value), by: r.by, at: r.at };
      const next: Row<V> = { value: { ...r.value, ...patch }, version: r.version + 1, by, at: now().toISOString() };
      rows.set(id, next);
      return { ok: true, version: next.version, value: structuredClone(next.value), at: next.at };
    },
  };
}
