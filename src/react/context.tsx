"use client";

import { type AnchorHTMLAttributes, type ComponentType, createContext, type ReactNode, useContext } from "react";
import type { Act } from "../core/roles";
import type { OsKitSettings } from "../settings/types";

export type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children?: ReactNode };
/** The platform's link (Next.js Link, or a plain anchor). */
export type LinkLike = ComponentType<LinkProps>;

export const PlainLink: LinkLike = ({ children, ...rest }) => <a {...rest}>{children}</a>;

export type UndoOffer = {
  /** The change in words: "Archived Gardance." */
  sentence: string;
  /** Puts it back. */
  undo: () => void | Promise<void>;
  /** Runs when the Undo window ends without an Undo (for a change that waits, such as a Yes in the queue). */
  commit?: () => void | Promise<void>;
  /** Puts the screen back when the commit fails; the strip then says it did not go through. */
  restore?: () => void;
  /** A later offer with the same key replaces this one (each autosave of one field) instead of queuing. */
  key?: string;
};

export type KitContext = {
  settings: OsKitSettings;
  Link: LinkLike;
  /** Offers Undo for a change, or makes the change at once when the platform switched the Undo strip off. */
  offerUndo: (o: UndoOffer) => void;
  /** Whether the person using the screen may do this (decided by the one role file). */
  can: (act: Act) => boolean;
  /** Whether the person using the screen may see this screen at all (money and logins screens are for the roles that handle them). */
  sees: (screen: { touches?: readonly ("money" | "logins")[] }) => boolean;
  /** Prefix of every screen path; the kit's own screens are at `${base}/queue` and `${base}/knowledge`. */
  base: string;
  /** True on a phone, where the record opens over the list. */
  phone: boolean;
};

export const OsKitContext = createContext<KitContext | null>(null);

export function useOsKit(): KitContext {
  const c = useContext(OsKitContext);
  if (!c) throw new Error("os-kit: this part must sit inside <OsShell>");
  return c;
}
