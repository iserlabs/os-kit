#!/usr/bin/env node
/**
 * os-kit: the kit's tool.
 *
 *   check [dir] [--public <dir>]   oskit.json against the allowance list and its limits, contrast per
 *                                  palette, self-hosted faces (files present), knowledge pages; prints
 *                                  every choice that differs from the default and where it came from
 *   allowances                     the allowance list as a table (allowance, limit, default)
 *   presets                        the named presets and what each is for
 *   fonts <public-dir>             copies the kit's self-hosted faces into <public-dir>/fonts
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { register } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const emitWarning = process.emitWarning;
process.emitWarning = (w, ...rest) => (String(w).includes("stripTypeScriptTypes") ? undefined : emitWarning.call(process, w, ...rest));
register("./hooks.mjs", import.meta.url);
const KIT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const S = await import("../src/settings/index.ts");

const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? undefined : argv[i + 1];
};
const positional = (n) => argv.filter((a, i) => !a.startsWith("--") && !argv[i - 1]?.startsWith("--"))[n];
const say = (s) => console.log(s);

function findPublic(dir) {
  let d = resolve(dir);
  for (let i = 0; i < 4; i++) {
    if (existsSync(join(d, "public"))) return join(d, "public");
    d = dirname(d);
  }
  return null;
}

function check(dir) {
  const file = join(dir, "oskit.json");
  if (!existsSync(file)) {
    say(`FAIL no oskit.json in ${dir}`);
    return 1;
  }
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    say(`FAIL oskit.json is not valid JSON: ${e.message}`);
    return 1;
  }
  const errs = S.checkSettings(raw);
  if (errs.length === 0) {
    const s = S.defineOsKit(raw);
    const pub = flag("public") ? resolve(flag("public")) : findPublic(dir);
    for (const [role, face] of Object.entries(s.look.fonts))
      for (const f of face.files) {
        if (!pub) errs.push(`look.fonts.${role}: no public folder found to hold ${f.src} (pass --public <dir>)`);
        else if (!existsSync(join(pub, f.src))) errs.push(`look.fonts.${role}: ${f.src} is not in ${pub} (run os-kit fonts ${pub})`);
      }
    if (errs.length === 0) {
      const d = S.drift(s);
      say(`os-kit check ${file}`);
      say(`  preset: ${s.preset ?? "none (the picked direction's defaults)"}`);
      say(d.length ? `  ${d.length} choice(s) differ from the default:` : "  every choice is the default");
      for (const x of d) say(`    ${x.key.padEnd(18)} ${x.value.padEnd(14)} from ${x.from}`);
      say("PASS");
      return 0;
    }
  }
  say(`os-kit check ${file}`);
  for (const e of errs) say(`FAIL ${e}`);
  return 1;
}

switch (cmd) {
  case "check":
    process.exit(check(positional(1) ?? "."));
    break;
  case "allowances":
    say("| Allowance | What it changes | Limit | Default |");
    say("|---|---|---|---|");
    for (const a of S.ALLOWANCE_TABLE) say(`| ${a.key} | ${a.what} | ${a.limit} | ${a.default} |`);
    break;
  case "presets":
    for (const [k, p] of Object.entries(S.PRESETS)) say(`${k.padEnd(12)} ${p.label}: ${p.for}`);
    break;
  case "fonts": {
    const to = positional(1);
    if (!to) {
      say("usage: os-kit fonts <public-dir>");
      process.exit(2);
    }
    mkdirSync(join(to, "fonts"), { recursive: true });
    for (const f of readdirSync(join(KIT, "fonts"))) copyFileSync(join(KIT, "fonts", f), join(to, "fonts", f));
    say(`copied the kit's faces into ${join(to, "fonts")}`);
    break;
  }
  default:
    say("os-kit check [dir] | allowances | presets | fonts <public-dir>");
    process.exit(cmd ? 2 : 0);
}
