"use client";

import { type AnchorHTMLAttributes, type ComponentType, createContext, type ReactNode, useContext } from "react";
import type { OsKitSettings, Words } from "../settings/types";

export type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children?: ReactNode };
/** The platform's link (Next.js Link, or a plain anchor). */
export type LinkLike = ComponentType<LinkProps>;

export const PlainLink: LinkLike = ({ children, ...rest }) => <a {...rest}>{children}</a>;

export type UndoOffer = {
  /** The change in words: "Archived Gardance." */
  sentence: string;
  /** Puts it back. */
  undo: () => void | Promise<void>;
  /** Runs when the six seconds end without an Undo (for a change that waits, such as a Yes in the queue). */
  commit?: () => void | Promise<void>;
  /** Puts the screen back when the commit fails; the strip then says it did not go through. */
  restore?: () => void;
  /** A later offer with the same key replaces this one (each autosave of one field) instead of queuing. */
  key?: string;
};

export type KitContext = {
  settings: OsKitSettings;
  words: Words;
  Link: LinkLike;
  offerUndo: (o: UndoOffer) => void;
  focusSearch: () => void;
  /** True on a phone, where the record opens over the list. */
  phone: boolean;
};

export const OsKitContext = createContext<KitContext | null>(null);

export function useOsKit(): KitContext {
  const c = useContext(OsKitContext);
  if (!c) throw new Error("os-kit: this part must sit inside <OsShell>");
  return c;
}
