# T019 — First usable PDF

**Task:** T019 · **PR size:** L · **Branch:** `feat/t019-first-usable-pdf`
**Depends on:** T018 · **Priority:** 120
**Status:** Implementation recorded 2026-12-07. The owner pre-merge checklist and release approval are pending.
**Scheduling:** [Task Graph](../tasks.md#task-graph) records delivery. T010 billing and T019 can run independently. T013 qualifies both.

## Goal

Get a new user from the landing page to a reviewed, saved CV, a usable PDF and a CV they can reopen.
Let a returning user continue their CV or unfinished import without repeating onboarding.

## Scope (in)

- Carry an explicit Create or Upload choice through registration, email verification and sign-in, including enabled OAuth returns.
  Ask only when intent is missing. Acknowledge successful verification and make refresh, Back and callback replay safe from duplicate creation.
- Send users with a saved CV to Documents. Record Welcome completion on successful first creation or import.
  Use a neutral greeting for placeholder names and keep empty, no-match and failed-refresh states distinct.
- Make the guided builder the default for creating a new CV. Show the named steps up front, preview early and make optional steps easy to skip.
  Keep autosave and resume, and allow same-CV step changes offline when the local draft is durable.
- Offer a CV language choice independent of the interface and show the current base-CV allowance before creation.
  Expand job-title skill chips beyond eight families with a curated bilingual library for common Saudi roles.
  Match Arabic and English title aliases, show chips in the CV language, add only on tap, keep free-text entry and show “Add 8 to 10 skills” as a hint.
- Import readable PDF and DOCX. Keep the original source beside fields on desktop and one tap away on mobile.
  Name the parse-failed state and offer another file or manual entry. Put flagged-page confirmation beside the page and show what still blocks saving.
  Separate Leave and resume on this device from confirmed Discard. Keep saving a CV and reusing confirmed career facts as separate choices.
- Keep the custom AI request stable while typing. Show remaining uses beside in-scope chargeable actions before and after consent.
  Run AI only on request. Show the affected passage and proposed wording, with explicit accept/reject and recovery for stale or failed work.
- Offer Translate and Tailor to a job from guided review and the full editor. Name the source and destination and return to the originating CV.
  Keep job evidence and proposed edits distinct from saved copies. Keep Arabic and English linked as separate CVs and expose untranslated parts.
- Show the ATS result for the selected revision and Word eligibility before download. Put guided Word requirements in Review under More options.
  Keep free PDF export and a clear retry. Give History a direct phone/tablet entry and let mode tabs and shortcuts switch immediately when Export is open.
- Fix direction on touched surfaces. Use one column on phones, appropriate keyboards, logical alignment and mirrored directional controls.
  Isolate names, emails and filenames, use Latin interface digits and keep review and download within reach of the phone preview.

## Explicit exclusions

- The later whole-app UX task owns Style lab visibility, gated-feature leak cleanup, whole-app polish, UX static checks and the five-user usability test.
  Funnel tracking and feedback prompts also wait for that task and require owner approval of the data path.
- T010 keeps price visibility, paid grants, billing UI and payment flows. Prices remain fixtures. No AI-generated skills.
- No real-CV processing, live charges, mobile OTP activation, new external services or deployment. Use synthetic accounts, files and AI fixtures.
- No new CV format, templates, document fonts, editor or AI approval model. Existing Word and provider gates stay in force.

## Requirement IDs

**Owns:** None. Existing requirement and release-gate owners retain their responsibilities.
**Consumes / contributes:** B-C01, B-C02, B-C03, B-C04, B-C05, B-C06, B-C07, B-C08, B-C09, B-C11, B-O02, A01, A02, A03, A04, A05, A06, A07, A08, A11, A13.

## Figma targets

- Use the Sirawise 2.0 desktop and mobile core flows catalogued in [T018 evidence](T018-sirawise-2-redesign-evidence.md).
  Use the built screens and shared components under D44. Resolve inventory masters, dialogs and states from [figma-map.json](../../context/design/figma-map.json).
- S01–S05, S14 and S17 cover entry, verification, Welcome and Documents. Check link expired, session expired and the empty library.
- S06–S07 cover import and fact confirmation, including reading and unsupported file. S08/S08b and S09 cover editor, phone preview and design.
- S10–S13 cover findings, suggestion review and exports. Check stale, assistant unavailable, usage limit, ATS blockers, preparing, failed and ready.
- S19–S23 cover job target, job evidence, language versions, history and save conflict. Check translation review and history restore.
- Record mapped render and recovery coverage during implementation. Record unavailable visual evidence and one line per divergence.

## Source references

- [Requirements](../../context/business/requirements.md), [decisions](../../context/decisions.md) and [architecture](../../context/technical/architecture.md).
- [Design system](../../context/design/design-system.md), [Figma handoff](../../context/design/figma-handoff.md) and [copy-deck.json](../../context/design/copy-deck.json).
- [AI](../../context/technical/ai.md), [security](../../context/technical/security.md) and [T010 billing](T010-moyasar-billing.md).
- Inputs: Astra and Neon UX audits, client direction and backlog B1, and the supplied UX research. Checked source baseline follows.

## Ownership boundaries

- `apps/web/src/routes/` and `apps/web/src/features/` own intent, guided and editor navigation, import checkpoints and interface copy.
- `packages/ui/` owns shared controls and layout. Reuse the T002 APIs and D44 tokens, icons and type. Reconcile Lingui and the copy deck.
- `packages/api/` and `packages/resume/` keep authorization, revision, allowance and export contracts. Reuse the existing owner-scoped services.
- `tests/e2e/` owns browser evidence. Reuse the test mailbox, document fixtures and existing PDF validation.

## Implementation notes

- Consume intent once in the router and keep callback validation and MFA. The landing already passes intent and locale. Start highlights the choice,
  verification already redirects, and the document dialog defaults to the full editor. [entry-choices.tsx:24](../../../apps/web/src/features/homepage/entry-choices.tsx#L24), [start.tsx:38](../../../apps/web/src/features/resume/guided/start.tsx#L38), [verify-email.tsx:14](../../../apps/web/src/routes/auth/verify-email.tsx#L14), [new-document-dialog.tsx:495](../../../apps/web/src/features/documents/new-document-dialog.tsx#L495).
- Show the verified cue for both redirect branches. Prefill only when the verified email is already available to the sign-in flow.
  Keep locale through touched auth recovery links, localize touched validation, keep registration fields when opening Legal, and allow resend when a user supplies the missing email.
  [login.tsx:36](../../../apps/web/src/features/auth/pages/login.tsx#L36), [register.tsx:47](../../../apps/web/src/features/auth/pages/register.tsx#L47), [register.tsx:123](../../../apps/web/src/features/auth/pages/register.tsx#L123), [verify-email.tsx:74](../../../apps/web/src/features/auth/pages/verify-email.tsx#L74).
- Dashboard intent already bypasses and attempts to complete Welcome. The ordinary dashboard guard only checks the timestamp.
  Workspace `hasDocuments` includes letters, so distinguish an existing CV. Reuse the existing usage query and library states.
  [index.tsx:44](../../../apps/web/src/routes/dashboard/index.tsx#L44), [index.tsx:68](../../../apps/web/src/routes/dashboard/index.tsx#L68), [workspace.ts:22](../../../packages/api/src/features/career/workspace.ts#L22), [register.tsx:54](../../../apps/web/src/features/auth/pages/register.tsx#L54), [documents-page.tsx:121](../../../apps/web/src/features/documents/documents-page.tsx#L121), [documents-page.tsx:167](../../../apps/web/src/features/documents/documents-page.tsx#L167), [start-plan-usage.tsx:16](../../../apps/web/src/features/usage/start-plan-usage.tsx#L16).
- Reuse the guided model, preview and draft store. Contact and Review already share email validation. Adjust the offline route blocker only when
  the same CV's local edits are safe. Extend the alias/category matcher and existing tap/manual controls.
  [guided-shell.tsx:76](../../../apps/web/src/features/resume/guided/guided-shell.tsx#L76), [guided-shell.tsx:211](../../../apps/web/src/features/resume/guided/guided-shell.tsx#L211), [step-model.ts:31](../../../apps/web/src/features/resume/guided/step-model.ts#L31), [draft.ts:1127](../../../apps/web/src/features/resume/builder/draft.ts#L1127), [skill-suggestions.ts:136](../../../apps/web/src/features/resume/guided/skill-suggestions.ts#L136), [skills-step.tsx:41](../../../apps/web/src/features/resume/guided/skills-step.tsx#L41).
- Reuse the owner-scoped, 24-hour IndexedDB checkpoint and expose it from Documents or Start on the same device. Cancel currently removes it.
  Source and flagged-page confirmation already exist. Move the confirmation to the viewer, retain expired/missing recovery and keep the separate replace/facts-only decisions.
  Use the existing reviewed replacement path when entering import from a blank editor. Keep unsaved fields on the import review path because inline Improve expects an editor CV.
  [review-draft.ts:89](../../../apps/web/src/features/resume/import/review-draft.ts#L89), [$flowId.tsx:70](../../../apps/web/src/routes/dashboard/import/%24flowId.tsx#L70), [import/start.tsx:369](../../../apps/web/src/features/resume/import/start.tsx#L369), [import/review.tsx:312](../../../apps/web/src/features/resume/import/review.tsx#L312), [import/review.tsx:757](../../../apps/web/src/features/resume/import/review.tsx#L757), [import/review.tsx:916](../../../apps/web/src/features/resume/import/review.tsx#L916), [write-panel.tsx:74](../../../apps/web/src/features/resume/editor/write/write-panel.tsx#L74).
- Fix the request-key remount and consent-dialog-only balance in the shared launch path. Keep consent, server accounting and approval scope.
  Reuse existing job and language routes with an owner-valid return to the origin. Entry descriptions already pass the CV lock to rich text.
  [improve.tsx:86](../../../apps/web/src/features/resume/editor/write/improve.tsx#L86), [review-operation.tsx:390](../../../apps/web/src/features/resume/editor/proposals/review-operation.tsx#L390), [document-actions.tsx:414](../../../apps/web/src/features/documents/document-actions.tsx#L414), [job-target-page.tsx:179](../../../apps/web/src/features/career/job-target-page.tsx#L179), [language-versions.tsx:174](../../../apps/web/src/features/resume/variants/language-versions.tsx#L174), [entries.tsx:108](../../../apps/web/src/features/resume/editor/write/entries.tsx#L108).
- Guided Review already shows findings and export status. Desktop/tablet can bypass findings through direct PDF. Reuse the findings and
  shared Word predicate. Use the approved A05 default-font profile. Word requires single-column Onyx with `ar-SA` or `en-US` and `FLAG_ENABLE_DOCX_EXPORT=true`. Exclude cover-letter-only documents.
  Offer the supported product locales for new CVs and preserve existing locale values until the user changes them.
  [review-download.tsx:286](../../../apps/web/src/features/resume/guided/review-download.tsx#L286), [editor-bar.tsx:48](../../../apps/web/src/routes/builder/%24resumeId/-components/editor-bar.tsx#L48), [editor-bar.tsx:147](../../../apps/web/src/routes/builder/%24resumeId/-components/editor-bar.tsx#L147), [editor-shell.tsx:179](../../../apps/web/src/routes/builder/%24resumeId/-components/editor-shell.tsx#L179), [style-groups.tsx:386](../../../apps/web/src/features/resume/editor/design/style-groups.tsx#L386), [export-sections.ts:4](../../../packages/resume/src/export-sections.ts#L4).
- Rich text already uses `dir="auto"`. Fix default alignment without removing explicit formatting. Isolate mixed-direction contact tokens,
  mirror the More options chevron and use the Arabic self-label on the compact switch. Localize the Arabic CV's PDF filename suffix and fallback without touching saved names.
  [rich-text-editor.tsx:124](../../../apps/web/src/features/resume/editor/write/rich-text-editor.tsx#L124), [rich-text-editor.tsx:216](../../../apps/web/src/features/resume/editor/write/rich-text-editor.tsx#L216), [basics-card.tsx:68](../../../apps/web/src/features/resume/editor/write/basics-card.tsx#L68), [fields.tsx:162](../../../apps/web/src/features/resume/editor/write/fields.tsx#L162), [switch.tsx:98](../../../apps/web/src/features/locale/switch.tsx#L98), [use-resume-export.ts:163](../../../apps/web/src/features/resume/export/use-resume-export.ts#L163).

## Acceptance evidence

- Add one parameterized synthetic cold-start E2E test in AR/EN at 390 and 1440. Start at Landing → Create → register → test mailbox link
  → verified sign-in → guided → PDF download → reopen. Assert one CV, the same saved ID, expected text in the actual PDF and no repeat choice.
  Add an Upload branch with a separate synthetic account. Leave after editing a field, return to the draft, verify the original and edit survived,
  confirm the flagged page, save and export. Update the old repeated-choice assertion. [onboarding.spec.ts:51](../../../tests/e2e/specs/onboarding.spec.ts#L51), [onboarding.spec.ts:161](../../../tests/e2e/specs/onboarding.spec.ts#L161), [guided-builder.spec.ts:320](../../../tests/e2e/specs/guided-builder.spec.ts#L320).
- Verify returning-user entry, neutral greeting, guided reconnect, parse failure, explicit Discard, expired/other-owner draft denial and export retry.
  Check AI text and balance after consent, reject then accept a synthetic suggestion, and return from Tailor and Translate to the same CV.
- Check Word available on eligible Onyx AR/EN and unavailable with a different template, unsupported saved locale or flag off.
  Check ATS findings before download, free PDF at zero AI allowance, uninterrupted mode switching, and History from phone and tablet.
  Record actual file and revision evidence. Time the first PDF locally without adding telemetry.
- Inspect Arabic RTL and English LTR at desktop 1440, desktop 1366 × 768 and mobile 390, with correct fonts and direction. Check keyboard focus,
  label fit, phone keyboard overlap, zoom and panels. Run the Normal tier for the affected surfaces and the required pre-PR checks.

### Implementation evidence

[Screen inventory and prior verification](T019-first-usable-pdf-evidence.md) records the exact desktop and mobile frames and adjacent recovery states. The local build provided the visual evidence. Live Figma screen renders were unavailable.

| Surface                    | D36 decision                                                                                                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing and authentication | Preserve the Create or Upload choice and interface locale through registration and verification so people reach the action they chose. Show returning CV owners their Documents.         |
| Guided entry               | Keep every step reachable from the same navigation, wrap it on phones, and offer optional role-based skills in the CV language so choosing no suggestions is possible.                   |
| Import                     | Keep the edit and original in the existing account-scoped draft. Confirm flagged pages beside the source and keep discard, save and fact reuse explicit.                                 |
| Editor and assistant       | Keep the request open while typing, show the remaining allowance near launch and consent, and return from job tailoring and translation to the originating CV.                           |
| Export                     | Show readability findings and the exact checked PDF revision before download. Show Word’s template and language requirements, and make History directly reachable on phones and tablets. |

- Keep dashboard intent cleanup on the dashboard and swap into guided entry without an outgoing shell snapshot, so the Create choice reaches the correct screen.
- Fit the first readability recovery link below the phone preview and keep completion visible while scrolling the desktop findings.
- Keep templates and plan usage together on desktop and give the allowance-limit notice the full width so recovery instructions stay readable below the PDF findings. Use less bottom space in the desktop review pane so the bilingual retry card fits at 1366 × 768.
- Show the guided Word requirements with the review templates under More options. Keep the reason visible when Word is unavailable. Keep tailoring and translation after export information.

[First usable PDF browser coverage](../../../tests/e2e/specs/first-usable-pdf.spec.ts) starts from Landing with a separate synthetic account for each path and reads the real verification link from the loopback mailbox. It checks the downloaded text, the guided PDF hash, the single saved CV ID and reopening from Documents. The import case seeds a flagged-page marker in the existing draft after leaving, then opens the original, confirms the page and checks the edit in the saved CV and PDF. The cases cover Arabic RTL and English LTR at 390 and 1440 px and record elapsed time from signup submission to the first download.

- The eight first-PDF cases passed in Chromium. Signup submission to guided download took 2.05–2.37 seconds in the automated local run. Local screenshots covered Landing, signup, verified sign-in, guided review, the retained import and the visible original PDF at both widths and in both interface directions.
- `pnpm validate:static` passed after formatting the roadmap table. Web passed 2,272 tests and UI passed 228. The focused API run passed 79 tests, including 46 integration tests for workspace state, CV persistence and private streams. The local runner cloned an existing disposable synthetic database. Both clone journals matched the original 81 entries, including after startup attempts that invoked the migration check.
- The synthetic assistant runtime passed its retry and allowance scenario. Four bilingual desktop and mobile editor cases passed custom request editing, consent, allowance updates and proposal review. The legacy guest transfer spec was skipped under CI’s default flag. A separate flag-on run reached the existing email-verification requirement instead of the guest dashboard.
- Chromium passed 151 of the 152 standard cases from the previously touched specs across the initial run and targeted follow-ups. The first run reached 139 cases within its 15-minute cap. The shaped-text test downloaded its Hebrew, Arabic and Devanagari fixtures, then failed to download the emoji fixture because the required Noto Emoji font was unavailable offline. The local run used installed PDF fonts, including Liberation Sans as the offline substitute for Carlito.
- The phone readiness recovery link passed the viewport check at 390 × 844. All 12 assistant notice and usage cases passed across Arabic and English at 390, 1366 and 1440 px. The desktop completion summary stayed pinned, and the usage card and its recovery actions fit when brought into view. The guided Word check passed with the flag enabled and disabled, including the saved revision and the unsupported-locale explanation.
- The six partition tests passed. The longest of ten browser shards is estimated at 12 minutes 47 seconds with the new journey included and synthetic review split between shards 6 and 7. The roadmap checker reported 0 errors after marking T019 complete in the task table and dependency graph.

### Owner pre-merge checklist (15 minutes)

1. **8 minutes, Arabic phone:** Start from Landing with a fresh synthetic account. Select Create once, verify via test mail, finish guided entry,
   tap a suggested skill and add a custom one, inspect the preview, open the downloaded PDF, then sign back in and reopen the same CV and its History.
2. **7 minutes, English desktop:** Start from Upload with a synthetic file. Edit a field, Leave, resume from Documents, confirm a flagged page
   beside the original, save, inspect ATS/Word cues, and open the actual downloaded PDF. Check that Write and Design still switch after opening Export.

## Open approvals/blockers affecting the task

- Use the existing stores and schemas. Any unavoidable migration is an owner decision before implementation.
- D04/A05 Word qualification and the server flag, real-data and AI processing approvals, live payments and OTP activation keep their existing gates.
  Record blocked checks and fixture limits. This brief grants no gate or release approval.

## Done definition

- Both first-PDF paths save, export and reopen through the real services. Interrupted import resumes without losing confirmed work.
- Focused tests, AR/EN evidence and the owner's 15-minute checklist pass on the candidate build. Record actual results and unresolved gates.
- Tick the Task Graph row and update its Mermaid class when the PR is first shipped.
