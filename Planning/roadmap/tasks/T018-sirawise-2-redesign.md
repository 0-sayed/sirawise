# T018 — Build the Sirawise 2.0 redesign

**Task:** T018 · **PR size:** L · **Branch:** `feat/t018-sirawise-2-redesign`
**Depends on:** T017 · **Priority:** 78
**Status:** Design approved 2026-12-03 under D44. The owner approved the T018 shipping scope on 2026-12-06.
**Scheduling:** [Task Graph](../tasks.md#task-graph) records delivery. [T018 evidence](T018-sirawise-2-redesign-evidence.md) records verification and open gates.

## Goal

Build the client-approved Sirawise 2.0 design into the application, under D44.
The core flow comes first, so that the client can see it on the platform.
The other screens follow in batches in the same style.
T013 beta qualification depends on this task, because the beta must test the design that users will see.

## Scope (in)

- Shared foundation: 2.0 tokens, the IBM Plex interface font, radius and control sizes in the shared theme.
- The foundation changes every screen at once. No screen gets local visual overrides.
- Interface icons: Hugeicons replace Phosphor through one shared mapping. Each icon keeps its meaning.
- Start screen with two doors: a new CV, or upload an existing CV through the existing import.
- Guided builder for new CVs: job title, contact, experience, education, skills, summary, then review and download.
- The builder has a step bar on top and the real preview beside the form. Saving uses the existing services.
- Skills chips from the job title, from a local list. Nothing enters the CV without a tap.
- Review and download with the real PDF and Word export.
- The price or the remaining entitlement shows before the work starts and before download.
- Dashboard, sign-in and sign-up in the 2.0 style.
- Remaining screens in batches. The owner sends screenshots of each batch to the client.
- Restore the original landing page sections, navigation, and motion. Keep the separate create and upload choices in the hero.
- Ship Style lab enabled by default in production. Set `VITE_ENABLE_STYLE_LAB=false` at build time to disable it.
- Desktop working screens fit 1440 × 900 and 1366 × 768 with fixed controls and internal working areas. Reading pages scroll within the fixed shell under the 2026-12-17 D44 clarification. The restored landing page scrolls by design.
- Long content scrolls inside its own panel. Phone steps stay short.

## Explicit exclusions

- Existing requirements, security, AI approval rules, billing rules and A01–A16 stay in effect. The owner approved Style lab for T018.
- No change to CV document fonts or templates. D37 still governs them.
- No deployment, real charges or new external services.
- The full editor stays available. The guided builder adds a path and removes none.
- No new parallel UI library. The 2.0 look lives in the existing shared components and tokens.

## Requirement IDs

**Owns:** None; D44 changes the visual design without transferring requirement ownership.
**Consumes / contributes:** A04, A05, A07, A08, A13.
Each existing task owner keeps its behavior, security and release-gate ownership.
A05 still governs Word export availability through `FLAG_ENABLE_DOCX_EXPORT`.

## Figma targets

- The approved core-flow screens are in the "Sirawise 2.0" file on the two prototype pages, desktop and mobile.
- Those frames are screenshots. Use them for layout, hierarchy and look, not for exact measurements.
- The inventory file in [figma-map.json](../../context/design/figma-map.json) still lists required screens, states and dialogs.
- After a screen is built, its code is the reference. Record each divergence and its reason in one line.

## Source references

- [decisions.md](../../context/decisions.md), D44, with D35 and D36 for the rules that stay valid.
- [design/design-system.md](../../context/design/design-system.md)
- [design/copy-deck.json](../../context/design/copy-deck.json)
- [business/requirements.md](../../context/business/requirements.md)
- [T011 public experience](T011-public-experience.md) for the landing page font change.

## Ownership boundaries

- `packages/ui/` owns shared components, tokens and the interface font.
- `apps/web/` owns routes, screens, the guided builder, locale catalogs and web assets.
- `Planning/context/design/copy-deck.json` supplies approved interface strings.
- `Planning/context/design/design-system.md` records the 2.0 tokens and rules.
- Existing resume, import, export and billing services keep their owners. This task calls them and does not replace them.

## Implementation notes

- Work in commit-sized phases: foundation, icons, shell and dashboard, guided builder, review and download, sign-in, then remaining batches.
- Each phase passes the Normal validation tier before the next phase starts.
- Map the guided builder onto the existing resume data model. Do not add a second CV format.
- Reuse the real preview renderer. Do not draw a separate HTML copy of the CV.
- Autosave through the existing resume services and keep revision history.
- Keep interface language separate from saved CV language.
- Keep the Saudi riyal vector, accessible currency labels and Latin digits.
- Prices remain fixtures until the owner approves real prices.
- Add new dependencies only for the font and the icon set, and record each one with its reason.

## Acceptance evidence

- Inspect Arabic RTL and English LTR at desktop 1440, at 1366 x 768 and at mobile 390, with the correct fonts and direction.
- Record that desktop working screens fit without page scrolling at 1440 x 900 and 1366 x 768.
- Inspect every changed page, dialog, empty state and recovery state.
- Walk the guided builder from start to download with a fixture account, with real saving and real PDF export.
- Make sure that the full editor, import, AI review and billing flows still work.
- Run the Normal tier for each phase, then the Deep tier once before the PR.
- Record actual results and blocked evidence. Record one line per divergence from the approved screens.
- See [T018 evidence](T018-sirawise-2-redesign-evidence.md) for phase results, final checks, and release limits.

## Open approvals/blockers affecting the task

- The owner applied IBM Plex without full conviction. Tajawal is the fallback if the owner rejects it.
- Real prices remain open. The screens show fixture prices with the existing fixture labels.
- The skills library for job titles (backlog B1) starts as a small local list. Its full content is an open owner decision.
- Client review of each remaining-screen batch can change later batches.

## Done definition

- The core flow and all remaining screens use the 2.0 shared components and tokens.
- The guided builder saves and exports through the real services.
- Desktop working screens fit without page scrolling at the two required sizes. The restored landing page keeps its original scroll behavior.
- Focused tests and AR/EN desktop/mobile evidence pass for the changed scope.
- Tick the Task Graph row and update its Mermaid class when the PR is first shipped.
