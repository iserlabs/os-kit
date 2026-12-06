import type { IconName } from "../settings/types";

/** The kit's named icons: line drawings on a 24px grid. The line weight is the platform's icon style (--ok-icon-stroke). */
const PATHS: Record<IconName | "up" | "down" | "search" | "menu" | "close" | "feedback" | "back" | "collapse" | "check", string> = {
  today: "M4 6h16v14H4zM4 10h16M9 3v5M15 3v5M8 14h3",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  calendar: "M4 6h16v14H4zM4 10h16M9 3v5M15 3v5",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M21 20c0-2.6-1.6-4.8-4-5.6",
  document: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  queue: "M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 2h4l1-2h5",
  book: "M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9",
  money: "M3 7h18v10H3zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 10v4M18 10v4",
  home: "M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  chart: "M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
  feedback: "M4 5h16v11H9l-5 4z",
  back: "M15 5l-7 7 7 7",
  collapse: "M15 5l-7 7 7 7M20 5v14",
  check: "M5 12.5l4.5 4.5L19 7.5",
};
export type KitIcon = keyof typeof PATHS;

export function Icon({ name, size = 20, label }: { name: KitIcon; size?: number; label?: string }) {
  return (
    <svg
      className="ok-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
