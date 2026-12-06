import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLook, isScreen, LOOKS, screenLabel } from "@/lib/looks";
import { Demo } from "./Demo";

type Props = { params: Promise<{ look: string; screen: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { look, screen } = await params;
  if (!isLook(look) || !isScreen(screen)) return {};
  const l = LOOKS[look];
  return {
    title: `${screenLabel(l, screen)} · ${l.settings.platform.short}`,
    icons: { icon: l.icon, apple: l.apple ?? l.icon },
  };
}

export default async function Page({ params, searchParams }: Props) {
  const { look, screen } = await params;
  if (!isLook(look) || !isScreen(screen)) notFound();
  const sp = await searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return typeof v === "string" ? v : null;
  };
  return (
    <Demo
      look={look}
      screen={screen}
      record={one("record")}
      view={one("view")}
      state={one("state")}
      list={one("list")}
      house={one("house")}
      as={one("as")}
      rows={one("rows")}
    />
  );
}
