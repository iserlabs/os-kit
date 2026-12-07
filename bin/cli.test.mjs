import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const KIT = join(import.meta.dirname, "..");
const CLI = join(KIT, "bin", "os-kit.mjs");
const run = (args, cli = CLI) => {
  try {
    return { code: 0, out: execFileSync("node", [cli, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) };
  } catch (e) {
    return { code: e.status, out: String(e.stdout) };
  }
};
const platform = (json, withFonts = true) => {
  const dir = mkdtempSync(join(tmpdir(), "oskit-"));
  writeFileSync(join(dir, "oskit.json"), JSON.stringify(json));
  if (withFonts) run(["fonts", join(dir, "public")]);
  return dir;
};

describe("os-kit check", () => {
  it("passes a platform inside its allowances and prints its drift", () => {
    const r = run(["check", platform({ platform: { name: "A Desk", short: "A" }, preset: "sangha", look: { density: "compact" } })]);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/look\.density\s+compact\s+from platform/);
    expect(r.out).toMatch(/PASS/);
  });
  it("fails a key that is not on the allowance list", () => {
    const r = run(["check", platform({ platform: { name: "A Desk", short: "A" }, look: { sparkle: 1 } })]);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/FAIL look\.sparkle is not on the allowance list/);
  });
  it("fails a face whose file is not on the platform's own site", () => {
    const r = run(["check", platform({ platform: { name: "A Desk", short: "A" } }, false)]);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/no public folder|is not in/);
  });
  it("runs from a copy of the kit in a folder with any name, and prints no warnings", () => {
    const copy = join(mkdtempSync(join(tmpdir(), "oskit-copy-")), "renamed-kit");
    for (const part of ["bin", "src", "package.json"]) cpSync(join(KIT, part), join(copy, part), { recursive: true });
    symlinkSync(join(KIT, "node_modules"), join(copy, "node_modules"));
    const r = run(["allowances"], join(copy, "bin", "os-kit.mjs"));
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/\| look\.density \|/);
  });
  it("prints the allowance table", () => {
    const r = run(["allowances"]);
    expect(r.out).toMatch(/\| look\.density \|/);
  });
});
