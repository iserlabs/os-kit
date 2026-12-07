# @iserlabs/os-kit

The shared kit for every signed-in web platform: client Desks (90 North, PLFA, Bodhicitta, the
others) and ops apps. It is the direction Jake picked on 6 December 2026, **Rail and record**:
a left menu, the list and the open record side by side, "3 of 9" with up and down arrows, every
state a card with one next step, motion at 200 ms. Each platform keeps its own colors and faces,
and adapts the look and the parts to its client inside written limits (the allowances below).

Nothing here is adopted by a Desk yet. A Desk moves onto the kit only on Jake's word.

## What it holds

| Part | What it does | Where |
|---|---|---|
| Shell | Left menu with the platform's screens, house drop-down, Search or jump (/ or Command K), Feedback on every screen, footer with the person, Sign out and version. On a tablet or phone the menu becomes a top bar and a sheet. | `OsShell` |
| List and record | The open record beside the list; "3 of 9" with up and down arrows and j/k keys; the address holds the open record (`?record=`); the list keeps its scroll, search and filters; on a phone the record opens over the list and Back closes it. | `ListAndRecord` |
| States | Loading, empty, error, read only, not allowed and "someone else saved first": each a card with exactly one next step (the type requires the step). | `StateCard` |
| Undo strip | Six seconds for deletes, moves, text saves and anything that waits. Each change keeps its own six seconds; the strip pauses while the pointer or focus is on it. If the change fails when it runs, it comes back and the strip says it did not go through. Closing the tab while one waits asks first. | `useUndoHost`, built into the shell |
| Autosave | Saves 0.8 s after typing stops, against the version the screen last saw; a stale save is refused by the store and shown, with theirs showing and yours kept (the Bodhicitta planner pattern). | `AutosaveField`, `createVersionedStore`, `createKnownVersions` |
| Approval queue | Every send and every payment waits for a tap, any size. The deliver function goes in and only `request()` comes out; it runs from one place, an approver's Yes, after six seconds of Undo. No threshold option exists. | `createApprovalQueue`, `QueueScreen` |
| Knowledge | Every feature has a plain-words page; the Knowledge screen lists them all; each record carries its screen's page. | `KnowledgeScreen`, `KnowledgeNote`, `knowledgeProblems` |
| Roles | One place a role is decided (the PLFA `lib/roles.ts` pattern). Everyone sees a new feature from day one unless it touches money or logins. | `defineRoles` |
| Motion | 150 to 250 ms from web-kit's motion tokens; reduced motion stops everything. | `look.ts`, `os-kit.css` |

It reuses web-kit's desk helpers rather than copying them: `desk/list-search` (search, the
first-25 cap and its plain-words count, the open row pinned), `desk/unsaved` (one registry asks
before leaving with unsaved work) and `motion/tokens` (the easing curve; the 150, 200 and 250 ms band is copied into the settings and a test keeps it equal to web-kit's).

## Use it on a platform

```
pnpm add github:iserlabs/os-kit#v0.2.0
```

1) List it in `transpilePackages` (`@iserlabs/os-kit`, `@iserlabs/web-kit`) in `next.config`.
2) Import the stylesheet once: `import "@iserlabs/os-kit/os-kit.css"`.
3) Copy the kit's faces to the site: `pnpm exec os-kit fonts public` (self-hosted, never a font service).
4) Write `oskit.json` at the platform's root (see below) and load it with `defineOsKit`.
5) Wrap each signed-in screen in `OsShell` (it reads the roles from `oskit.json`, `needs.roles`, so the menu, Knowledge and every button agree on who may do what; a `roles` prop only overrides them); use `ListAndRecord`, `QueueScreen`, `KnowledgeScreen`. Mount the kit's two own screens at `<base>/queue` and `<base>/knowledge`; those two ids belong to the kit. Import from `@iserlabs/os-kit/react`, `/core`, `/settings` and `/testing`; there is no root import. A build script that needs the kit's TypeScript runs with `node --import @iserlabs/os-kit/register`.
6) Declare every raw sender once, at start-up, with `queue.outlet(kind, name, deliver)`. The name is stored on every waiting item, so it never changes. The first request or decision closes the list. The queue's store must be async-safe and implement `claim` (a compare-and-set), which is what lets two approvers tap Yes together and deliver once. Ask `queue.waiting(person)` and `queue.needsAttention(person)` for the screen: payments are left out for a role without money, and items stuck while sending or failed are listed (never sent again by themselves) under "Needs a look". A Yes whose six seconds have not passed when the shell goes away is not made; it stays waiting.
7) In the platform's tests:

```ts
import { expectEveryFeatureHasKnowledge, expectNoDirectOutwardCalls, expectSettingsPass } from "@iserlabs/os-kit/testing";
expectSettingsPass(oskitJson);
expectEveryFeatureHasKnowledge(features, settings);
expectNoDirectOutwardCalls({ root: "src", senders: [/resend\.emails\.send/, /stripe\.refunds\.create/], allow: ["src/lib/outlets.ts"] });
```

8) Run `pnpm exec os-kit check .` before every ship; it fails on anything outside the allowances.

## oskit.json

```json
{
  "kit": "0.2.0",
  "platform": { "name": "Bodhicitta OS", "short": "Bodhicitta", "timeZone": "America/New_York" },
  "preset": "sangha",
  "look": { "colors": { "accent": "#6e2a28", "onAccent": "#fffdf8" } },
  "needs": {
    "outward": ["send"],
    "words": { "record": "program", "queue": "Waiting for a yes" },
    "screens": [{ "id": "happenings", "label": "Programs", "path": "/happenings", "recordType": "program", "knowledge": ["...", "..."] }]
  }
}
```

`platform.timeZone` is where the house is. Every time on a screen prints in it, on the server and in the browser alike, so the page never flickers between two times. Default America/New_York; `os-kit check` refuses a zone that does not exist. `kit` is the version of the kit the file was written for; `os-kit check` says when it differs from the installed kit.

The order is: the kit's defaults (the picked direction), then the preset, then the platform's own
choices. `os-kit check` prints every choice that differs from the default and where it came from,
so drift is always written down.

## The allowances

Everything a platform may change, each with its limit. Anything not on this list, or past its
limit, fails `os-kit check`.

