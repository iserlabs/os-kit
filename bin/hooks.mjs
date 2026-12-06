// Lets the CLI load the kit's TypeScript source on Node 24 (types stripped natively), the same way
// site-kit's CLI does: extensionless relative imports resolve to .ts or /index.ts, JSON imports as JSON.
// web-kit (a dependency, also TypeScript source) is stripped the same way.
import { existsSync, readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";

// The type-stripping warning is expected here; keep the tool's output to its own lines.
const emitWarning = process.emitWarning;
process.emitWarning = (w, ...rest) => (String(w).includes("stripTypeScriptTypes") ? undefined : emitWarning.call(process, w, ...rest));

const OURS = (u) => u.includes("/os-kit/") || u.includes("/@iserlabs/web-kit/") || u.includes("/web-kit/src/");

export async function resolve(specifier, context, next) {
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL && OURS(context.parentURL)) {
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
  if (url.startsWith("file:") && url.endsWith(".ts") && OURS(url)) {
    const source = stripTypeScriptTypes(readFileSync(fileURLToPath(url), "utf8"), { mode: "strip" });
    return { format: "module", source, shortCircuit: true };
  }
  return next(url, context);
}
