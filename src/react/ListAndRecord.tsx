"use client";

import { pinOpen, search, summarize, TOP } from "@iserlabs/web-kit/desk/list-search";
import { type MouseEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isField, keyAction, mainKey } from "../core/keys";
import { position, recordFromSearch, searchWithRecord, stepId, VIEW_PARAM } from "../core/record";
import { createKnownVersions, type SaveResult } from "../core/versions";
import type { Field, ListView, RecordType } from "../settings/types";
import { AutosaveField, type Row, type SaveFn, type SaveProblem } from "./AutosaveField";
import { useOsKit } from "./context";
import { EDIT_ATTR, MENU_SELECTOR, OVERLAY_SELECTOR } from "./dom";
import { blankWords, formatValue, linkHref, monthOf } from "./format";
import { Icon } from "./icons";
import { KnowledgeNote } from "./Knowledge";
import { isPhone } from "./media";
import { type NextStep, StateCard, type StateCardProps } from "./StateCard";
import { setParam, useRecordInUrl, useSearch } from "./url";

export type { Row };

export type RecordNav = {
  position: { index: number; total: number; label: string } | null;
  step: (dir: -1 | 1) => void;
  close: () => void;
};

/** A list that is not a declared record type: its own name, words, plain-words page and layout (the approval queue is one). */
export type CustomList<R extends Row> = {
  label: string;
  noun: [string, string];
  knowledge: string[];
  row: (row: R) => ReactNode;
  /** A heading to list this row under; rows with "" sit at the top with no heading. Rows of one group should be next to each other. */
  group?: (row: R) => string;
  record: (row: R, nav: RecordNav) => ReactNode;
};

export type ListAndRecordProps<R extends Row> = {
  /** The screen this list is: a platform screen id (finds its heading and plain-words page), or any id for a custom list. */
  screen: string;
  /** A record type declared in oskit.json. */
  recordType?: string;
  rows: R[];
  initialOpen?: string | null;
  /** Takes over the list pane: loading, empty, error, not allowed. */
  listState?: StateCardProps | null;
  /** Takes over the record pane. */
  recordState?: StateCardProps | null;
  /** Shown at the top of the record; fields stay readable but cannot change. */
  readOnly?: { title: string; body?: string; step: NextStep } | null;
  save?: SaveFn<R>;
  versions?: Record<string, number>;
  /** Archive (a delete that can be undone for a moment). Called only after the Undo window. */
  onArchive?: (row: R) => void | Promise<void>;
  custom?: CustomList<R>;
};

