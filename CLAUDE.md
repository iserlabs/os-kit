# os-kit: repo facts

- The shared kit for every signed-in web platform (Desks and ops apps). Direction: board d2 "Rail and record" (Jake 2026-12-06). Rulings: memory `kit-rulings-web-platforms-2026-12-06`.
- Platforms fetch it like web-kit: `github:iserlabs/os-kit#vX.Y.Z`, TypeScript source, listed in `transpilePackages`.
- One `oskit.json` per platform; every allowed change and its limit is in `src/settings/allowances.ts` (README table mirrors it). Adding an allowance = a new tag and a README row.
- `pnpm test`, `pnpm typecheck`, `pnpm lint` green before a tag. Tags are immutable; a fix is a new tag.
- Depends on web-kit pinned to a commit (no web-kit tag carried `motion/tokens.ts` on 2026-12-06).
- No Desk adopts the kit without Jake's word. Do not edit any Desk repo or Xenia OS from here.
- Code only: no client personal data, codes or secrets. No AI co-author lines in commits.
- Demo: `demo/` (Next.js, port 4410). Polish shots: ~/Claude/_reports/os-kit-polish-2026-12-06/.
