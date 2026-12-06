import type { WaitingItem } from "@iserlabs/os-kit/core";
import { formatTime } from "@iserlabs/os-kit/react";
import events from "./events.json";

/**
 * The demo's records: 90 North's Happenings, which are public program data (copied from the
 * board's events.json, sourced from 90north src/content/events.ts @ d6e1c7bb). No person's
 * private details. The queue rows are the board's marked sample rows: the shape of a waiting send
 * or payment, built on those program records; none is a real request.
 */
type Event = {
  slug: string;
  title: string;
  type: string;
  start: string;
  t1: string;
  t2: string;
  presenter?: string;
  venue?: string;
  price?: string;
  free?: boolean;
  rsvp?: boolean;
  soldOut?: boolean;
  summary: string;
};

export type Program = {
  id: string;
  title: string;
  type: string;
  start: string;
  when: string;
  venue: string;
  ticket: string;
  presenter: string;
  summary: string;
};

const ticket = (e: Event) => (e.soldOut ? "Sold out" : e.price ? e.price : e.free ? "Free" : e.rsvp ? "RSVP" : "");

export const PROGRAMS: Program[] = (events as Event[])
  .map((e) => ({
    id: e.slug,
    title: e.title,
    type: e.type,
    start: e.start,
    when: `${formatTime(e.t1)} to ${formatTime(e.t2)}`,
    venue: e.venue ?? "",
    ticket: ticket(e),
    presenter: e.presenter ?? "",
    summary: e.summary,
  }))
  .sort((a, b) => b.start.localeCompare(a.start));

/** A length test, clearly labeled: 500 rows built from the real programs, each marked as a test row. */
export function lengthTest(n: number): Program[] {
  return Array.from({ length: n }, (_, i) => {
    const p = PROGRAMS[i % PROGRAMS.length] as Program;
    return { ...p, id: `test-${i + 1}`, title: `Length test row ${i + 1} of ${n}: ${p.title}` };
  });
}

export const SAMPLE_NOTE =
  "These rows show the shape of a waiting send or payment, built on real program records. None of them is a real request.";

const g = PROGRAMS.find((p) => p.id === "gardance") as Program;
const s = PROGRAMS.find((p) => p.id === "an-evening-with-venerable-sooseong") as Program;

export const QUEUE: WaitingItem[] = [
  {
    id: "sample-newsletter",
    kind: "send",
    outlet: "newsletter",
    what: "Newsletter about Gardance",
    preview: `${g.title}\nSun, Sep 27, ${g.when}\n${g.venue}\n\n${g.summary}`,
    record: { type: "program", id: g.id, title: g.title },
    payload: {},
    by: "Team",
    at: "2026-12-06T19:10:00.000Z",
    status: "waiting",
  },
  {
    id: "sample-refund",
    kind: "pay",
    outlet: "refund",
    what: "Refund one Gardance ticket",
    amountCents: 2000,
    preview: "$20 back to the card that paid for one Gardance ticket.",
    record: { type: "program", id: g.id, title: g.title },
    payload: {},
    by: "Team",
    at: "2026-12-06T19:20:00.000Z",
    status: "waiting",
  },
  {
    id: "sample-rsvp",
    kind: "send",
    outlet: "rsvp",
    what: "RSVP confirmations for An Evening with Venerable SooSeong",
    preview: `${s.title}\nThu, Oct 15, ${s.when}\n\n${s.summary}`,
    record: { type: "program", id: s.id, title: s.title },
    payload: {},
    by: "Team",
    at: "2026-12-06T19:30:00.000Z",
    status: "waiting",
  },
];
