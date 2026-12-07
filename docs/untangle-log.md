# os-kit untangle: decision log (2026-12-06)

Branch `untangle/2026-11` from origin/main 56436e2. Full problem list with file:line: `docs/untangle-problems.md`.
House rules: behavior stays the same (bugs excepted), comments that restate code go, every test is kept (a test
moves or changes only when the code it covers moves), no AI traces in commits. No Desk adopts the kit yet, so the
public API may change; the version becomes 0.2.0.
Behavior proof: `../snapshot.sh before|after os` (tests, typecheck, `check:demo` on all 3 looks, `allowances`,
`presets`, CSS hash), lint, and the demo built and screenshotted at phone and desktop before and after.
The CSS stays visually identical: os-kit.css changes only where a rule is dead or a value moves to a variable.

## Fixes, each above the problems it solves

- **O1. The kit knows its own files by its own root.** `bin/hooks.mjs` gates on the kit root from `import.meta.url`
  (plus the installed web-kit folder), one warning filter in the hook only. Export a `./register` like site-kit so
  a Desk build script can import the kit's TypeScript.
  - hooks.mjs:12 `/os-kit/` folder gate (crash in any other folder); warning filter typed twice; no register export
- **O2. Each look choice, palette key and word is listed once.** One table per choice (name -> values) in
  allowances.ts; the TS unions derive from it; `checkSettings` loops over it; the palette key list, the CSS variable
  name (`cssVar(key)`, one stated rule), the default colors, the contrast pairs and the words all key off one list.
  The README allowance table and preset table are printed by `os-kit allowances --markdown` / `presets --markdown`
  and a test fails when README differs. Limit strings are built from the constants ("4/6px" from RADIUS etc.).
  - look choices named four times; palette token in seven places; words in five; README numbers typed by hand
    ("16 named tokens" already wrong); preset `for:` sentences restating values; PARTS listed three times
- **O3. Breakpoints and timings are named once.** `BREAKPOINTS` (phone 759, tablet 1099) and the timing constants
  live in settings; JS uses them (matchMedia, no `offsetParent` sniffing); CSS keeps literal media queries and one
  test checks every `@media` width in os-kit.css against `BREAKPOINTS`. Screen prose ("six seconds", "0.8 seconds")
  is built from the constants. The 13px text floor is one constant.
  - 759/1099 in four files; rail-vs-sheet detection by layout side effect; time prose in seven places
- **O4. DOM contracts are named constants, not strings two files happen to agree on.** One `dom.ts`: element ids,
  data attributes, class hooks used across components; the knowledge note is found through context, not a global
  id. Reserved screen ids (`queue`, `knowledge`) are one constant used by the check, the shell, knowledge and the
  queue. URL parameter names (`record`, `view`) are exported constants and ListAndRecord reads `view` back.
  The rail-collapsed storage key is scoped to the platform id.
  - `ok-know` id in three files; `data-ok-edit`; `closest(".ok-rail, ...")`; reserved ids special-cased by name;
    `?view=` written never read; storage key shared across platforms
- **O5. One key map.** core/keys.ts owns every shortcut and its words; the shell, knowledge and demo text derive
  from it; one `isField`.
  - keys described five times, implemented twice with two different field tests
- **O6. One clock.** The platform time zone (one default, in settings) reaches every time on screen through context:
  queue, "Saved at", "saved theirs at". (Bug: README promises it; only the queue did it.)
- **O7. One version.** The settings default `kit` is the installed package version (read once, like site-kit);
  `os-kit check` prints when a platform's `kit` differs from the installed kit.
  - "0.1.0" hard-coded vs package 0.1.1; `kit` never compared
- **O8. Every part switch works.** `parts.undoStrip: false` removes the strip and the hold (actions apply at once).
  PARTS derive from the types/defaults list.
  - undoStrip switch does nothing (bug); PARTS repeated
