# T018 Sirawise 2.0 evidence

The owner approved T018 on 2026-12-06. The PR includes the Sirawise 2.0 screens, the restored original landing page, and Style lab. [Owner decision](../../context/decisions.md#t018-shipping-scope-owner-approval-2026-12-06)

## Screens and layout decisions

The Sirawise 2.0 file supplies the approved visual references. The inventory file supplies the screen and state IDs below. The phase reports for T018 record the screenshots and measurements outside the repository. [Sirawise 2.0](https://www.figma.com/design/GsKR9eVJQz0ICAAlPbovRE) · [Inventory](../../context/design/figma-map.json)

| Surface                             | Requirement and inventory references                                                                                                                                                                                                                                                                         | D36 layout and behavior                                                                                                                                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundations and dashboard           | B-C01–B-C03, B-C05, B-C08. S17 `21:325` and `41:2`. Empty `52:1182` and `52:8037`. [2.0 desktop](https://www.figma.com/design/GsKR9eVJQz0ICAAlPbovRE?node-id=46-11) · [2.0 phone](https://www.figma.com/design/GsKR9eVJQz0ICAAlPbovRE?node-id=46-22)                                                         | Shared IBM Plex fonts, Hugeicons, controls, and layout tokens govern the web interface. The dashboard keeps its toolbar and shortcuts visible. Its featured preview uses the first sorted CV.                                                                               |
| Start, import, and guided editor    | B-C02, B-C03, B-C05, B-C09. S05–S08b `28:769`, `43:668`, `28:820`, `43:717`, `28:875`, `43:755`, and `41:558`.                                                                                                                                                                                               | Start carries separate create and upload intents through sign-in. The guided steps share the full editor draft, autosave, and preview. Phone preview uses a sheet. Skill chips enter the CV after selection.                                                                |
| Review and export                   | B-C05, B-C07–B-C09, B-C11, A04, A05. S12 `31:1468` and `44:1149`. Preparing `51:759`. Failure `51:1115`. S13 `31:1657` and `44:1239`.                                                                                                                                                                        | Desktop keeps the action row visible and scrolls the form and preview separately. Phone stacks the review content. The live Start allowance includes loading, zero, unlimited, and recovery states. PDF remains available at the limit. Word uses the existing export gate. |
| Account access                      | B-C01, A07. S02–S03 `25:677`, `41:692`, `25:771`, and `41:761`. S14–S16 `22:478`, `41:629`, `32:1688`, `47:1156`, `32:1751`, and `47:1199`. [2.0 desktop](https://www.figma.com/design/GsKR9eVJQz0ICAAlPbovRE?node-id=46-3) · [2.0 phone](https://www.figma.com/design/GsKR9eVJQz0ICAAlPbovRE?node-id=46-13) | Shared bounded cards keep auth actions in view. Existing verification, reset, resend, and error recovery flows use the same controls.                                                                                                                                       |
| Full editor, history, and AI review | B-C02–B-C09, B-C11, B-C12. S08–S11 `22:560`, `41:412`, `30:962`, `44:765`, `30:1291`, `44:1018`, `30:1445`, and `44:1084`. S19–S23 use their mapped states.                                                                                                                                                  | Phone separates editing, preview, design, and review. Wording uses a sheet with inline choices. Tailoring uses a dialog. History and download share a panel. Saved revisions and explicit AI approval retain their existing scope.                                          |
| Career, letters, and applications   | B-C05, B-C10, B-C13. S18 `32:1812` and `47:1241`. S32–S34 `38:3184`, `49:1971`, `38:3321`, `49:2018`, `38:3466`, and `49:2096`.                                                                                                                                                                              | Career navigation and application actions stay above their scroll panels. The application form keeps Save in view. Gated tools show a recovery link in the dashboard.                                                                                                       |
| Public pages, account, and privacy  | B-C01, B-C02, B-C08, B-C12, B-O01, B-O05, A08, A13. S01 `39:3454`, `49:2147`, and `63:2`. S04 `25:845` and `43:607`. S28–S31 and S35–S36 use their mapped states.                                                                                                                                            | The original long landing restores its sections, floating header, phone menu, and reduced-motion support. Its hero retains create and upload actions. Account, help, legal, and privacy routes use shared controls.                                                         |

The restored landing page scrolls on desktop. The main app keeps the D44 desktop layout targets of 1440 × 900 and 1366 × 768. Previous phase runs also captured Arabic RTL and English LTR at 390 px. The dashboard report records a 236 px sidebar and matching header and body start edges at both desktop widths.

## Style lab

Style lab adjusts interface appearance with presets, individual controls, and saved looks. It includes a gallery with synthetic content. Preferences stay in the browser unless the user shares them. The feature uses a separate bundle that loads on demand. CV document fonts, saved content, and exports follow the existing document rules.

Style lab ships enabled by default in production. To turn it off, build with `VITE_ENABLE_STYLE_LAB=false`. The earlier production build with the flag off omitted the launcher and its chunks. [Build flag](../../../docs/self-hosting/environment-variables.mdx#style-lab-build-flag)

## PR 41 browser regressions

- D36 account menu and dashboard shell. The approved Style lab launcher adds a control to the header. The group has four controls where the theme button is visible. The account menu still has five actions.
- D36 header search. The dashboard uses an icon launcher and equal space on both sides of search. With the launcher present, the language button keeps its text label and omits the globe icon. Narrow tablet and desktop layouts use part of the trailing gutter for controls.
- D36 career information. The phone toolbar keeps the brand mark aligned with the navigation column. The shared page header holds the full title and approval control above the section index. [S18 phone](https://www.figma.com/design/K3UTevGCFBhsoSLXH7BDni?node-id=47-1241)
- D36 application edit. The test targets the shared sheet body so it can still prove that the form scrolls and the footer stays in place.
- D36 Style lab gallery. The reading and motion tests measure duration values on the shared loading skeleton that replaced the spinner. The gallery stays still while Style lab is open.

The local run reproduced the reported failures and the two English account menu variants, for 15 failing cases. It used a copy of an existing synthetic test database to avoid migrations. After the fix, search had zero center offset in Arabic and English at all tested widths. With the sidebar expanded, the field measured 606 px at 1280 px and 640 px at 1440 px. At 640 px in rail mode, it measured 260 px.

All 66 cases across the five affected browser specs and the Style lab spec passed with one worker and zero retries. Static validation and all 84 targeted web unit tests passed.

Browser 10/10 failed because `6f92e61a4` removed the phone brand mark from Career information. The local brand fidelity test reproduced the same failure when the mark was absent. The Style lab launcher remained visible during that test.

The restored mark passed all 65 cases across brand fidelity, shell brand alignment, dashboard density, and Style lab. The screenshots show the Career header in both languages at 390 and 1440 px. All 59 targeted web unit tests passed.

Local shard 10 passed 111 cases and skipped three. The first run reached its time limit, and the second finished the remaining 33 cases. Shard 5 passed all 105 cases. The runs used copies of an existing synthetic database without migrations.

## Recorded browser evidence

- Guided start, editing, review, and export used synthetic CVs. The guided editing runs passed 61 and 17 regression cases. The review run passed 41 regression cases, six capture cases, and six Word-enabled cases.
- The restored landing and related shell checks passed 133 distinct browser cases with synthetic responses and zero retries. The landing measurements covered Arabic and English at desktop and phone widths.
- The Style lab audit passed 24 browser cases with synthetic responses and zero retries. The cases covered the controls, layout changes, and return from the gallery. A later toolbar run passed 23 cases and captured both languages at 1440 and 390 px.
- The deep snapshot run `47177298494` passed its non-browser jobs. Its browser jobs reported 76 failures and one flaky case. Local follow-ups passed the 200 cases across 16 affected specs, with zero retries per run. The font cache case passed eight additional runs. The full browser suite still needs current PR CI evidence.

## PR checks and release gates

| Check                                    | Result                                                                                       |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| `python3 Planning/roadmap/check.py`      | 0 errors. The roadmap and dependency graph both mark T018 complete.                          |
| `pnpm validate:static`                   | Passed. Includes formatting, design tokens, lint, type checks, Knip, and package boundaries. |
| `pnpm --filter web test`                 | All 2,220 tests passed across 289 files.                                                     |
| `pnpm --filter @reactive-resume/ui test` | All 228 tests passed across 42 files.                                                        |

The PR preparation used offline checks and synthetic test fixtures. The earlier phase reports supply the browser results above. This run used no environment files or database migrations. Full PR browser results and fresh Figma results are still pending.

A04 PDF qualification, A09 payments, A11 live AI, A13 gated integrations, and A14–A16 phone authentication remain separate release gates. The approved Word export profile requires `FLAG_ENABLE_DOCX_EXPORT=true` in production. T013 owns beta qualification.
