import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { defineOsKit } from "../settings";
import { expectEveryFeatureHasKnowledge, expectNoDirectOutwardCalls, expectSettingsPass, findDirectOutwardCalls } from "./index";

const base = { platform: { name: "A Desk", short: "A" } };

describe("testing helpers a platform builds its ship gate on", () => {
  it("expectSettingsPass passes a good oskit.json and names what is wrong in a bad one", () => {
    expect(() => expectSettingsPass(base)).not.toThrow();
    expect(() => expectSettingsPass({ ...base, look: { glow: true } })).toThrow(/look\.glow is not on the allowance list/);
  });

  it("expectEveryFeatureHasKnowledge fails a feature with no page and counts the screens in settings", () => {
    const good = { id: "rooms", title: "Rooms", knowledge: ["Each row is one room.", "Tap a row to open it."] };
    expect(() => expectEveryFeatureHasKnowledge([good])).not.toThrow();
    expect(() => expectEveryFeatureHasKnowledge([good, { id: "doors", title: "Doors", knowledge: [] }])).toThrow(/doors/);
    const settings = defineOsKit({
      ...base,
      needs: { screens: [{ id: "keys", label: "Keys", path: "/keys", knowledge: ["One."] }] },
    });
    expect(() => expectEveryFeatureHasKnowledge([good], settings)).toThrow(/keys/);
  });

  describe("raw senders stay in the one file that hands them to the queue", () => {
    const sender = "mailer.deliver";
    const root = mkdtempSync(join(tmpdir(), "oskit-src-"));
    mkdirSync(join(root, "lib"));
    writeFileSync(join(root, "lib", "outlets.ts"), `await ${sender}(x);\n`);
    writeFileSync(join(root, "lib", "page.ts"), `const a = 1;\nawait ${sender}(y);\n`);
    writeFileSync(join(root, "lib", "page.test.ts"), `${sender}(z);\n`);
    const senders = [/mailer\.deliver/];
    const rel = (f: string) => join(root, f);

    it("finds a call outside the allowed file, with its line, and ignores tests", () => {
      const hits = findDirectOutwardCalls({ root, senders, allow: [rel("lib/outlets.ts")] });
      expect(hits).toHaveLength(1);
      expect(hits[0]).toMatch(/page\.ts:2: await mailer\.deliver\(y\);/);
    });

    it("expectNoDirectOutwardCalls throws on a stray call and passes when every sender is allowed", () => {
      expect(() => expectNoDirectOutwardCalls({ root, senders, allow: [rel("lib/outlets.ts")] })).toThrow(/skips the approval queue/);
      expect(() => expectNoDirectOutwardCalls({ root, senders, allow: [rel("lib/outlets.ts"), rel("lib/page.ts")] })).not.toThrow();
    });
  });
});