export function ListAndRecord<R extends Row>(props: ListAndRecordProps<R>) {
  const { settings, phone, offerUndo, Link } = useOsKit();
  const words = settings.needs.words;
  const { custom } = props;
  const screen = settings.needs.screens.find((s) => s.id === props.screen);
  const type: RecordType | undefined = props.recordType ? settings.needs.recordTypes[props.recordType] : undefined;
  const noun: [string, string] = custom?.noun ?? (type ? [type.one, type.many] : [words.record, words.records]);
  const heading = custom?.label ?? screen?.label ?? noun[1];
  const page = custom ?? screen;
  const noteRef = useRef<HTMLDetailsElement>(null);
  const openNote = () => noteRef.current?.setAttribute("open", "");
  const views: ListView[] = type?.views?.length ? type.views : [type?.view ?? "cards"];
  const [openId, open] = useRecordInUrl(props.initialOpen ?? null);
  const locSearch = useSearch();
  const [picked, setPicked] = useState<ListView | null>(null);
  const urlView = new URLSearchParams(locSearch).get(VIEW_PARAM);
  const view = picked ?? views.find((v) => v === urlView) ?? type?.view ?? "cards";
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [showAll, setShowAll] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  /* What this screen saved, laid over the rows it was given, so a saved change stays when you step away and back. */
  const [kept, setKept] = useState<Record<string, Partial<R>>>({});
  const known = useRef(createKnownVersions(props.versions ?? {})).current;
  /* A fresh read (new rows and versions from the platform) is adopted, and what this screen kept
     from its own saves gives way to it once the read is at least as new. */
  const freshVersions = props.versions;
  useEffect(() => {
    if (!freshVersions) return;
    known.adopt(freshVersions);
    setKept((k) => {
      const gone = Object.keys(k).filter((id) => (freshVersions[id] ?? 0) >= known.get(id));
      if (gone.length === 0) return k;
      const next = { ...k };
      for (const id of gone) delete next[id];
      return next;
    });
  }, [freshVersions, known]);
  const listRef = useRef<HTMLDivElement>(null);
  const recordRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const listFields = type?.fields.filter((f) => f.inList && f.key !== type.title) ?? [];
  const groupBy = type?.groupBy;
  const groupOf = custom?.group ?? (groupBy ? (r: R) => monthOf(String(r[groupBy] ?? "")) : null);
  const text = useCallback(
    (r: R) => (type ? type.fields.map((f) => formatValue(f, r[f.key])).join(" ") : Object.values(r).join(" ")),
    [type],
  );

  const live = useMemo(
    () => props.rows.filter((r) => !hidden.has(r.id)).map((r) => (kept[r.id] ? { ...r, ...kept[r.id] } : r)),
    [props.rows, hidden, kept],
  );
  /* Problems a save met (someone else saved first, or it failed), kept here so they are still
     shown when the person comes back to a record they left while the save was on its way. */
  const [problems, setProblems] = useState<Record<string, SaveProblem>>({});
  const clearProblem = useCallback(
    (k: string) =>
      setProblems((p) => {
        const { [k]: _gone, ...rest } = p;
        return rest;
      }),
    [],
  );
  const chains = useRef(new Map<string, Promise<unknown>>());
  const save = props.save;
  /* Saves of one record go one at a time. Each goes against the version the field sent, or a newer
     one this screen has learned since, so a second save made before the first came back is never a
     false "someone else saved first". */
  const saveAndKeep = useMemo<SaveFn<R> | undefined>(
    () =>
      save
        ? (id, patch, against) => {
            const mark = (p: (k: string, v: string) => SaveProblem) =>
              setProblems((all) => {
                const next = { ...all };
                for (const [k, v] of Object.entries(patch)) next[`${id}:${k}`] = p(k, String(v ?? ""));
                return next;
              });
            const prev = chains.current.get(id) ?? Promise.resolve();
            const next = prev.then(async (): Promise<SaveResult<R>> => {
              let res: SaveResult<R>;
              try {
                res = await save(id, patch, Math.max(against, known.get(id)));
              } catch (e) {
                res = { ok: false, reason: "refused", message: e instanceof Error ? e.message : "the save did not reach the server" };
              }
              if (res.ok) {
                known.raise({ [id]: res.version });
                setKept((k) => ({ ...k, [id]: { ...k[id], ...patch } }));
              } else if (res.reason === "stale") {
                known.markStale();
                known.adopt({ [id]: res.version });
                const theirs = res.theirs;
                setKept((k) => ({ ...k, [id]: { ...k[id], ...theirs } }));
                mark((_, mine) => ({ kind: "stale", mine, by: res.by, at: res.at }));
              } else {
                const message = res.message;
                mark((_, mine) => ({ kind: "failed", mine, message }));
              }
              return res;
            });
            chains.current.set(id, next);
            return next;
          }
        : undefined,
    [save, known],
  );
  const filtered = useMemo(
    () => live.filter((r) => Object.entries(filters).every(([k, v]) => !v || String(r[k] ?? "") === v)),
    [live, filters],
  );
  const matched = useMemo(() => search(filtered, text, q), [filtered, text, q]);
  const capped = showAll ? matched : matched.slice(0, TOP);
  const visible = pinOpen(capped, matched, showAll, (r) => r.id === openId);
  const ids = visible.map((r) => r.id);
  const openRow = openId ? (live.find((r) => r.id === openId) ?? null) : null;
  const pos = position(ids, openId);
  const searching = q.trim().length > 0 || Object.values(filters).some(Boolean);
  const note = summarize(matched.length, live.length, showAll || matched.length <= TOP, noun, searching);

  const step = useCallback(
    (dir: -1 | 1) => {
      const next = stepId(ids, openId, dir);
      if (next) open(next, "replace");
    },
    [ids, openId, open],
  );
  const close = useCallback(() => open(null, "push"), [open]);

  /* Wide screens never sit on an empty pane: open the first record, and when the open one leaves
     the list (decided, archived, filtered out) open the one that took its place. */
  const lastIds = useRef<string[]>([]);
  const wantFirst = !props.recordState && !props.listState;
  const idKey = ids.join("\n");
  useEffect(() => {
    const ids = idKey ? idKey.split("\n") : [];
    const prev = lastIds.current;
    lastIds.current = ids;
    if (!wantFirst || ids.length === 0 || isPhone()) return;
    if (!openId) {
      /* A record named in the address wins over "open the first" (it lands a moment later). */
      if (prev.length === 0 && !recordFromSearch(window.location.search)) open(ids[0] ?? null, "replace");
      return;
    }
    if (ids.includes(openId) || !prev.includes(openId)) return;
    const at = Math.min(prev.indexOf(openId), ids.length - 1);
    open(ids[at] ?? null, "replace");
  }, [idKey, openId, wantFirst, open]);

  /* Keyboard: j/k and arrows step, e edits, Escape closes the record on a phone. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.target as HTMLElement | null)?.closest?.(OVERLAY_SELECTOR)) return;
      const a = keyAction({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, inField: isField(e.target) });
      if (a === "next" || a === "prev") {
        if ((e.target as HTMLElement | null)?.closest?.(MENU_SELECTOR)) return;
        e.preventDefault();
        step(a === "next" ? 1 : -1);
      } else if (a === "edit" && openRow) {
        const f = recordRef.current?.querySelector<HTMLElement>(`[${EDIT_ATTR}]:not([readonly])`);
        if (f) {
          e.preventDefault();
          f.focus();
        }
      } else if (a === "close" && openId) {
        if (isField(e.target)) (e.target as HTMLElement).blur();
        else if (phone) close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, close, openRow, openId, phone]);

  /* The open row stays in view in the list as the record steps; on a phone the record takes focus. */
  useEffect(() => {
    if (!openId) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(openId)}"]`);
    el?.scrollIntoView({ block: "nearest" });
    if (phone) titleRef.current?.focus({ preventScroll: true });
  }, [openId, phone]);

  const onRowClick = (e: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    open(id, "push");
  };

  const archive = (row: R) => {
    const title = String(type ? (row[type.title] ?? "") : row.id);
    const next = stepId(ids, row.id, 1) ?? stepId(ids, row.id, -1);
    setHidden((h) => new Set(h).add(row.id));
    open(next, "replace");
    const putBack = () =>
      setHidden((h) => {
        const n = new Set(h);
        n.delete(row.id);
        return n;
      });
    offerUndo({
      sentence: `Archived ${title}.`,
      undo: () => {
        putBack();
        open(row.id, "replace");
      },
      commit: () => props.onArchive?.(row),
      restore: putBack,
    });
  };

  const rowHref = (id: string) => searchWithRecord(locSearch, id) || "?";
  const filterOptions = (key: string) => [...new Set(live.map((r) => String(r[key] ?? "")).filter(Boolean))].sort();

  const groups: [string, R[]][] = [];
  for (const r of visible) {
    const g = groupOf ? groupOf(r) : "";
    const last = groups[groups.length - 1];
    if (last && last[0] === g) last[1].push(r);
    else groups.push([g, [r]]);
  }

  const cardRow = (r: R) => (
    <Link
      key={r.id}
      href={rowHref(r.id)}
      className="ok-row"
      data-row={r.id}
      aria-current={r.id === openId ? "true" : undefined}
      onClick={(e) => onRowClick(e, r.id)}
    >
      {custom ? (
        custom.row(r)
      ) : (
        <>
          <b className="ok-row-title">{String(type ? (r[type.title] ?? "") : r.id)}</b>
          <span className="ok-row-meta">{listFields.map((f) => formatValue(f, r[f.key]) || blankWords(f)).join(" · ")}</span>
          {Object.keys(problems).some((k) => k.startsWith(`${r.id}:`)) ? <span>Not saved. Open it to see why.</span> : null}
        </>
      )}
    </Link>
  );

  const table = (rows: R[]) =>
    type ? (
      <table className="ok-table">
        <caption className="ok-vh">{heading}</caption>
        <thead>
          <tr>
            <th scope="col">{type.fields.find((f) => f.key === type.title)?.label}</th>
            {listFields.map((f) => (
              <th scope="col" key={f.key} data-kind={f.kind}>
                {f.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-row={r.id} aria-current={r.id === openId ? "true" : undefined}>
              <th scope="row">
                <Link href={rowHref(r.id)} className="ok-row-link" onClick={(e) => onRowClick(e, r.id)}>
                  {String(r[type.title] ?? "")}
                </Link>
              </th>
              {listFields.map((f) => {
                const v = formatValue(f, r[f.key]);
                return (
                  <td key={f.key} data-kind={f.kind} className={v ? undefined : "ok-blank"}>
                    {v || "None"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    ) : null;

  const listBody = props.listState ? (
    <StateCard {...props.listState} />
  ) : visible.length === 0 ? (
    <StateCard
      kind="empty"
      title={searching ? `No ${noun[1]} match that` : `No ${noun[1]} yet`}
      body={searching ? <p>Nothing was hidden; the search is narrower than the list.</p> : undefined}
      step={
        searching
          ? {
              label: "Clear the search",
              onClick: () => {
                setQ("");
                setFilters({});
              },
            }
          : { label: `Read how ${heading} works`, onClick: openNote }
      }
    />
  ) : (
    groups.map(([g, rows]) => (
      <section key={`${g}-${rows[0]?.id}`} className="ok-group" aria-label={g || heading}>
        {g ? <h3 className="ok-group-head">{g}</h3> : null}
        {view === "table" && type ? table(rows) : <div className="ok-rows">{rows.map(cardRow)}</div>}
      </section>
    ))
  );

  const nav: RecordNav = { position: pos, step, close };
  const showStepper = settings.needs.parts.stepper;
  const recordBody = props.recordState ? (
    <StateCard {...props.recordState} />
  ) : openRow ? (
    <article key={openRow.id} className="ok-record-in" data-enter="">
      <div className="ok-spine">
        <div className="ok-spine-bar">
          <button type="button" className="ok-btn ok-btn-quiet ok-back" onClick={close}>
            <Icon name="back" />
            <span>{heading}</span>
          </button>
          {showStepper && pos ? (
            <div className="ok-stepper">
              <span className="ok-pos" aria-live="polite">
                {pos.label}
              </span>
              <button
                type="button"
                className="ok-iconbtn"
                aria-label={`Previous ${noun[0]}`}
                disabled={pos.index === 1}
                onClick={() => step(-1)}
              >
                <Icon name="up" />
              </button>
              <button
                type="button"
                className="ok-iconbtn"
                aria-label={`Next ${noun[0]}`}
                disabled={pos.index === pos.total}
                onClick={() => step(1)}
              >
                <Icon name="down" />
              </button>
            </div>
          ) : null}
        </div>
        {custom ? null : (
          <>
            {type?.kind ? <span className="ok-kind">{String(openRow[type.kind] ?? "")}</span> : null}
            <h2 className="ok-title" ref={titleRef} tabIndex={-1}>
              {String(type ? (openRow[type.title] ?? "") : openRow.id)}
            </h2>
            {type?.subtitle?.length ? (
              <p className="ok-sub">
                {type.subtitle
                  .map((k) => {
                    const f = type.fields.find((x) => x.key === k);
                    return f ? formatValue(f, openRow[k]) : "";
                  })
                  .filter(Boolean)
                  .join(", ")}
              </p>
            ) : null}
          </>
        )}
      </div>
      {custom ? (
        custom.record(openRow, nav)
      ) : (
        <DefaultRecord
          row={openRow}
          type={type}
          readOnly={props.readOnly ?? null}
          save={saveAndKeep}
          known={known}
          problems={problems}
          clearProblem={clearProblem}
          onArchive={props.onArchive ? archive : undefined}
        />
      )}
      {page ? <KnowledgeNote page={page} ref={noteRef} /> : null}
    </article>
  ) : phone ? null : (
    <StateCard
      kind="empty"
      title="Nothing open yet"
      body={<p>{`Pick one on the left, or press ${mainKey("next")} and ${mainKey("prev")} to move through the list.`}</p>}
      step={
        ids[0]
          ? { label: `Open the first ${noun[0]}`, onClick: () => open(ids[0] ?? null, "push") }
          : { label: `Read how ${heading} works`, onClick: openNote }
      }
    />
  );

  return (
    <div className="ok-work" data-open={openRow || props.recordState ? "true" : "false"}>
      <div className="ok-list" ref={listRef}>
        <div className="ok-list-head">
          <h1 className="ok-list-title">{heading}</h1>
          <span className="ok-muted ok-list-count">
            {live.length} {live.length === 1 ? noun[0] : noun[1]}
          </span>
        </div>
        {props.listState ? null : (
          <div className="ok-list-tools">
            <label className="ok-vh" htmlFor={`ok-find-${props.screen}`}>
              Find in {heading}
            </label>
            <input
              id={`ok-find-${props.screen}`}
              className="ok-input ok-find"
              type="search"
              placeholder={`Find in ${heading}`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {(type?.filters ?? []).map((f) => (
              <span key={f.key} className="ok-filter">
                <label className="ok-vh" htmlFor={`ok-f-${props.screen}-${f.key}`}>
                  {f.label}
                </label>
                <select
                  id={`ok-f-${props.screen}-${f.key}`}
                  className="ok-input ok-select"
                  value={filters[f.key] ?? ""}
                  onChange={(e) => setFilters((x) => ({ ...x, [f.key]: e.target.value }))}
                >
                  <option value="">{`Every ${f.label.toLowerCase()}`}</option>
                  {filterOptions(f.key).map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </span>
            ))}
            {views.length > 1 ? (
              <fieldset className="ok-views">
                <legend className="ok-vh">Show as</legend>
                {views.map((v) => (
                  <label key={v} className="ok-view">
                    <input
                      type="radio"
                      name={`ok-view-${props.screen}`}
                      value={v}
                      checked={view === v}
                      onChange={() => {
                        setPicked(v);
                        setParam(VIEW_PARAM, v);
                      }}
                    />
                    <span>{v === "cards" ? "Cards" : "Table"}</span>
                  </label>
                ))}
              </fieldset>
            ) : null}
          </div>
        )}
        <div>{listBody}</div>
        {note && !props.listState ? (
          <p className="ok-list-note" role="status">
            {note}{" "}
            {matched.length > TOP && !showAll ? (
              <button type="button" className="ok-btn ok-btn-quiet" onClick={() => setShowAll(true)}>
                Show all {matched.length}
              </button>
            ) : null}
          </p>
        ) : null}
      </div>
      <section className="ok-record" ref={recordRef} aria-label={openRow ? `Open ${noun[0]}` : `No ${noun[0]} open`}>
        {props.readOnly && openRow ? (
          <StateCard kind="readOnly" title={props.readOnly.title} body={props.readOnly.body} step={props.readOnly.step} />
        ) : null}
        {recordBody}
      </section>
    </div>
  );
}

function DefaultRecord<R extends Row>({
  row,
  type,
  readOnly,
  save,
  known,
  problems,
  clearProblem,
  onArchive,
}: {
  row: R;
  type?: RecordType;
  readOnly: { title: string } | null;
  save?: SaveFn<R>;
  known: ReturnType<typeof createKnownVersions>;
  problems: Record<string, SaveProblem>;
  clearProblem: (key: string) => void;
  onArchive?: (row: R) => void;
}) {
  const { settings } = useOsKit();
  if (!type) return null;
  const skip = new Set([type.title, type.kind, ...(type.subtitle ?? [])]);
  const facts = type.fields.filter((f) => !skip.has(f.key) && f.kind !== "longtext");
  const long = type.fields.filter((f) => f.kind === "longtext");
  return (
    <div className="ok-record-body">
      {facts.length ? (
        <dl className="ok-facts">
          {facts.map((f) => (
            <Fact key={f.key} field={f} value={row[f.key]} />
          ))}
        </dl>
      ) : null}
      {long.map((f) =>
        settings.needs.parts.autosave ? (
          <AutosaveField
            key={`${row.id}:${f.key}`}
            row={row}
            field={f}
            save={save}
            known={known}
            problem={problems[`${row.id}:${f.key}`] ?? null}
            clearProblem={() => clearProblem(`${row.id}:${f.key}`)}
            readOnly={Boolean(readOnly) || Boolean(f.readOnly)}
          />
        ) : (
          <div key={f.key} className="ok-field">
            <span className="ok-label">{f.label}</span>
            <p className="ok-longtext">{String(row[f.key] ?? "")}</p>
          </div>
        ),
      )}
      {onArchive && !readOnly ? (
        <div className="ok-record-acts">
          <button type="button" className="ok-btn" onClick={() => onArchive(row)}>
            Archive this {type.one}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Fact({ field, value }: { field: Field; value: unknown }) {
  const shown = formatValue(field, value);
  const link = field.kind === "link" && shown ? linkHref(shown) : null;
  return (
    <div className={field.wide ? "ok-fact ok-wide" : "ok-fact"}>
      <dt className="ok-label">{field.label}</dt>
      <dd className={shown ? "ok-fact-v" : "ok-fact-v ok-blank"}>
        {link ? (
          <a href={link} rel="noopener">
            {shown}
          </a>
        ) : (
          shown || blankWords(field)
        )}
      </dd>
    </div>
  );
}
