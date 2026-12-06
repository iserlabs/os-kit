"use client";

import { createVersionedStore, defineRoles } from "@iserlabs/os-kit/core";
import {
  KnowledgeScreen,
  type LinkLike,
  ListAndRecord,
  OsShell,
  QueueScreen,
  StateCard,
  type StateCardProps,
  type StateKind,
} from "@iserlabs/os-kit/react";
import type { ListView } from "@iserlabs/os-kit/settings";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { lengthTest, PROGRAMS, type Program, QUEUE, SAMPLE_NOTE } from "@/lib/data";
import { LOOKS, type LookId, type ScreenId } from "@/lib/looks";

const Link: LinkLike = ({ href, children, ...rest }) =>
  /^https?:/.test(href) ? (
    <a href={href} {...rest}>
      {children}
    </a>
  ) : (
    <NextLink href={href} {...rest}>
      {children}
    </NextLink>
  );

/* One store per look, in the browser only: saves are real against it and refused when stale. */
const stores = new Map<string, ReturnType<typeof createVersionedStore<Program>>>();
const storeFor = (look: string) => {
  let s = stores.get(look);
  if (!s) {
    s = createVersionedStore<Program>(Object.fromEntries(PROGRAMS.map((p) => [p.id, p])));
    stores.set(look, s);
  }
  return s;
};

type Props = {
  look: LookId;
  screen: ScreenId;
  record: string | null;
  view: string | null;
  state: string | null;
  list: string | null;
  house: string | null;
  as: string | null;
  rows: string | null;
};

