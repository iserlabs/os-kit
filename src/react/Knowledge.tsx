"use client";

import type { Ref } from "react";
import { keyWords } from "../core/keys";
import type { Feature } from "../core/knowledge";
import { QUEUE_ID, spoken, UNDO_MS } from "../settings/allowances";
import type { Screen, Words } from "../settings/types";
import { useOsKit } from "./context";

/** The screen's own plain-words page, folded at the foot of its record. The list holds the ref, so a card's "Read how this works" can open it. */
export function KnowledgeNote({ page, ref }: { page: Pick<Screen, "label" | "knowledge">; ref?: Ref<HTMLDetailsElement> }) {
  return (
    <details className="ok-know" ref={ref}>
      <summary>How {page.label} works, in plain words</summary>
      <ol>
        {page.knowledge.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ol>
    </details>
  );
}

/** The kit's own features, each with its page. Platforms add theirs through oskit.json screens. */
export function kitFeatures(words: Pick<Words, "queue" | "feedback" | "search" | "undo" | "approve" | "sendBack" | "decline">): Feature[] {
  return [
    {
      id: QUEUE_ID,
      title: words.queue,
      knowledge: [
        "Every message and every payment stops here before it goes anywhere.",
        `Nothing goes out until the person who approves taps ${words.approve}, whatever the size.`,
        `${words.sendBack} sends it back with a note saying what to change.`,
        `${words.decline} drops it. The record keeps a line saying who decided and when.`,
        `After ${words.approve} you have ${spoken(UNDO_MS)} to tap ${words.undo} before it goes.`,
      ],
    },
    {
      id: "saving",
      title: "Saving and undo",
      knowledge: [
        "A change saves by itself a moment after you stop typing.",
        "The line under the box says when it last saved.",
        "If someone else saved first, theirs shows and yours is kept beside it, with one button to put yours back.",
        `Archiving shows ${words.undo} for ${spoken(UNDO_MS)}. It waits while your pointer is on it.`,
      ],
    },
    {
      id: "moving",
      title: "Moving around",
      knowledge: [
        "The open record sits beside the list; the list keeps its place.",
        `Press ${keyWords("next")} for the next one, ${keyWords("prev")} for the one before.`,
        `Press ${keyWords("search")} to ${words.search.toLowerCase()} from anywhere.`,
        "The address in the browser holds the open record, so you can send someone a link to it.",
      ],
    },
    {
      id: "feedback",
      title: words.feedback,
      knowledge: [
        `The ${words.feedback} button is on every screen.`,
        "Say what is wrong or missing in your own words; it goes on the list with the screen's address.",
      ],
    },
  ];
}

/** The Knowledge screen: every feature's plain-words page in one place. */
export function KnowledgeScreen({ extra = [] }: { extra?: Feature[] }) {
  const { settings, sees } = useOsKit();
  const words = settings.needs.words;
  const own: Feature[] = settings.needs.screens.filter(sees).map((s) => ({ id: s.id, title: s.label, knowledge: s.knowledge }));
  const all = [...own, ...kitFeatures(words).filter((f) => f.id !== QUEUE_ID || settings.needs.parts.approvalQueue), ...extra];
  return (
    <div className="ok-page">
      <h1 className="ok-page-title">{words.knowledge}</h1>
      <p className="ok-lead">Every part of {settings.platform.name}, in plain words. One page per part.</p>
      <div className="ok-know-grid">
        {all.map((f) => (
          <section key={f.id} className="ok-know-card" aria-labelledby={`ok-k-${f.id}`}>
            <h2 id={`ok-k-${f.id}`}>{f.title}</h2>
            <ol>
              {f.knowledge.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
