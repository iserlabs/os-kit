import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allowancesMarkdown, presetsMarkdown } from "./tables";

const README = readFileSync(join(import.meta.dirname, "../../README.md"), "utf8");

describe("the README holds the tables the code prints", () => {
  it("allowance table", () => expect(README).toContain(allowancesMarkdown()));
  it("preset table", () => expect(README).toContain(presetsMarkdown()));
});
