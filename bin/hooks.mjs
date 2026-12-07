// Lets Node load the kit's TypeScript source (types stripped natively, Node 24): extensionless relative
// imports resolve to .ts or /index.ts, JSON imports as JSON. Node refuses to strip types inside
// node_modules, which is where a platform installs the kit, so the kit's own files are stripped here.
import { existsSync, readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";

// This hook runs in its own thread, so the filter lives here and nowhere else.
const emitWarning = process.emitWarning;
process.emitWarning = (w, ...rest) => (String(w).includes("stripTypeScriptTypes") ? undefined : emitWarning.call(process, w, ...rest));

/** The kit's own folder, whatever it is called and wherever it is cloned or installed. */
const KIT_ROOT = new URL("../", import.meta.url).href;
const ours = (url) => url.startsWith(KIT_ROOT);

export async function resolve(specifier, context, next) {
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL && ours(context.parentURL)) {
    if (specifier.endsWith(".json")) {
      const r = await next(specifier, context);
      return { ...r, importAttributes: { type: "json" } };
    }
    if (!/\.[cm]?[jt]sx?$/.test(specifier)) {
      for (const ext of [".ts", "/index.ts"]) {
        const url = new URL(specifier + ext, context.parentURL);
        if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
      }
    }
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (url.endsWith(".ts") && ours(url)) {
    const source = stripTypeScriptTypes(readFileSync(fileURLToPath(url), "utf8"), { mode: "strip" });
    return { format: "module", source, shortCircuit: true };
  }
  return next(url, context);
}
