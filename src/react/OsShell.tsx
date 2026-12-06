"use client";

import { UnsavedContext, useUnsavedRegistry } from "@iserlabs/web-kit/desk/unsaved";
import { type MouseEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { keyAction } from "../core/keys";
import type { Roles } from "../core/roles";
import type { IconName, OsKitSettings } from "../settings/types";
import { type KitContext, type LinkLike, OsKitContext, PlainLink } from "./context";
import { FeedbackDialog } from "./FeedbackDialog";
import { Icon } from "./icons";
import { lookAttrs, lookCss, scopeId } from "./look";
import { type JumpTarget, SearchJump } from "./SearchJump";
import { useUndoHost } from "./UndoStrip";

export type House = { id: string; label: string; href?: string; note?: string };
export type Person = { name: string; role?: string };

export type OsShellProps = {
  settings: OsKitSettings;
  /** The screen showing now: a platform screen id, "queue" or "knowledge". */
  current: string;
  person: Person;
  /** The one role file. When given, screens that touch money or logins show only to roles that may. */
  roles?: Roles;
  houses?: House[];
  house?: string;
  /** Prefix for every screen path (a platform mounted under /desk passes "/desk"). */
  base?: string;
  signOutHref: string;
  counts?: Record<string, number>;
  /** Records and anything else Search or jump should find. Screens are added by the kit. */
  jump?: JumpTarget[];
  navigate?: (href: string) => void;
  onFeedback: (text: string, where: { screen: string; url: string }) => void | Promise<void>;
  Link?: LinkLike;
  children: ReactNode;
};

type RailItem = { id: string; label: string; href: string; group?: string; icon: IconName; count?: number; external?: boolean };

const phoneQuery = "(max-width: 759px)";
const subscribe = (cb: () => void) => {
  if (typeof window === "undefined") return () => {};
  const m = window.matchMedia(phoneQuery);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const usePhone = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(phoneQuery).matches,
    () => false,
  );

const RAIL_KEY = "ok-rail-collapsed";

export function OsShell(props: OsShellProps) {
  const {
    settings,
    current,
    person,
    roles,
    houses = [],
    house,
    base = "",
    signOutHref,
    counts = {},
    jump = [],
    onFeedback,
    children,
  } = props;
  const Link = props.Link ?? PlainLink;
  const words = settings.needs.words;
  const parts = settings.needs.parts;
  const phone = usePhone();
  const navigate = useCallback(
    (href: string) => {
      if (props.navigate) props.navigate(href);
      else window.location.assign(href);
    },
    [props.navigate],
  );
  const unsaved = useUnsavedRegistry();
  const { offerUndo, strip } = useUndoHost(words.undo);
  const searchRef = useRef<HTMLInputElement>(null);
  const sheetSearchRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const [fbOpen, setFbOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    if (settings.look.rail === "collapsible") setCollapsed(window.localStorage.getItem(RAIL_KEY) === "1");
  }, [settings.look.rail]);

  const items = useMemo<RailItem[]>(() => {
    const own: RailItem[] = settings.needs.screens
      .filter((s) => !roles || (person.role ? roles.sees(person.role, s) : false))
      .map((s) => ({ id: s.id, label: s.label, href: base + s.path, group: s.group, icon: s.icon ?? "list", count: counts[s.id] }));
    const queue: RailItem[] = parts.approvalQueue
      ? [{ id: "queue", label: words.queue, href: `${base}/queue`, icon: "queue", count: counts.queue }]
      : [];
    const extra: RailItem[] = settings.needs.railLinks.map((l, i) => ({
      id: `link-${i}`,
      label: l.label,
      href: l.href.startsWith("/") ? base + l.href : l.href,
      group: l.group,
      icon: l.icon ?? "document",
      external: !l.href.startsWith("/"),
    }));
    return [...queue, ...own, ...extra];
  }, [settings, roles, person.role, base, counts, parts.approvalQueue, words.queue]);

  const targets = useMemo<JumpTarget[]>(
    () => [
      ...items.filter((i) => !i.external).map((i) => ({ label: i.label, hint: "Screen", href: i.href })),
      { label: words.knowledge, hint: "Screen", href: `${base}/knowledge` },
      ...jump,
    ],
    [items, jump, words.knowledge, base],
  );

  const openSheet = useCallback((focusSearch: boolean) => {
    const d = sheetRef.current;
    if (!d) return;
    if (!d.open) d.showModal();
    if (focusSearch) requestAnimationFrame(() => sheetSearchRef.current?.focus());
  }, []);
  const closeSheet = useCallback(() => sheetRef.current?.close(), []);

  const focusSearch = useCallback(() => {
    const desk = searchRef.current;
    if (desk && desk.offsetParent !== null) desk.focus();
    else openSheet(true);
  }, [openSheet]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const inField = Boolean(t?.closest?.("input, textarea, select, [contenteditable='true']"));
      if (
        keyAction({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, inField }) === "search" &&
        !t?.closest?.("dialog")
      ) {
        e.preventDefault();
        focusSearch();
      }
    };
    window.addEventListener("keydown", onKey);
    const onLeave = (e: BeforeUnloadEvent) => {
      if (unsaved.any()) e.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [focusSearch, unsaved]);

  const guard = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!unsaved.mayLeave()) e.preventDefault();
    else closeSheet();
  };

  const ctx = useMemo<KitContext>(
    () => ({ settings, words, Link, offerUndo, focusSearch, phone }),
    [settings, words, Link, offerUndo, focusSearch, phone],
  );
  const attrs = lookAttrs(settings.look);
  const version = settings.platform.version;
  const groups = groupItems(items);
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      window.localStorage.setItem(RAIL_KEY, c ? "0" : "1");
      return !c;
    });
  };

  const railBody = (where: "rail" | "sheet") => (
    <>
      {parts.houseSwitcher && houses.length > 0 ? <HouseSwitch houses={houses} current={house} word={words.house} Link={Link} /> : null}
      {parts.search ? (
        <SearchJump
          ref={where === "rail" ? searchRef : sheetSearchRef}
          targets={targets}
          label={words.search}
          navigate={navigate}
          idSuffix={where}
        />
      ) : null}
      {groups.map(([g, list]) => (
        <div className="ok-rail-group" key={g || "top"}>
          {g ? <span className="ok-rail-head">{g}</span> : null}
          <ul>
            {list.map((i) => (
              <li key={i.id}>
                <Link
                  className="ok-navlink"
                  href={i.href}
                  aria-current={i.id === current ? "page" : undefined}
                  onClick={guard}
                  title={where === "rail" && collapsed ? i.label : undefined}
                  {...(i.external ? { rel: "noopener" } : {})}
                >
                  <Icon name={i.icon} />
                  <span className="ok-navlabel">{i.label}</span>
                  {i.count !== undefined ? (
                    <span className="ok-count">
                      <span className="ok-vh">, </span>
                      {i.count}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="ok-rail-foot">
        <Link className="ok-navlink" href={`${base}/knowledge`} aria-current={current === "knowledge" ? "page" : undefined} onClick={guard}>
          <Icon name="book" />
          <span className="ok-navlabel">{words.knowledge}</span>
        </Link>
        <button
          type="button"
          className="ok-btn ok-feedback"
          onClick={() => {
            closeSheet();
            setFbOpen(true);
          }}
        >
          <Icon name="feedback" />
          <span className="ok-navlabel">{words.feedback}</span>
        </button>
        <div className="ok-who">
          <span className="ok-person">{person.name}</span>
          <Link className="ok-signout" href={signOutHref}>
            {words.signOut}
          </Link>
          {version ? <span className="ok-version">{`${settings.platform.name} ${version}`}</span> : null}
        </div>
      </div>
    </>
  );

  return (
    <OsKitContext.Provider value={ctx}>
      <UnsavedContext.Provider value={unsaved}>
        <style>{lookCss(settings)}</style>
        <div className="ok-app" data-ok={scopeId(settings)} data-ok-collapsed={collapsed ? "true" : "false"} {...attrs}>
          <a className="ok-skip" href="#ok-main">
            Skip to the work
          </a>
          <nav className="ok-rail" aria-label={`${settings.platform.short} menu`}>
            <div className="ok-rail-top">
              <span className="ok-brand">{settings.platform.name}</span>
              {settings.look.rail === "collapsible" ? (
                <button
                  type="button"
                  className="ok-iconbtn ok-collapse"
                  aria-expanded={!collapsed}
                  aria-label={collapsed ? "Open the menu wide" : "Fold the menu"}
                  onClick={toggleCollapsed}
                >
                  <Icon name="collapse" />
                </button>
              ) : null}
            </div>
            {railBody("rail")}
          </nav>
          <header className="ok-topbar">
            <button type="button" className="ok-iconbtn" aria-label="Menu" aria-haspopup="dialog" onClick={() => openSheet(false)}>
              <Icon name="menu" />
            </button>
            <span className="ok-brand">{settings.platform.name}</span>
            {parts.search ? (
              <button type="button" className="ok-iconbtn" aria-label={words.search} onClick={() => openSheet(true)}>
                <Icon name="search" />
              </button>
            ) : null}
            <button type="button" className="ok-iconbtn ok-feedback-top" aria-label={words.feedback} onClick={() => setFbOpen(true)}>
              <Icon name="feedback" />
            </button>
          </header>
          <dialog
            className="ok-sheet"
            ref={sheetRef}
            aria-label={`${settings.platform.short} menu`}
            onClick={(e) => {
              if (e.target === e.currentTarget) closeSheet();
            }}
            onKeyDown={() => {}}
          >
            <div className="ok-sheet-in">
              <div className="ok-rail-top">
                <span className="ok-brand">{settings.platform.name}</span>
                <button type="button" className="ok-iconbtn" aria-label="Close the menu" onClick={closeSheet}>
                  <Icon name="close" />
                </button>
              </div>
              {railBody("sheet")}
            </div>
          </dialog>
          <main className="ok-main" id="ok-main" tabIndex={-1}>
            {children}
          </main>
          {strip}
          <FeedbackDialog
            open={fbOpen}
            onClose={() => setFbOpen(false)}
            word={words.feedback}
            onSend={(t) => onFeedback(t, { screen: current, url: window.location.href })}
          />
        </div>
      </UnsavedContext.Provider>
    </OsKitContext.Provider>
  );
}

function groupItems(items: RailItem[]): [string, RailItem[]][] {
  const out: [string, RailItem[]][] = [];
  for (const i of items) {
    const g = i.group ?? "";
    const last = out[out.length - 1];
    if (last && last[0] === g) last[1].push(i);
    else {
      const found = out.find(([k]) => k === g);
      if (found) found[1].push(i);
      else out.push([g, [i]]);
    }
  }
  return out;
}

function HouseSwitch({ houses, current, word, Link }: { houses: House[]; current?: string; word: string; Link: LinkLike }) {
  const cur = houses.find((h) => h.id === current) ?? houses[0];
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details className="ok-house" ref={ref}>
      <summary>
        <span>
          {word}: {cur?.label}
        </span>
        <span aria-hidden="true" className="ok-caret">
          ▾
        </span>
      </summary>
      <ul>
        {houses.map((h) => (
          <li key={h.id}>
            {h.href && h.id !== cur?.id ? (
              <Link href={h.href} onClick={() => ref.current?.removeAttribute("open")}>
                {h.label}
                {h.note ? <span className="ok-house-note">{h.note}</span> : null}
              </Link>
            ) : (
              <span aria-current={h.id === cur?.id ? "true" : undefined}>
                {h.label}
                {h.note ? <span className="ok-house-note">{h.note}</span> : null}
              </span>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