- **O9. The approval queue is safe with a real database.** `QueueStore` is async throughout (`get`, `list`) and has a
  required atomic `claim(id, from, to)` (compare-and-set); the memory store implements it atomically; `decide`
  claims before delivering, so two approvers tapping Yes deliver once (test it with a store whose writes are slow).
  Outlets must be named (no order-based default). `request`/`decide` seal the outlet list on first use. The blind
  retry goes (a failed update after delivery is reported, not retried silently). `ALLOWED_OPTIONS` derives from one
  list.
  - sync get/list; no atomic claim (double send/pay); outlet name from declaration order; seal by convention;
    `try{update}catch{update}`; options set repeats the type
- **O10. ListAndRecord is general; the queue composes it.** Queue-only and demo-only props leave ListAndRecord (the
  queue passes its row and record renderers through one general slot, or wraps the pane); `Request` reads context;
  the record footer (knowledge note) is decided in one place; `Row`/`SaveFn` declared once and AutosaveField can be
  used standalone (it creates its own known-versions when none is given).
  - 17 props, a third only for QueueScreen; one-caller props; KnowledgeNote decided twice; two `Row` types
- **O11. One "who may" answer.** A `can(person, action)` from roles is used by the shell (screen gating) and the
  queue (approve), replacing `canApprove`. `os-kit check` refuses screens that touch money or logins when the
  platform declares no roles (today everyone sees them).
  - shell gating only when roles AND person.role given; queue `canApprove` second source
- **O12. Surplus goes.** `RoleDef.scope`, `focusSearch`, `UndoStrip`'s ignored return, context `words` twin,
  `--ok-dur-exit`/`--ok-ease-in`, `data-ok-density|radius|theme` (unless CSS reads them), class names with no rule,
  `defineFeatures` and `Feature.touches` if unused, `groupOf={undefined}`, the never-failing motion check, the
  tracked demo/public/fonts copy (the demo runs `os-kit fonts` instead), `export *` replaced by explicit public lists
  (root export includes react or is removed: one path per module). settings no longer imports web-kit at runtime: the
  three motion numbers live in settings and one test compares them with web-kit. Empty `onKeyDown` handlers get a
  lint-ignore with the reason instead. `findPublic`'s magic 4 becomes "walk up to the package root".
- **O13. Bugs fixed on the way.** `link` fields render only `https:`, `http:`, `mailto:` or relative URLs; public
  AutosaveField catches a failed save and retries/flags it; `dayParts`/`formatTime` reject impossible dates/times;
  font `src` and `family` are checked for quotes and parentheses before going into `@font-face`; testing/ helpers get
  tests (README tells every Desk to use them).

## Done (2026-12-06, version 0.2.0)

| Fix | Status | Done differently, and why |
|---|---|---|
| O1 | done | Hooks no longer gate on web-kit at all; the CLI also works in a folder of any name (a `./register` export was added). The `--markdown` flags were dropped: `allowances` and `presets` always print the README tables. |
| O2 | done | Types, check, CSS variable names and README tables derive from `allowances.ts` and `palette.ts`. Settings keeps `export *` from its own files; the other packages use explicit export lists. An unknown preset now throws. |
| O3 | done | `BREAKPOINTS` and the timings live in settings; a test keeps the two CSS @media widths equal. The three motion numbers are copied from web-kit with a test that they match (Node cannot strip types inside node_modules). |
| O4 | done | `dom.ts` and `media.ts`. |
| O5 | done | One key table in `core/keys.ts`. |
| O6 | done | The platform time zone flows through context to every time. |
| O7 | done | `KIT_VERSION` is read from package.json; `os-kit check` says when oskit.json and the installed kit differ. |
| O8 | done | `parts.undoStrip: false` works. |
| O9 | done | Async `QueueStore` with `claim`; a double approve with a slow store delivers once (test). |
| O10 | done | `custom` slot on ListAndRecord. `?view=` is applied after hydration. |
| O11 | done | One `can(act)` from the role file. Only the roles-for-touches rule was added; the empty-roles approver rule was not extended. |
| O12 | done | Surplus removed, including unused exports, type aliases, `motionMs`, the "check" icon, `touches` and `defineFeatures`. |
| O13 | done | Link scheme limit, AutosaveField failed save, `dayParts` invalid input, testing helpers: each has a test. |