| Allowance | What it changes | Limit | Default |
|---|---|---|---|
| look.fonts | Type pairing: a face for titles and a face for text | self-hosted .woff2 under the platform's own folder; never Inter, bare system-ui, Geist, Roboto, Arial | EB Garamond titles, Archivo text |
| look.typeScale | How big each heading step is over the last | tight (1.125), regular (1.2), generous (1.25) | regular |
| look.density | How tightly rows and panes are packed | compact, regular, roomy; tap targets stay 44px on every density | regular |
| look.radius | Corner rounding | square (0), crisp (4/6px), soft (8/14px), round (12/20px) | soft |
| look.surfaces | How cards sit on the page | flat, hairline, shadow | flat |
| look.accent | How much the brand color is used | quiet, balanced, bold | balanced |
| look.icons | Icon line weight (rail icons, arrows) | fine, regular, bold | regular |
| look.motion | How things move | still (150 ms fade), calm (200 ms, 8px rise), lively (250 ms, 12px rise); all off under reduced motion | calm |
| look.theme | Light, dark, or both following the device | light, dark, both; dark or both needs a dark palette that passes contrast | light |
| look.rail | How the left menu shows | labels, icons-labels, collapsible | labels |
| look.recordPanel | Share of the work area the open record takes on a wide screen | 55 to 78 percent | 70 percent |
| look.colors / look.dark | Brand colors (17 named tokens) | text 4.5:1 on its background, focus ring 3:1, checked per palette | 90 North Desk tokens |
| needs.outward | Whether the platform sends or pays at all | send, pay, or none | send and pay |
| needs.parts | Optional parts switched off by name | houseSwitcher, search, stepper, undoStrip, autosave, approvalQueue; Feedback and Knowledge never; approvalQueue never while the platform sends or pays | all on |
| needs.railLinks | Extra rail links beyond the platform's screens | at most 4 | none |
| needs.screens | The platform's own screens, inside the shell | at most 12; each needs a 2 to 8 line plain-words page | none |
| needs.recordTypes | The platform's record types and their fields | at most 6 types, 16 fields and 4 filters each; 9 field kinds | none |
| needs.recordTypes.*.view | List shown as cards or a table | cards, table | cards |
| needs.roles | Role names and what each may do | at most 8; money and logins only where marked; a screen that touches either needs roles declared | none (the platform's one role file decides) |
| needs.words | The client's own words for the kit's words | 12 named words, 32 characters each | record, Waiting for you, Feedback, Search or jump, Sign out, How it works... |

In plain words, each one:

- **Type pairing.** A title face and a text face, both served from the platform's own site. A
  font service, Inter, bare system-ui, Geist, Roboto or Arial as the main face fails.
- **Type scale.** How much bigger each heading is than the one below. Three named steps.
- **Density.** How much room rows and panes get. Compact for a team in it all day, roomy for
  occasional visitors. Every button and row stays at least 44px tall on all three.
- **Corners.** Four named steps from square to round.
- **Surfaces.** Whether cards sit flat on the page, carry a fine line, or lift with a soft shadow.
- **Accent use.** Quiet keeps the brand color to the open row's edge and a few words; bold fills
  the current menu item with it.
- **Icon style.** The line weight of the menu icons and arrows.
- **Motion.** Still, calm or lively, all inside 150 to 250 ms. Anyone whose device asks for
  reduced motion gets none at all.
- **Light or dark.** Light, dark, or both following the device. Dark needs its own palette, and
  that palette must pass the same contrast checks.
- **Rail style.** Words only, icons with words, or a menu that folds to icons.
- **Record width.** How much of the screen the open record takes beside the list, 55 to 78
  percent.
- **Brand colors.** Seventeen named colors (the focus ring falls back to the accent). Every text color must read at 4.5:1 on what it sits on,
  and the focus ring at 3:1, or the check fails.
- **Sends and payments.** Whether the platform sends or pays at all. If it does, the approval
  queue stays on.
- **Parts off.** The house drop-down, search, the up and down arrows, the Undo strip, autosave
  and the approval queue can be switched off by name. Feedback and the plain-words pages never.
- **Extra menu links.** Up to four, beyond the platform's own screens.
- **Own screens.** Up to twelve, each inside the shell and each with its own plain-words page.
- **Record types.** The platform's own kinds of record and their fields (see the table for the field kinds), up to
  four filters each, shown as cards or a table.
- **Role names.** Up to eight roles, each saying whether it writes, approves, handles money or
  sees logins. If the platform sends or pays, at least one role must approve.
- **The client's words.** The kit's named words can be the client's own: what a record is
  called, what the queue is called, what Yes says, and so on.

## Presets

A new client starts from the nearest preset and adjusts inside the allowances.

| Preset | For | Choices |
|---|---|---|
| gallery | An arts venue or gallery | type scale generous, radius crisp, surfaces hairline, accent quiet, icons fine, record panel 72%; EB Garamond and Archivo |
| sangha | A community or practice center | type scale generous, density roomy, radius round, icons fine, record panel 66%; Cardo and Public Sans |
| back-office | An operations team working all day | type scale tight, density compact, radius square, surfaces hairline, accent bold, motion still, theme dark, rail icons-labels, record panel 60%; Schibsted Grotesk and Atkinson Hyperlegible |
| field | A crew on phones between jobs | type scale generous, density roomy, radius round, surfaces shadow, accent bold, icons bold, motion lively, rail collapsible, record panel 64%; Figtree |

## Proof

- `pnpm test`: settings and allowances, the approval queue (one cent still waits; an outlet hands
  back only `request`; a non-approver's Yes is refused; Yes sends once, even with two approvers
  tapping together on a slow store), knowledge pages, record
  stepping, keys, undo timing, the versioned store, the React parts, the CLI (also from a folder
  with any name), the testing helpers, the README's two tables against what the code prints, every
  `@media` width against `BREAKPOINTS`, and a matrix test
  that renders every preset and 120 seeded combinations of every look choice and checks contrast,
  44px targets, motion inside 150 to 250 ms, the phone top bar and sheet, and named controls.
- `pnpm typecheck`, `pnpm lint` (biome).
- `pnpm check:demo`: the three demo looks pass `os-kit check`.

## The demo

`demo/` is a Next.js app that renders the kit in three clearly different looks on the same
screens: 90 North (the defaults), Bodhicitta (the sangha preset with Bodhicitta's colors) and the
back-office preset (dark, dense, a table). Its records are 90 North's public Happenings (program
data); its queue rows are the board's marked sample rows, and say so on screen.

```
cd demo && pnpm build && pnpm start   # http://localhost:4410/90n/happenings
```

Routes: `/<look>/happenings`, `/<look>/queue`, `/<look>/knowledge`, `/<look>/states`, where look is
`90n`, `bodhicitta` or `back-office`. On happenings: `?record=gardance`, `?view=cards|table`, `?state=loading|error|stale|notallowed|readonly`,
`?list=loading|empty|error|notallowed`, `?house=partner` (read only), `?rows=500` (a labeled length test),
`?as=team` (someone who cannot approve).

## Fonts

Every face in `fonts/` is under the SIL Open Font License; see `fonts/OFL.txt`.
