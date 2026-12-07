"use client";

import { matches } from "@iserlabs/web-kit/desk/list-search";
import { forwardRef, useId, useMemo, useState } from "react";
import { mainKey } from "../core/keys";
import { Icon } from "./icons";

export type JumpTarget = { label: string; hint?: string; href: string };

/**
 * Search or jump: one box that finds a screen or a record by any words in any order (web-kit's
 * list-search rule) and goes there. "/" or Cmd-K puts the cursor in it from anywhere.
 */
export const SearchJump = forwardRef<
  HTMLInputElement,
  { targets: JumpTarget[]; label: string; navigate: (href: string) => void; idSuffix?: string }
>(function SearchJump({ targets, label, navigate, idSuffix = "" }, ref) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const base = useId();
  const listId = `${base}-list${idSuffix}`;
  const hits = useMemo(() => (q.trim() ? targets.filter((t) => matches(`${t.label} ${t.hint ?? ""}`, q)).slice(0, 8) : []), [q, targets]);
  const open = q.trim().length > 0;
  const go = (t: JumpTarget | undefined) => {
    if (!t) return;
    setQ("");
    navigate(t.href);
  };
  return (
    <div className="ok-jump">
      <label className="ok-vh" htmlFor={`${base}-in${idSuffix}`}>
        {label}
      </label>
      <span className="ok-jump-icon" aria-hidden="true">
        <Icon name="search" size={18} />
      </span>
      <input
        ref={ref}
        id={`${base}-in${idSuffix}`}
        className="ok-input ok-jump-input"
        type="search"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && hits[active] ? `${listId}-${active}` : undefined}
        placeholder={`${label}  ${mainKey("search")}`}
        autoComplete="off"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, Math.max(0, hits.length - 1)));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            go(hits[active]);
          } else if (e.key === "Escape") {
            setQ("");
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      <div className="ok-jump-pop" hidden={!open}>
        <div id={listId} role="listbox" aria-label={label}>
          {hits.map((t, i) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the options are chosen from the search box, which owns the keyboard (arrows, Enter)
            <div
              key={t.href}
              tabIndex={-1}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className="ok-jump-hit"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => go(t)}
            >
              <b>{t.label}</b>
              {t.hint ? <span>{t.hint}</span> : null}
            </div>
          ))}
        </div>
        {hits.length === 0 ? <p className="ok-jump-none">Nothing matches that.</p> : null}
      </div>
    </div>
  );
});
