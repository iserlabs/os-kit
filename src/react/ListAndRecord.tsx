"use client";

import { pinOpen, search, summarize, TOP } from "@iserlabs/web-kit/desk/list-search";
import { type MouseEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isField, keyAction } from "../core/keys";
import { position, searchWithRecord, stepId } from "../core/record";
import { createKnownVersions } from "../core/versions";
import type { Field, ListView, RecordType } from "../settings/types";
import { AutosaveField, type SaveFn } from "./AutosaveField";
import { useOsKit } from "./context";
import { blankWords, formatValue, monthOf } from "./format";
import { Icon } from "./icons";
import { KnowledgeNote } from "./Knowledge";
import { type NextStep, StateCard, type StateCardProps } from "./StateCard";
import { setParam, useRecordInUrl, useSearch } from "./url";

export type Row = { id: string } & Record<string, unknown>;

export type RecordNav = {
  position: { index: number; total: number; label: string } | null;
  step: (dir: -1 | 1) => void;
  close: () => void;
};

export type ListAndRecordProps<R extends Row> = {
  /** The screen this list is (its id finds its plain-words page). */
  screen: string;
  /** A record type declared in oskit.json; optional when renderRow and renderRecord are given. */
  recordType?: string;
  rows: R[];
  initialOpen?: string | null;
  initialView?: ListView;
  /** Takes over the list pane: loading, empty, error, not allowed. */
  listState?: StateCardProps | null;
  /** Takes over the record pane. */
  recordState?: StateCardProps | null;
  /** Shown at the top of the record; fields stay readable but cannot change. */
  readOnly?: { title: string; body?: string; step: NextStep } | null;
  save?: SaveFn<R>;
  versions?: Record<string, number>;
  /** Archive (a delete that can be undone for six seconds). Called only after the six seconds. */
  onArchive?: (row: R) => void | Promise<void>;
  renderRow?: (row: R) => ReactNode;
  renderRecord?: (row: R, nav: RecordNav) => ReactNode;
  /** Words for one and many, when no record type gives them. */
  noun?: [string, string];
  heading?: string;
  /** Group rows under headings (month of a date field, by default from the record type's groupBy). */
  groupOf?: (row: R) => string;
};

export function ListAndRecord<R extends Row>(props: ListAndRecordProps<R>) {
  const { settings, words, phone, offerUndo, Link } = useOsKit();
  const screen = settings.needs.screens.find((s) => s.id === props.screen);
  const type: RecordType | undefined = props.recordType ? settings.needs.recordTypes[props.recordType] : undefined;
  const noun: [string, string] = props.noun ?? (type ? [type.one, type.many] : [words.record, words.records]);
  const heading = props.heading ?? screen?.label ?? noun[1];
  const views: ListView[] = type?.views?.length ? type.views : [type?.view ?? "cards"];
  const [view, setView] = useState<ListView>(
    props.initialView && views.includes(props.initialView) ? props.initialView : (type?.view ?? "cards"),
  );
  const [openId, open] = useRecordInUrl(props.initialOpen ?? null);
  const locSearch = useSearch();
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [showAll, setShowAll] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const known = useRef(createKnownVersions(props.versions ?? {})).current;
  const listRef = useRef<HTMLDivElement>(null);
  const recordRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const listFields = type?.fields.filter((f) => f.inList && f.key !== type.title) ?? [];
  const groupBy = type?.groupBy;
  const groupOf = props.groupOf ?? (groupBy ? (r: R) => monthOf(String(r[groupBy] ?? "")) : null);
  const text = useCallback(
    (r: R) => (type ? type.fields.map((f) => formatValue(f, r[f.key])).join(" ") : Object.values(r).join(" ")),
    [type],
  );

  const live = useMemo(() => props.rows.filter((r) => !hidden.has(r.id)), [props.rows, hidden]);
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

  /* Keyboard: j/k and arrows step, e edits, Escape closes the record on a phone. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.target as HTMLElement | null)?.closest?.("dialog, [role=combobox]")) return;
      const a = keyAction({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, inField: isField(e.target) });
      if (a === "next" || a === "prev") {
        if ((e.target as HTMLElement | null)?.closest?.(".ok-rail, .ok-sheet, .ok-topbar")) return;
        e.preventDefault();
        step(a === "next" ? 1 : -1);
      } else if (a === "edit" && openRow) {
        const f = recordRef.current?.querySelector<HTMLElement>("[data-ok-edit]:not([readonly])");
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
    offerUndo({
      sentence: `Archived ${title}.`,
      undo: () => {
        setHidden((h) => {
          const n = new Set(h);
          n.delete(row.id);
          return n;
        });
        open(row.id, "replace");
      },
      commit: () => props.onArchive?.(row),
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
      {props.renderRow ? (
        props.renderRow(r)
      ) : (
        <>
          <b className="ok-row-title">{String(type ? (r[type.title] ?? "") : r.id)}</b>
          <span className="ok-row-meta">
            {listFields
              .map((f) => formatValue(f, r[f.key]))
              .filter(Boolean)
              .join(" · ")}
          </span>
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
              <th scope="col" key={f.key}>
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
              {listFields.map((f) => (
                <td key={f.key}>{formatValue(f, r[f.key])}</td>
              ))}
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
          : { label: `Read how ${heading} works`, onClick: () => document.getElementById("ok-know")?.setAttribute("open", "") }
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
        {props.renderRecord ? null : (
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
      {props.renderRecord ? (
        props.renderRecord(openRow, nav)
      ) : (
        <DefaultRecord
          row={openRow}
          type={type}
          readOnly={props.readOnly ?? null}
          save={props.save}
          known={known}
          onArchive={props.onArchive ? archive : undefined}
        />
      )}
      {screen ? <KnowledgeNote screen={screen} /> : null}
    </article>
  ) : phone ? null : (
    <StateCard
      kind="empty"
      title="Nothing open yet"
      body={<p>Pick one on the left, or press j and k to move through the list.</p>}
      step={{ label: `Open the first ${noun[0]}`, onClick: () => ids[0] && open(ids[0], "push") }}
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
                        setView(v);
                        setParam("view", v);
                      }}
                    />
                    <span>{v === "cards" ? "Cards" : "Table"}</span>
                  </label>
                ))}
              </fieldset>
            ) : null}
          </div>
        )}
        <div className="ok-list-body">{listBody}</div>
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
  onArchive,
}: {
  row: R;
  type?: RecordType;
  readOnly: { title: string } | null;
  save?: SaveFn<R>;
  known: ReturnType<typeof createKnownVersions>;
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
            readOnly={Boolean(readOnly) || Boolean(f.readOnly)}
          />
        ) : (
          <div key={f.key} className="ok-field ok-field-long">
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
  return (
    <div className={field.wide ? "ok-fact ok-wide" : "ok-fact"}>
      <dt className="ok-label">{field.label}</dt>
      <dd className={shown ? "ok-fact-v" : "ok-fact-v ok-blank"}>
        {field.kind === "link" && shown ? (
          <a href={shown} rel="noopener">
            {shown}
          </a>
        ) : (
          shown || blankWords(field)
        )}
      </dd>
    </div>
  );
}
