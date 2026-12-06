import { defineOsKit, type OsKitInput, type OsKitSettings } from "@iserlabs/os-kit/settings";
import n90 from "../looks/90n/oskit.json";
import backOffice from "../looks/back-office/oskit.json";
import bodhicitta from "../looks/bodhicitta/oskit.json";

export type LookId = "90n" | "bodhicitta" | "back-office";
export type House = { id: string; label: string; note?: string };
export type DemoLook = { id: LookId; settings: OsKitSettings; icon: string; apple?: string; houses: House[] };

export const LOOKS: Record<LookId, DemoLook> = {
  "90n": {
    id: "90n",
    settings: defineOsKit(n90 as OsKitInput),
    icon: "/icons/90n.svg",
    apple: "/icons/90n-apple.png",
    houses: [
      { id: "home", label: "90 North" },
      { id: "partner", label: "Perry Lawson Fine Art", note: "Read only" },
    ],
  },
  bodhicitta: {
    id: "bodhicitta",
    settings: defineOsKit(bodhicitta as OsKitInput),
    icon: "/icons/bodhicitta.png",
    apple: "/icons/bodhicitta-apple.png",
    houses: [
      { id: "home", label: "Bodhicitta Sangha" },
      { id: "partner", label: "90 North", note: "Read only" },
    ],
  },
  "back-office": {
    id: "back-office",
    settings: defineOsKit(backOffice as OsKitInput),
    icon: "/icons/back-office.svg",
    houses: [
      { id: "home", label: "Main office" },
      { id: "partner", label: "Partner office", note: "Read only" },
    ],
  },
};

export const LOOK_IDS = Object.keys(LOOKS) as LookId[];
export const isLook = (x: string): x is LookId => (LOOK_IDS as string[]).includes(x);
export const SCREENS = ["happenings", "states", "queue", "knowledge"] as const;
export type ScreenId = (typeof SCREENS)[number];
export const isScreen = (x: string): x is ScreenId => (SCREENS as readonly string[]).includes(x);

export function screenLabel(look: DemoLook, screen: ScreenId): string {
  if (screen === "queue") return look.settings.needs.words.queue;
  if (screen === "knowledge") return look.settings.needs.words.knowledge;
  return look.settings.needs.screens.find((s) => s.id === screen)?.label ?? screen;
}
