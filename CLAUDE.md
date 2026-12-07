# os-kit: repo facts

- The shared kit for every signed-in web platform (Desks and ops apps). Direction: board d2 "Rail and record" (Jake 2026-12-06). Rulings: memory `kit-rulings-web-platforms-2026-12-06`.
- Platforms fetch it like web-kit: `github:iserlabs/os-kit#vX.Y.Z`, TypeScript source, listed in `transpilePackages`.
- One `oskit.json` per platform; every allowed change and its limit is in `src/settings/allowances.ts` (the README tables are printed from it). Adding an allowance = a new tag and a README row.
- `pnpm test`, `pnpm typecheck`, `pnpm lint` green before a tag. Tags are immutable; a fix is a new tag.
- Depends on web-kit pinned to a commit (no web-kit tag carried `motion/tokens.ts` on 2026-12-06).
- No Desk adopts the kit without Jake's word. Do not edit any Desk repo or Xenia OS from here.
- Code only: no client personal data, codes or secrets. No AI co-author lines in commits.
- Demo: `demo/` (Next.js, port 4410; `pnpm build` copies the fonts with `os-kit fonts`, they are not tracked). Polish shots: ~/Claude/_reports/os-kit-polish-2026-12-06/.
- A choice, palette token, word or part is added in one place: the tables in `allowances.ts` / `palette.ts` (types, check, CSS variable names and README numbers derive from them). The README's allowance and preset tables are printed by `os-kit allowances` / `os-kit presets`; a test fails when they differ.
- Breakpoints (`BREAKPOINTS`), timings and the text floor are constants in `allowances.ts`; `os-kit.css` repeats the two @media widths and a test keeps them equal.
- Version: `package.json` is the one place; settings read it for `kit`. Version 0.2.0 changed the public API (no root export, `outlet(kind, name, deliver)`, async `QueueStore` with `claim`, `QueueScreen` without `canApprove`).
- Commands that run `pnpm test|build|typecheck|lint` are placed by the router (often on the box); run the demo build locally with `node demo/node_modules/next/dist/bin/next build` when the screenshots need it.
- The shell builds roles from `needs.roles` (one source); a `roles` prop only overrides. A payment needs the `money` permission to be seen or decided. Rail links are `/path` or `https://` only (settings and shell both refuse the rest).
