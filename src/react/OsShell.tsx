"use client";

import { UnsavedContext, useUnsavedRegistry } from "@iserlabs/web-kit/desk/unsaved";
import { type MouseEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isField, keyAction } from "../core/keys";
import { type Act, defineRoles, type Roles } from "../core/roles";
import { isRailHref, KNOWLEDGE_ID, QUEUE_ID } from "../settings/allowances";
import type { IconName, OsKitSettings } from "../settings/types";
import { type KitContext, type LinkLike, OsKitContext, PlainLink } from "./context";
import { MAIN_ID } from "./dom";
import { FeedbackDialog } from "./FeedbackDialog";
import { Icon } from "./icons";
import { lookAttrs, lookCss, scopeId } from "./look";
import { isTablet, usePhone } from "./media";
import { type JumpTarget, SearchJump } from "./SearchJump";
import { useUndoHost } from "./UndoStrip";

export type House = { id: string; label: string; href?: string; note?: string };
export type Person = { name: string; role?: string };

export type OsShellProps = {
  settings: OsKitSettings;
  /** The screen showing now: a platform screen id, or the kit's own (QUEUE_ID, KNOWLEDGE_ID). */
  current: string;
  person: Person;
  /** Only to override the roles in oskit.json (`needs.roles`), which the shell reads itself so screens and actions always agree. */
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

/** The collapsed-menu choice is remembered per platform, so two platforms on one origin do not share it. */
const railKey = (settings: OsKitSettings) => `ok-rail-collapsed:${scopeId(settings)}`;

export function OsShell(props: OsShellProps) {
  const { settings, current, person, houses = [], house, base = "", signOutHref, counts = {}, jump = [], onFeedback, children } = props;
  const Link = props.Link ?? PlainLink;
  const roles = useMemo(() => props.roles ?? defineRoles(settings.needs.roles), [props.roles, settings]);
  const sees = useCallback(
    (screen: { touches?: readonly ("money" | "logins")[] }) =>
      roles.list().length === 0 ? !screen.touches?.length : roles.sees(person.role, screen),
    [roles, person.role],
  );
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
  const { offerUndo, strip } = useUndoHost(words.undo, parts.undoStrip);
  const searchRef = useRef<HTMLInputElement>(null);
  const sheetSearchRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const [fbOpen, setFbOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    if (settings.look.rail === "collapsible") setCollapsed(window.localStorage.getItem(railKey(settings)) === "1");
  }, [settings]);

  const items = useMemo<RailItem[]>(() => {
    const own: RailItem[] = settings.needs.screens
      .filter(sees)
      .map((s) => ({ id: s.id, label: s.label, href: base + s.path, group: s.group, icon: s.icon ?? "list", count: counts[s.id] }));
    const queue: RailItem[] = parts.approvalQueue
      ? [{ id: QUEUE_ID, label: words.queue, href: `${base}/${QUEUE_ID}`, icon: "queue", count: counts[QUEUE_ID] }]
      : [];
    const extra: RailItem[] = settings.needs.railLinks
      .filter((l) => isRailHref(l.href))
      .map((l, i) => ({
        id: `link-${i}`,
        label: l.label,
        href: l.href.startsWith("/") ? base + l.href : l.href,
        group: l.group,
        icon: l.icon ?? "document",
        external: !l.href.startsWith("/"),
      }));
    return [...queue, ...own, ...extra];
  }, [settings, sees, base, counts, parts.approvalQueue, words.queue]);

  const targets = useMemo<JumpTarget[]>(
    () => [
      ...items.filter((i) => !i.external).map((i) => ({ label: i.label, hint: "Screen", href: i.href })),
      { label: words.knowledge, hint: "Screen", href: `${base}/${KNOWLEDGE_ID}` },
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

  /* The rail is hidden below the tablet width; there the search lives in the sheet. */
  const focusSearch = useCallback(() => {
    if (isTablet()) openSheet(true);
    else searchRef.current?.focus();
  }, [openSheet]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (
        keyAction({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, inField: isField(t) }) === "search" &&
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

  const can = useCallback((act: Act) => roles.can(person.role, act), [roles, person.role]);
  const ctx = useMemo<KitContext>(
    () => ({ settings, Link, offerUndo, can, sees, base, phone }),
    [settings, Link, offerUndo, can, sees, base, phone],
  );
  const attrs = lookAttrs(settings.look);
  const version = settings.platform.version;
  const groups = groupItems(items);
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      window.localStorage.setItem(railKey(settings), c ? "0" : "1");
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
        <Link
          className="ok-navlink"
          href={`${base}/${KNOWLEDGE_ID}`}
          aria-current={current === KNOWLEDGE_ID ? "page" : undefined}
          onClick={guard}
        >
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
          <a className="ok-skip" href={`#${MAIN_ID}`}>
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
            <button type="button" className="ok-iconbtn" aria-label={words.feedback} onClick={() => setFbOpen(true)}>
              <Icon name="feedback" />
            </button>
          </header>
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape already closes a dialog natively; the click only closes it from the backdrop. */}
          <dialog
            className="ok-sheet"
            ref={sheetRef}
            aria-label={`${settings.platform.short} menu`}
            onClick={(e) => {
              if (e.target === e.currentTarget) closeSheet();
            }}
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
          <main className="ok-main" id={MAIN_ID} tabIndex={-1}>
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
        <span aria-hidden="true">▾</span>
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
