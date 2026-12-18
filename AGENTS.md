# Master CV — coding-agent entry point

**Planning bundle:** v1.2 · Fork bootstrap adapted 2026-10-21.
**Product/design context baseline:** v0.8; visual design is Sirawise 2.0 under D44 (2026-12-03); no new release approval.

This file routes implementation work. Read `Planning/context/README.md` before changing code.
The implementation planning package is this file plus `Planning/bootstrap.md`,
`Planning/context/` and `Planning/roadmap/`. Archives, root redirects, older ZIPs
and HTML prototypes are not required. Follow `Planning/roadmap/tasks.md` for the
large task PRs (T000–T019); every scheduled PR is `L` and dependency-driven.

## Required context

- Read `Planning/context/decisions.md`, `Planning/context/business/requirements.md` and the relevant
  sections of `Planning/context/technical/architecture.md`.
- For UI work, read `Planning/context/design/design-system.md`, `Planning/context/design/figma-handoff.md`
  and the target entry in `Planning/context/design/figma-map.json`.
- For AI, sensitive data, billing or deployment, read the corresponding technical
  reference and its approval gates. Do not infer permission from a mock screen.

## Roadmap and bootstrap

- Start with `Planning/roadmap/README.md` and `Planning/roadmap/tasks.md`. The next eligible
  large PR is the first unchecked task whose dependencies are complete.
- `Planning/bootstrap.md` is the fork-specific checklist. Preserve history, license notices,
  working tooling and existing app code.
- Never bypass branch protection.
- Confirm repository ownership/visibility before pushing client planning.
  Target PRs/issues at our product repository, not upstream.
- Keep upstream `docs/` and useful nested agent instructions. Merge this root
  guidance; do not replace the existing repository guide blindly.
- Reuse installed formatter/linter/test tools and runtime dependencies. No
  blanket latest-version upgrade, second app or mandatory native-mobile release.
- All scheduled PRs remain L; commit-sized steps stay inside their task PR.
- Each task PR ticks its row in `Planning/roadmap/tasks.md` and updates its class in `Planning/roadmap/dependencies.mmd`
  when the PR is first shipped (owner decision 2026-11-14), so the opened PR carries its completion bookkeeping.
  Run `python3 Planning/roadmap/check.py` (must report 0 errors). Never commit directly to main.

## Design source

- Visual design (D44, 2026-12-03): Sirawise 2.0, approved by the client. Its core-flow screens are in
  https://www.figma.com/design/GsKR9eVJQz0ICAAlPbovRE as screenshots, not editable layers. T018 builds it;
  once a screen is built, its code is the reference. Tokens, font (IBM Plex Sans Arabic + IBM Plex Sans)
  and icons (Hugeicons) are in `Planning/context/design/design-system.md`. Under the owner decision of 2026-12-17,
  desktop working screens fit 1440 x 900 and 1366 x 768 with fixed controls and internal working areas. Reading pages
  scroll as one page inside the fixed application shell. The restored original landing page scrolls by design.
- The older file below remains the inventory of required screens, states, dialogs and copy, not their look.
- Inventory file: https://www.figma.com/design/K3UTevGCFBhsoSLXH7BDni
- Start at Cover `0:1` and Dev Handoff `67:2` (a short pointer; full prototype navigation
  is in `Planning/context/design/figma-map.json`). Prototype flow 0 starts: desktop `57:11289`,
  mobile `58:4837`; flow 1 demo: desktop `54:11651`, mobile `58:2405`.
- Implement from the masters on Screens: Desktop (`2:11`) and Screens: Mobile (`2:12`),
  one per screen S01–S39 (S37–S39 mobile OTP, gated); states and form dialogs live on States & Patterns.
  Never implement `Popup · Simulator…`/`Popup · Note…` prototype frames.
- The JSON map supplies exact master, state, dialog and prototype IDs. These are
  dated observations; verify the current target name and render.
- The previous file (MLee5DqKgw3Gu0CgtnocTN) is an unchanged reference only.
- English (LTR) is a curated page of key screens; other screens use the same
  components with Dir=LTR variants and the Type collection in English mode.
  Interface strings (ar-SA and en-US) come from `Planning/context/design/copy-deck.json`.
- AR/EN means interface language. The English-document states are separate.
  Never translate or overwrite saved CV content merely to switch the interface.
