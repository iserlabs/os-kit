"use client";

import type { ReactNode } from "react";
import { useOsKit } from "./context";

/**
 * Loading, empty, error, read only, not allowed and "someone else saved first": each is a card
 * with exactly one next step. The step is required by the type, so a card can never strand someone.
 */
export type StateKind = "loading" | "empty" | "error" | "readOnly" | "notAllowed" | "stale";
export type NextStep = { label: string } & ({ onClick: () => void; href?: never } | { href: string; onClick?: never });

export type StateCardProps = {
  kind: StateKind;
  title: string;
  body?: ReactNode;
  step: NextStep;
};

const ROLE: Record<StateKind, "status" | "alert"> = {
  loading: "status",
  empty: "status",
  error: "alert",
  readOnly: "status",
  notAllowed: "status",
  stale: "alert",
};

export function StateCard({ kind, title, body, step }: StateCardProps) {
  const { Link } = useOsKit();
  return (
    <div className="ok-state" data-kind={kind} role={ROLE[kind]} aria-busy={kind === "loading" || undefined}>
      <h2 className="ok-state-title">{title}</h2>
      {kind === "loading" ? (
        <div className="ok-skel-group" aria-hidden="true">
          <span className="ok-skel" style={{ width: "62%" }} />
          <span className="ok-skel" style={{ width: "90%" }} />
          <span className="ok-skel" style={{ width: "78%" }} />
        </div>
      ) : null}
      {body ? <div className="ok-state-body">{body}</div> : null}
      <div className="ok-state-step">
        {"href" in step && step.href ? (
          <Link className="ok-btn" href={step.href}>
            {step.label}
          </Link>
        ) : (
          <button type="button" className={kind === "stale" || kind === "error" ? "ok-btn ok-btn-main" : "ok-btn"} onClick={step.onClick}>
            {step.label}
          </button>
        )}
      </div>
    </div>
  );
}