export function Demo(p: Props) {
  const look = LOOKS[p.look];
  const { settings } = look;
  const router = useRouter();
  const roles = useMemo(() => defineRoles(settings.needs.roles), [settings]);
  const person = p.as === "team" ? { name: "Team", role: "team" } : { name: "Jake", role: "jake" };
  const partner = p.house === "partner";
  const houseNow = partner ? look.houses[1] : look.houses[0];
  const base = `/${p.look}`;
  const rows = useMemo(() => (p.rows === "500" ? lengthTest(500) : PROGRAMS), [p.rows]);
  const versions = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, 1])), [rows]);
  const words = settings.needs.words;
  const homeLabel = look.houses[0]?.label ?? "";

  const houses = look.houses.map((h) => ({ ...h, href: h.id === "partner" ? "?house=partner" : "?" }));
  const jump = PROGRAMS.map((r) => ({ label: r.title, hint: r.type, href: `${base}/happenings?record=${r.id}` }));

  const recordStates: Record<string, StateCardProps> = {
    loading: { kind: "loading", title: `Opening ${words.record}`, step: { label: "Back to the list", href: "?" } },
    error: {
      kind: "error",
      title: `This ${words.record} did not load`,
      body: <p>The connection dropped on the way. Nothing you typed is lost.</p>,
      step: { label: "Try again", onClick: () => router.refresh() },
    },
    notallowed: {
      kind: "notAllowed",
      title: `This ${words.record} is not yours to open`,
      body: <p>It belongs to a partner house. It is there; it is not shown to this role.</p>,
      step: { label: "Ask for access with Feedback", href: "?" },
    },
    stale: {
      kind: "stale",
      title: "Someone else saved the summary first",
      body: <p>Theirs is showing; your words are kept beside it.</p>,
      step: { label: "Put mine back", onClick: () => router.replace("?") },
    },
    empty: {
      kind: "empty",
      title: "Nothing open yet",
      body: <p>Pick one on the left, or press j and k to move through the list.</p>,
      step: { label: "Back to the list", href: "?" },
    },
  };
  const listStates: Record<string, StateCardProps> = {
    loading: { kind: "loading", title: `Loading ${words.records}`, step: { label: "Read how this works", href: `${base}/knowledge` } },
    empty: {
      kind: "empty",
      title: `No ${words.records} yet`,
      body: <p>When the first one is added it shows here, newest first.</p>,
      step: { label: "Read how this works", href: `${base}/knowledge` },
    },
    error: {
      kind: "error",
      title: `The ${words.records} did not load`,
      body: <p>The record store did not answer. Nothing typed is lost.</p>,
      step: { label: "Try again", onClick: () => router.refresh() },
    },
    notallowed: {
      kind: "notAllowed",
      title: `${words.records[0]?.toUpperCase()}${words.records.slice(1)} are not open to this role`,
      body: <p>They exist; this sign-in cannot see them.</p>,
      step: { label: "Ask for access with Feedback", href: "?" },
    },
  };

  let body: React.ReactNode = null;
  if (p.screen === "happenings") {
    const store = storeFor(p.look);
    body = (
      <ListAndRecord<Program>
        key={`${p.look}-${p.rows ?? ""}-${p.house ?? ""}`}
        screen="happenings"
        recordType="program"
        rows={rows}
        initialOpen={p.record}
        initialView={(p.view as ListView) ?? undefined}
        listState={p.list ? (listStates[p.list] ?? null) : null}
        recordState={p.state ? (recordStates[p.state] ?? null) : null}
        readOnly={
          partner
            ? {
                title: `Read only for ${houseNow?.label}`,
                body: `Joint programs only. Changes go through ${homeLabel}.`,
                step: { label: `Back to ${homeLabel}`, href: "?" },
              }
            : p.state === "readonly"
              ? {
                  title: "Read only for this role",
                  body: "You can read every program; changes go through the house.",
                  step: { label: "Back to the list", href: "?" },
                }
              : null
        }
        versions={versions}
        save={p.rows ? undefined : (id, patch, against) => store.save(id, against, patch, person.name)}
        onArchive={() => {}}
      />
    );
  } else if (p.screen === "queue") {
    body = (
      <QueueScreen
        items={QUEUE}
        canApprove={roles.can(person.role, "approve")}
        approver="Jake"
        decide={() => {}}
        initialOpen={p.record}
        note={SAMPLE_NOTE}
        recordHref={(r) => `${base}/happenings?record=${r.id}`}
      />
    );
  } else if (p.screen === "knowledge") {
    body = <KnowledgeScreen />;
  } else {
    const kinds: [StateKind, string, string, string][] = [
      ["loading", `Loading ${words.records}`, "", "Read how this works"],
      ["empty", "Nothing open yet", "Pick one on the left, or press j and k to move through the list.", `Open the first ${words.record}`],
      ["error", `The ${words.records} did not load`, "The record store did not answer. Nothing typed is lost.", "Try again"],
      [
        "readOnly",
        `Read only for ${look.houses[1]?.label}`,
        `Joint programs only. Changes go through ${homeLabel}.`,
        `Back to ${homeLabel}`,
      ],
      [
        "notAllowed",
        `This ${words.record} is not yours to open`,
        "It is there; it is not shown to this role.",
        "Ask for access with Feedback",
      ],
      ["stale", "Someone else saved the summary first", "Theirs is showing; your words are kept beside it.", "Put mine back"],
    ];
    body = (
      <div className="ok-page">
        <h1 className="ok-page-title">States</h1>
        <p className="ok-lead">Six cards a screen shows when something is not ready. Each says what happened and gives one next step.</p>
        <div className="demo-states">
          {kinds.map(([kind, title, text, step]) => (
            <StateCard
              key={kind}
              kind={kind}
              title={title}
              body={text ? <p>{text}</p> : undefined}
              step={{ label: step, href: `${base}/happenings` }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <OsShell
      settings={settings}
      current={p.screen}
      person={person}
      roles={roles}
      houses={houses}
      house={houseNow?.id}
      base={base}
      signOutHref="/signout"
      counts={{ happenings: rows.length, queue: QUEUE.length }}
      jump={jump}
      navigate={(href) => router.push(href)}
      onFeedback={() => new Promise((r) => setTimeout(r, 300))}
      Link={Link}
    >
      {body}
    </OsShell>
  );
}
