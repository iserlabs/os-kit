import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkSettings } from "./index";

describe("the demo's three looks pass their own check", () => {
  it.each(["90n", "bodhicitta", "back-office"])("%s", (look) => {
    const raw = JSON.parse(readFileSync(join(import.meta.dirname, "../../demo/looks", look, "oskit.json"), "utf8"));
    expect(checkSettings(raw)).toEqual([]);
  });
});
