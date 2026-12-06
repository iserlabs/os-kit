import { ALLOWANCES } from "../settings/allowances";

/**
 * Every feature registers one plain-words page (Jake, 6 December 2026). `knowledgeProblems` names
 * each feature that has none, or one too thin or too technical to help; the testing helper turns
 * that into a failing build.
 */
export type Feature = {
  id: string;
  title: string;
  /** 2 to 8 short lines, in the words the people who use it would say. */
  knowledge: string[];
  touches?: ("money" | "logins")[];
};

export function defineFeatures(list: Feature[]): readonly Feature[] {
  return Object.freeze(list.map((f) => Object.freeze({ ...f })));
}

const JARGON =
  /\b(api|endpoint|payload|schema|config|toggle|boolean|null|async|webhook|cache|deploy|repo|crud|modal|json|token|backend|frontend|database)\b/i;

export function knowledgeProblems(features: readonly Feature[]): string[] {
  const { min, max, lineMax } = ALLOWANCES.knowledgeLines;
  const out: string[] = [];
  for (const f of features) {
    const k = (f as Partial<Feature>).knowledge;
    if (!Array.isArray(k) || k.length === 0) {
      out.push(`${f.id}: has no plain-words page`);
      continue;
    }
    if (k.length < min || k.length > max) out.push(`${f.id}: its page has ${k.length} lines; give ${min} to ${max}`);
    for (const line of k) {
      if (typeof line !== "string" || !line.trim()) out.push(`${f.id}: a line is empty`);
      else if (line.length > lineMax) out.push(`${f.id}: a line runs past ${lineMax} characters`);
      else {
        const j = JARGON.exec(line);
        if (j) out.push(`${f.id}: "${j[0]}" is not a plain word; say what it does`);
      }
    }
  }
  return out;
}
