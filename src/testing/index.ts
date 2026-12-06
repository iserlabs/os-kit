import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { type Feature, knowledgeProblems } from "../core/knowledge";
import { checkSettings } from "../settings";
import type { OsKitSettings } from "../settings/types";

/**
 * Helpers a platform calls from its own test suite, so its build fails when a kit rule is broken.
 *
 *   import { expectEveryFeatureHasKnowledge, expectNoDirectOutwardCalls, expectSettingsPass } from "@iserlabs/os-kit/testing";
 */

/** Fails when any feature has no plain-words page, or one too thin or too technical. */
export function expectEveryFeatureHasKnowledge(features: readonly Feature[], settings?: OsKitSettings): void {
  const all: Feature[] = [...features];
  if (settings)
    for (const s of settings.needs.screens)
      if (!all.some((f) => f.id === s.id)) all.push({ id: s.id, title: s.label, knowledge: s.knowledge });
  const p = knowledgeProblems(all);
  if (p.length) throw new Error(`Every feature needs a plain-words page:\n- ${p.join("\n- ")}`);
}

/** Fails when oskit.json uses anything not on the allowance list, or past its limit. */
export function expectSettingsPass(raw: unknown): void {
  const p = checkSettings(raw);
  if (p.length) throw new Error(`oskit.json does not pass:\n- ${p.join("\n- ")}`);
}

const CODE = /\.(m?[jt]sx?)$/;
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (CODE.test(name) && !/\.test\.[jt]sx?$/.test(name)) out.push(p);
  }
  return out;
}

/**
 * Every place a raw sender (the thing that really emails, texts or pays) is called outside the one
 * file that hands it to the approval queue. A platform lists its raw senders once:
 *
 *   findDirectOutwardCalls({ root: "src", senders: [/resend\.emails\.send/, /stripe\.refunds\.create/], allow: ["src/lib/outlets.ts"] })
 */
export function findDirectOutwardCalls(o: { root: string; senders: (string | RegExp)[]; allow: string[] }): string[] {
  const allow = new Set(o.allow.map((a) => a.replace(/^\.\//, "")));
  const hits: string[] = [];
  for (const file of walk(o.root)) {
    const rel = relative(process.cwd(), file);
    if (allow.has(rel) || [...allow].some((a) => file.endsWith(a))) continue;
    const lines = readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      for (const s of o.senders) {
        const hit = typeof s === "string" ? line.includes(s) : s.test(line);
        if (hit) hits.push(`${rel}:${i + 1}: ${line.trim()}`);
      }
    });
  }
  return hits;
}

export function expectNoDirectOutwardCalls(o: { root: string; senders: (string | RegExp)[]; allow: string[] }): void {
  const hits = findDirectOutwardCalls(o);
  if (hits.length) throw new Error(`A send or payment skips the approval queue:\n- ${hits.join("\n- ")}`);
}