One look change: the smallest text in `.ok-kind` now reads the 13px floor variable (same size as before).

## Measured

| | Before | After |
|---|---|---|
| Code files (`git ls-files`, ts, tsx, mjs, js, py, swift, css, sh) | 50 | 58 |
| Code lines | 6,722 | 7,110 (5,739 code, 1,371 tests) |
| Tests | 79 | 103 |

More files and lines, fewer ideas: the growth is new test files (readme, format, testing, CLI folder-name), the `dom.ts`, `media.ts`, `palette.ts`, `tables.ts` and `register.mjs` homes, and the tests the log asked for. The kit has no duplicate tables left to drift.

Duplicate copies removed: the demo font copy (now copied by `check:demo`, not tracked), the kebab-case, focus-fallback, in-field, warning-filter, version and word-list duplicates, the Row and SaveFn type copies, the README tables (printed from the code and tested).

Special cases left, each with why:

- The knowledge-note no-op stays: a feature without a note is a build problem, not a runtime case.
- The three copied motion numbers stay: Node cannot strip types in node_modules; a test compares them with web-kit.
- The CSS @media widths repeat the breakpoints: CSS cannot read TypeScript; a test keeps them equal.
- Settings still uses `export *`: its files are the one public list.

Checks: 103 tests, typecheck 0 errors, lint clean, `check:demo` pass. Screenshots (30 each, 390 and 1440, three looks) differ only by 5 to 30 pixels in five 1440 shots, the caret and textarea noise seen between two runs of the same build. The snapshot diff shows only: the density wording, 17 named color tokens (the focus ring), the roles limit text, the preset table now printed as markdown, the copied-fonts line, and 24 more tests.

## Fresh review follow-up (2026-12-06)

Each item has a test; the files are in the commits after `8959030`.

| # | Problem | What was done |
|---|---|---|
| 1 | With no `roles` prop, money and logins screens showed to everyone while every action was refused | The shell builds roles from `needs.roles` itself; the `roles` prop only overrides. With no roles declared at all, screens that touch money or logins stay hidden. The demo no longer builds roles. |
| 2 | A payment could be seen and approved by a role without money | `decide` refuses any decision on a payment unless the role has money; `waiting(person)` and `needsAttention(person)` leave payments out for such a role, and the queue screen does too. |
| 3 | Items stuck in "sending" or "failed" were invisible | `needsAttention()` lists them; the queue screen shows them under "Needs a look" with their status in plain words and no Yes. They are never sent again by themselves. |
| 4 | A failed "failed" write lost the delivery error | The thrown error carries both messages, and the delivery error as its `cause`. |
| 5 | Default ids could collide across instances | `crypto.randomUUID()`. |
| 6 | A field used alone never advanced its version | `send()` raises the known version (and adopts the real one after a clash); the list's wrapper uses the version passed in, never lower than the newest it knows. |
| 7 | Knowledge listed screens a person may not see | Filtered with the same `sees` the menu uses (now on the context). |
| 8 | Unmount ran waiting commits silently | Chosen: cancel the window and put it back; the decision is not made. A waiting Yes stays waiting in the queue, an Archive puts its row back. Nothing moves money without its six seconds, and the list still shows what was not decided. The other choice (run on next mount) would have needed storage that outlives the page and could pay later, unseen. |
| 9 | No or Send back on an item no longer waiting did nothing visible | `decide` already returned the real status; the screen now says "it was no longer waiting: it is sent" (or that a Yes did not go out and is under Needs a look). The platform's `decide` must return what the queue returned. |
| 10 | Queue help said Yes, Not like this, No | Built from `needs.words`. |
| 11 | Browser code imported the validator for `palettesShown` | Moved into `palette.ts`. |
| 12 | Rail links of any scheme could be rendered | The shell drops any link that is not `/path` or `https://`; `defineOsKit` throws on one, and `os-kit check` names it first. A `//host` link is refused too. |

Not changed: the queue's own menu entry and its count still show to every role (a role that cannot approve may read what is waiting); the count comes from the platform, which should ask `waiting(person)`.