- Read live Figma context through your own authorized connection. A link does not
  provide credentials. If unavailable, state the blocked visual verification;
  do not invent what an unseen frame contains.

## Invariants

- Extend one full Reactive Resume application using the existing React/Vite/
  TanStack Router and Hono foundation. Inspect the actual checked-out code first.
- Reuse current components, tokens, schemas and services; no new Next.js/Nest
  rewrite, separate editor app or parallel UI library without an explicit decision.
- Compose UI from existing shared components and layout APIs. Fix missing shared layout behavior
  once in its owning layer. Do not duplicate containers or override shared typography, padding,
  radii or control heights at call sites.
- Requirements/security/decisions govern behavior and release. The inventory Figma file governs the
  required screens, states, dialogs and content; implemented code is the layout/UX reference per D36.
  Sirawise 2.0 shared components and tokens govern visual details per D44. Pixel parity is not required.
- Figma state frames are not a one-to-one list of application routes or tables.
  Review launchers and error-simulation controls are not public product features.
- Prototype values and Start/Focus prices are fixtures, not approved production
  config. Their one current home is the design-system fixture section.
- Use the approved Saudi riyal vector and an accessible currency label. Latin digits
  in interface copy.
- The owner approved the A05 Word (DOCX) profile on 2026-12-01. Production requires
  `FLAG_ENABLE_DOCX_EXPORT=true` in the server environment. Interface copy names a
  neutral Saudi payment gateway until use of the Moyasar name is approved.
- Preserve user facts, ownership, saved revisions, Arabic/English isolation and
  explicit approval of AI changes. Never fake saving, payment, export or deletion.
- Moyasar (ميسر) is the user-selected payment gateway. Use the planned payment adapter
  inside the existing Hono backend; selection does not establish merchant activation,
  recurring-method eligibility, an approved offer or a fee quote.
- Start with synthetic fixtures and test credentials. Do not deploy paid resources,
  enable real-CV processing or charge customers merely because these docs exist.
- Employer B2B, public sharing and unreviewed integrations remain gated.
- Old HTML/generator packages and archived docs do not override current guidance.
- Name files, tests, fixtures and identifiers by what they do, never by the work
  session, lane, round or task that created them (no `lane23.test.ts`,
  `*-before-taskX.json`). Do not keep "before" snapshot copies in the repository;
  record history in one log and archive copies outside the repository.

## Before completing a task

1. Record requirement IDs and exact Figma frames; inspect adjacent recovery states.
   Inventory the mapped shell, page, dialog, sheet and recovery-state elements before implementation; do not silently drop required screens, states or dialogs. Preserve approved copy and icons; layout/UX improvements may diverge per D36 when each change and its reason are noted in one line in the owning task's evidence. Do not retain an upstream action solely because it exists. Implement required behavior through shared components, not new lookalike controls. Record any requirement-driven exception and its decision.
2. Implement in the actual fork using real validated state/services.
3. Run available repository checks and browser/interaction tests appropriate to
   the task; apply the UX checklist and inspect AR/EN desktop/mobile output with correct fonts and direction.
   Reject newly added raw UI font/color/spacing/radius values and control-size overrides outside shared definitions; require semantic roles and shared variants. Verify equal header/body start edges and invariant sidebar width across dashboard routes, matching toolbar heights, full select-label fit and avatar inset. Check AR/EN, narrow/wide layouts and every changed dialog/state; record evidence separately from functional smoke.
4. Preserve A01–A16 gates as applicable. Figma renders cannot prove Arabic PDF/
   DOCX integrity, authorization, persistence or payment correctness.
5. Report code changes, frame links, actual tests and unresolved approvals.
   Do not claim subagents, user studies or tests that did not run.
6. Update affected docs when an agreed decision changes. Resolve material conflicts
   explicitly instead of silently inventing scope, fees, policies or data behavior.

## UX checklist

- Reuse shared controls and semantic variants; fix shared behavior in its owning component.
- Use T002 type, color, spacing, radius and size tokens; avoid local control overrides.
- Keep peer choices equivalent and group each action with its configuration and constraints.
- Give task dialogs a direction-aware footer, one primary action and secondary Cancel.
- Reserve danger styling for destructive commits; keep Cancel neutral.
- Use shared warn/error notices with icon, title, explanation and visible recovery action.
- Confirm logical units, preserve explicit approval scope and keep review order stable.
- Use `dir="auto"` for user/generated content; keep interface and saved-content languages independent.
- Keep actions discoverable on touch and keyboard with shared targets and visible focus.
- Distinguish successful empty results from loading, stale and failed states.
- Inspect changed screens/dialogs in AR/EN at 1440 and 390 for overflow, label fit and shell alignment.
- Match copy/actions to approved capabilities; record D36 reasons and actual verification evidence.

