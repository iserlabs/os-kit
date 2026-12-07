import type { Field } from "../settings/types";

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MO = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A calendar date ("2026-09-27") is a day, not an instant: read its parts, never through a time zone. */
export function dayParts(iso: string): { y: number; m: number; d: number; wd: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return { y, m: mo, d, wd: date.getUTCDay() };
}

export const formatDay = (iso: string) => {
  const p = dayParts(iso);
  return p ? `${WD[p.wd]}, ${MO[p.m - 1]?.slice(0, 3)} ${p.d}` : iso;
};
export const monthOf = (iso: string) => {
  const p = dayParts(iso);
  return p ? `${MO[p.m - 1]} ${p.y}` : "No date on record";
};

/** "16:30" -> "4:30 PM"; "17:00" -> "5 PM". Twelve-hour clock. */
export function formatTime(t: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) return t;
  const h24 = Number(m[1]);
  const min = Number(m[2]);
  if (h24 > 23 || min > 59) return t;
  const ap = h24 >= 12 ? "PM" : "AM";
  const h = h24 % 12 || 12;
  return min ? `${h}:${String(min).padStart(2, "0")} ${ap}` : `${h} ${ap}`;
}

/** Whole cents to dollars: 2000 -> "$20", 2050 -> "$20.50". Money is never a float. */
export function formatMoney(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.trunc(cents));
  const dollars = Math.floor(abs / 100).toLocaleString("en-US");
  const rest = abs % 100;
  return `${neg ? "-" : ""}$${dollars}${rest ? `.${String(rest).padStart(2, "0")}` : ""}`;
}

export function formatValue(field: Field, v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  switch (field.kind) {
    case "date":
      return formatDay(String(v));
    case "time":
      return formatTime(String(v));
    case "money":
      return typeof v === "number" ? formatMoney(v) : String(v);
    case "count":
      return typeof v === "number" ? v.toLocaleString("en-US") : String(v);
    default:
      return String(v);
  }
}

/** What a blank field says, so an empty fact reads as missing on purpose rather than broken. */
export const blankWords = (field: Field) => `No ${field.label.toLowerCase()} on record`;

/** "4:30 PM" in the platform's own time zone, for a Date or an ISO instant. */
export const formatClock = (at: Date | string, timeZone: string) =>
  new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone });

/** "Dec 6, 7:10 PM" in the platform's own time zone. */
export const formatStamp = (at: Date | string, timeZone: string) =>
  new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone });

/** A link field's value as an address: web, mail or relative only. Anything else (javascript:, data:) is shown as text, not linked. */
export function linkHref(v: string): string | null {
  const t = v.trim();
  /* Browsers ignore tabs and line breaks inside a scheme, so judge the value without them. */
  const probe = [...t].filter((c) => c.charCodeAt(0) > 32).join("");
  if (/^(https?:|mailto:)/i.test(probe) || /^([/?#]|\.\.?\/)/.test(probe)) return t;
  return /^[a-z][a-z0-9+.-]*:/i.test(probe) ? null : t;
}
