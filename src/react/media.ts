import { useSyncExternalStore } from "react";
import { BREAKPOINTS } from "../settings/allowances";

/** The stylesheet's @media widths come from the same BREAKPOINTS (a test keeps them equal). */
export const PHONE_QUERY = `(max-width: ${BREAKPOINTS.phone}px)`;
export const TABLET_QUERY = `(max-width: ${BREAKPOINTS.tablet}px)`;

export const isPhone = () => window.matchMedia(PHONE_QUERY).matches;
export const isTablet = () => window.matchMedia(TABLET_QUERY).matches;

const subscribe = (cb: () => void) => {
  const m = window.matchMedia(PHONE_QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
/** True on a phone, where the record opens over the list. False on the server. */
export const usePhone = () => useSyncExternalStore(subscribe, isPhone, () => false);