## Validation tiers

Step 3 above applies to what changed, not the whole app on every task.

- CI retries a failed browser test once; a test that passes only on retry is flaky, is listed in the CI job summary, must be recorded in the backlog and fixed, never ignored; local runs keep zero retries.

- **Light (after each edit):** format/lint only the changed files
  (`pnpm exec vp fmt --check <files>`, `pnpm exec vp lint --deny-warnings <files>`) and run their
  unit tests (e.g. `pnpm --filter web test <test-file>`). No browser suite.
- **Normal (a piece of work is done):** `pnpm validate:static`, the affected workspace's units
  (e.g. `pnpm --filter web test`) and only the affected browser specs
  (`node --env-file=.env.test.local tooling/local/ci-browser.mjs <spec-files>`). Broaden specs only for shared shell/auth
  changes. Capture AR/EN, desktop/mobile evidence for changed screens only.
- **Deep (once, before a commit):** `pnpm validate:static`, `pnpm test:ci`,
  and the full browser suite: on GitHub via a throwaway branch while the repository is public (D38), otherwise locally (`node --env-file=.env.test.local tooling/local/ci-browser.mjs`, no spec list).
  The full browser suite and `pnpm --filter @reactive-resume/tooling test:documents` run on the PR
  in CI, which is authoritative.
- **After a push:** On CI failures, fix, then rerun only the failed specs locally or let CI
  rerun them.
- Do not rerun a suite on unchanged source. After an infrastructure failure (disk full, server
  loss), fix the cause and rerun only the failed cases.
- **Local browser workers:** automatic: `max(1, min(3, floor(cores / 2), floor(free GB / 1.5)))`.
  Capped at 3 because higher counts overheat laptops. Override with `--workers=N`.
  Confirm parallel-only failures with `--workers=1` and report them as parallel-unsafe. GitHub CI keeps one worker.
- **Before pushing:** if a failure occurred only in CI, reproduce its exact browser shard with `node tooling/local/ci-browser.mjs --partition=N/10` (export a local synthetic `E2E_DATABASE_ADMIN_URL` first).
- **Heavy checks on GitHub (D38, public repository only):** run the Deep tier on free GitHub runners through a
  throwaway snapshot only after `pnpm validate:static` passes locally. Then create a
  throwaway `ci/try-<task>` snapshot branch and `gh workflow run e2e.yml --ref ci/try-<task>`; delete the branch
  afterwards. Never include `.env*` or secrets. Stop this, and reduce CI sharding, when the repository goes private.
- **CI browser reproduction:** `node tooling/local/ci-browser.mjs --partition=N/10` uses CI's weighted test list, shard 6 synthetic runtime suites, UTC and one worker; native `--shard` selects a different list.

## Existing repository guidance and reconciled scope

Use `docs/development.md` for the verified setup, worktree, validation and CI contract.
Read `docs/agents/repository-guide.md` in full before editing code. It preserves
upstream setup, app/package ownership, code conventions, tests, environment rules,
and deployment details. Paths in that guide are relative to the repository root.
The Master CV instructions above and these explicit scope rules take precedence
where inherited guidance conflicts:

- Product repository and PR/issue destination: `0-sayed/sirawise`. Keep `origin`
  there and `upstream` at `reactive-resume/reactive-resume`; review updates before merging.
- Retain native/mobile source and validate affected shared packages. Native store
  delivery and web/native feature parity are not requirements of this personal
  web roadmap; do not silently drop packages from validation.
- Retaining public sharing, provider/BYOK, API/MCP or integration code does not
  authorize exposing it. Apply the feature and processing gates in Planning.
- Inherited publication/deployment commands describe upstream capabilities.
  Audit and gate their workflows before pushing; no registry publication,
  deployment, production secrets or paid services are authorized by bootstrap.
- Keep the existing toolchain and lockfile. No blanket dependency upgrades, mass reformat
  or framework replacement.
- `CLAUDE.md` remains a symlink to this file, sharing the same instructions.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
