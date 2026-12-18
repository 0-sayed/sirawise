# T019 entry journey evidence

## Requirements and frames

B-C01 governs account access, B-C02 and B-C03 govern CV entry, and B-O02 governs recovery. The existing A07 and A13 gates apply. The inventory references are desktop and phone. [Inventory](../../context/design/figma-map.json) · [Sirawise 2.0](https://www.figma.com/design/GsKR9eVJQz0ICAAlPbovRE) · [T018 evidence](T018-sirawise-2-redesign-evidence.md)

| Surface                  | Inventory frames                                                                                                        | D36 implementation decision                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing and signup       | S01 `39:3454`, `49:2147`. S02 `25:677`, `41:692`.                                                                       | Explicit entry actions skip the method prompt. Signup opens legal terms separately to preserve entered fields.                                                             |
| Verification and sign-in | S03 `25:771`, `41:761`. Expired `52:1033`, `120:10652`. S14 `22:478`, `41:629`. Session expired `89:19694`, `89:19755`. | The email link retains intent and locale. The shared success notice acknowledges verification. A signed server callback keeps its full URL after an explicit continuation. |
| Welcome and Documents    | S04 `25:845`, `43:607`. S17 `21:325`, `41:2`. Empty `52:1182`, `52:8037`.                                               | Returning CV owners land in Documents. New accounts with placeholder names receive neutral copy.                                                                           |
| CV setup and upload      | S05 `28:769`, `43:668`. CV limit `80:30155`, `80:30478`. S06 `28:820`, `43:717`.                                        | Create uses the guided builder. Setup can be revisited without writing a CV. Upload opens the existing file picker dialog.                                                 |

The entry journey uses the shipped Sirawise 2.0 components. Live Figma renders were unavailable during the local verification. The frame IDs are from the inventory snapshot.

## Verification

- Chromium with synthetic API responses passed eight journeys across Arabic RTL and English LTR at 1440 × 900 and 390 × 900. Create opened guided setup, saved exactly once after explicit action, and stayed safe on Back, reload and verification callback replay. Upload opened the picker after sign-in without creating a CV or completing Welcome.
- Inspected local renders of signup, pending verification, expired links with and without a known email, verification success, session expiry, Welcome, empty and returning Documents, guided setup and the first guided step, and the upload dialog. The renders loaded IBM Plex for their interface languages and had no horizontal overflow.
- The affected browser specs collected 57 tests. The database-backed runner requires migrations, so the browser run used synthetic responses. The existing CV transaction has separate unit coverage for Welcome completion on create and import.
- Changed-file formatting and lint, type checking, copy bindings, and the roadmap checker passed. The web suite passed 2,228 tests. The final focused auth run passed 46 tests.
- `validate:static` stopped on existing formatting in `Planning/roadmap/tasks.md`. The API run passed 1,659 tests and failed database-backed suite setup because a disposable test database was unavailable.

## Import review

B-C02 and B-C03 govern CV creation and fact approval. B-O02 governs recovery. A01 and A13 still apply. The frame IDs are from the inventory snapshot. Local screens used the existing Sirawise 2.0 components. Live Figma renders were unavailable for comparison. [Inventory](../../context/design/figma-map.json)

| Surface             | Desktop and mobile inventory                                                         | D36 implementation decision                                                                                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start and Documents | S05 `28:769`, `43:668`. S17 `21:325`, `41:2`.                                        | Show retained imports with their filenames on the two entry surfaces so users can find the right draft.                                                                                                       |
| Import recovery     | S06 `28:820`, `43:717`. Reading `51:2`, `52:7836`. Unsupported `51:89`, `120:10350`. | Name scanned, textless and unreadable PDFs and offer another file or manual entry.                                                                                                                            |
| Import review       | S07 `28:875`, `43:755`.                                                              | Separate leaving from confirmed discard. Put page confirmation next to the rendered source and list the remaining blockers next to creation. Keep CV creation and career fact reuse independently selectable. |

### Import verification

- Chromium passed four synthetic PDF journeys in Arabic RTL and English LTR at 1440 × 900 and 390 × 900. The browser reopened the original file, kept the edited and confirmed information after leaving, confirmed the flagged page, observed separate save choices, exported PDFs containing the edit, and required confirmation before discard. Desktop checks also covered expiry and account isolation. A fifth journey resumed a partially readable DOCX.
- Inspected the dashboard, Start, review, source, save choices, confirmation dialog and failed, scanned and textless recovery screens at both sizes and in both languages. The interface loaded the appropriate IBM Plex fonts and fit the viewport horizontally.
- Browser requests used synthetic API responses because the repository runner provisions a database and applies migrations. Extraction, original-page rendering and PDF generation ran in the browser. The browser rerouted remote font requests to installed or bundled files.
- Changed-file format and lint passed. All 2,235 web unit tests passed, including 185 focused import tests. Web type checking and copy bindings passed, and the roadmap checker reported zero errors. The three affected browser specs collected 47 tests. Repository-wide `validate:static` stopped at the existing formatting issue in `Planning/roadmap/tasks.md`.

### Shared review actions

- B-C02/B-C09 and D36/D44. Both review footers use the compact, flat Sirawise 2.0 panel treatment to match adjacent sections. Import review keeps both edges aligned to its content. Translation review keeps its desktop header placement and mobile sticky footer. [Import review desktop](https://www.figma.com/design/K3UTevGCFBhsoSLXH7BDni?node-id=28-875) · [Import review mobile](https://www.figma.com/design/K3UTevGCFBhsoSLXH7BDni?node-id=43-755) · [Translation review desktop](https://www.figma.com/design/K3UTevGCFBhsoSLXH7BDni?node-id=80-30744) · [Translation review mobile](https://www.figma.com/design/K3UTevGCFBhsoSLXH7BDni?node-id=80-30897)
- Chromium with synthetic API responses verified both callers in Arabic and English at 1440, 1366, 1150 and 390 px. Import review stayed visible during scrolling and cleared its hint when confirmation enabled creation. On mobile the footer ended above navigation without horizontal overflow. Dark-mode import review also matched the section colors and kept one primary action when both save choices appeared at 1440 and 390 px.
- Six existing import browser cases passed with synthetic responses, covering expired-draft recovery and preservation of PDF paragraphs after upload. The focused UI and web suites passed 111 tests. Repository static validation passed.

## Editor, assistant and export

B-C04–B-C09 and B-O02 apply. The existing A01–A08 gates apply as applicable. Desktop and mobile IDs below are from the inventory. The authorized Figma connection returned file metadata without usable screen renders. Local verification used the shipped Sirawise 2.0 components. [Inventory](../../context/design/figma-map.json)

| Surface                      | Desktop and mobile inventory                                                                                                      | D36 implementation decision                                                                                                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editor and design            | S08 `22:560`, `41:412`. S08b `41:558`. S09 `30:962`, `44:765`.                                                                    | Keep the opened custom request stable, default rich text to its content direction, and show the Onyx and document-language requirements at selection.                                        |
| Review and export            | S10 `30:1291`, `44:1018`. S11 `30:1445`, `44:1084`. S12 `31:1468`, `44:1149`. S13 `31:1657`, `44:1239`.                           | Show the allowance beside assistant launch and consent. Show ATS blockers before downloading with additional findings expandable. Keep desktop mode switches available while Export is open. |
| Job, translation and history | S19 `33:1857`, `47:1365`. S20 `33:1997`, `47:1425`. S21 `33:2204`, `47:1531`. S22 `34:2253`, `47:1639`. S23 `34:2445`, `47:1703`. | Link job tailoring and translation from the editor and guided review, keep the initiating CV explicit, and place History directly in the phone and tablet toolbar.                           |

### Editor and export verification

- Recovery references include stale suggestions `51:601` and `120:10498`, assistant unavailable `52:1255` and `120:10735`, usage limit `52:1391` and `120:10787`, ATS blockers `581:33591` and `581:33671`, PDF preparing `51:759` and `52:7969`, failure `51:1115` and `120:10593`, ready `258:33035` and `259:16056`, translation review `80:30744` and `80:30897`, and restored History `258:31308` and `259:15115`.
- The affected browser specs collected 51 tests across three configurations. The standard runner applies migrations, so Chromium used synthetic API responses and installed fonts. The downloaded PDFs matched the editor's checked revision in both languages, and guided review reported the same hashes. English generated 16,824 bytes and Arabic generated 29,421 bytes. Text extraction recovered the sample text and Latin digits in both languages. Local click to download took 52–57 ms with a prepared preview.
- Inspected the editor, guided review, consent, language and export in Arabic RTL and English LTR at 1440 and 390. Also exercised Arabic at 1366 × 768 and History at tablet width. Chromium covered the usage change from 3 to 2, zero-allowance PDF, the same-CV return links, Word availability and desktop tab and shortcut switching.
- Unit coverage includes custom request identity, exhausted and unlimited allowances, revision-specific and expandable findings, PDF retry, Word requirements, Arabic filenames and saving before navigation. Full web suite passed 2,240 tests. Repository-wide `validate:static` stopped on the pre-existing formatting issue in `Planning/roadmap/tasks.md`.

## Guided builder

B-C02 and B-C03 apply. Inventory references are S05 `28:769`, `43:668`, S08 `22:560`, `41:412` and S08b `41:558` for phone preview. The authorized Sirawise 2.0 connection returned page metadata. Screen inspection used the running app and its shared controls. [Inventory](../../context/design/figma-map.json) · [Sirawise 2.0](https://www.figma.com/design/GsKR9eVJQz0ICAAlPbovRE)

- Keep the same named step links above the form at every width. Wrap them into two rows on phones so every step can be found without opening a sheet.
- Use 20 curated role families with Arabic and English title aliases and small spelling corrections. Show chips in the CV language, guide users toward 8 to 10 skills and keep manual entry available. Place manual entry before the selected list so it stays within reach as the list grows.
- Chromium passed the four guided cases at 390 and 1440 px and the two additional cases at 1366 × 768. The browser used synthetic API responses because the standard runner provisions and migrates a database. Verified a tap on phone and keyboard activation on desktop, separate CV and interface languages, zero skills before selection, and only the selected and manually entered skills in the saved fixture.
- Inspected the job-title and Skills steps in Arabic RTL and English LTR. All named links and the footer fit the viewport, and the form had no horizontal overflow.

### Owner follow-up on Start and guided preview

- B-C02/B-C03/B-C11. The Start limit states are [desktop `80:30155`](https://www.figma.com/design/K3UTevGCFBhsoSLXH7BDni?node-id=80-30155) and [mobile `80:30478`](https://www.figma.com/design/K3UTevGCFBhsoSLXH7BDni?node-id=80-30478). The phone preview reference is [S08b `41:558`](https://www.figma.com/design/K3UTevGCFBhsoSLXH7BDni?node-id=41-558). Screen inspection used the running Sirawise 2.0 implementation.
- D36. Give Start equal columns and fit the sample to the preview's usable width and height. Fit other guided previews to width, with scrolling and zoom inside the preview. The Arabic sample measured 493 px wide at 1150 × 930. Inspected Start, guided steps, and review in both languages at 1440 × 900, 1366 × 768, 1150 × 930, and 390 × 844.
- D05/D18/D40. The usage query counted every saved base CV, including bases in Trash, and returned that total alongside Start's one-slot limit. Linked copies, revisions, and unsaved import drafts do not enter that count. The usage view now reports occupied plan slots. Start shows the shared limit notice and a Documents link when full. Admission still receives the retained base count, and AI usage still comes from the ledger.
- Static validation, 2,273 web unit tests, and 21 focused API unit tests passed. Ten affected Chromium cases used synthetic responses and installed fonts, including phone preview focus, resize, over-limit recovery, and the downloaded PDF matching the checked revision. The standard browser runner and database-backed API suites require a disposable PostgreSQL database.

### Final UX · Account access and dashboard

- D36 · S02/S03/S14. Keep the credential form first and the primary action full width. Put recovery on the password label row while preserving field, visibility toggle and recovery focus order.
- D36 · S17 and adjacent dashboard routes. Give each navigation surface one current item. Use one Documents title and New dialog entry with peer Create and Upload choices. Keep search beside a counted Filters button on phones.
- D36 · Dashboard states. Reveal Trash bulk actions on selection and reserve danger styling for confirmation. Remove the complete Career information indicator and align Settings with the shared page edge.
- D36 · Account menu. Move the flag-gated Style lab entry into Account across signed-in layouts and keep the public homepage entry.
- Verification. 155 focused web tests passed. Read-only Chromium checks passed for the nine requested surfaces in Arabic and English at 1440 × 900 and 390 × 844. Separate checks covered the phone password focus order, counted Filters and New dialog, and the signed-in homepage header. The updated browser specs remain unrun.

### Final UX · Guided builder and download

- D36 · Create entry. Open the job-title step from Create. Check the base-CV allowance before the form enables and send the first title with the existing create request on Next. Keep the attempt and the resulting CV ID in the current history entry to guard against a second submission or reload.
- D36 · Guided steps. Use two wider desktop panes and one named, selectable step control on phones. Open the review preview in the existing preview sheet. A guided finding link offers a direct return to Review after editing.
- D36 · Download. Keep PDF first, Word secondary, and the current ATS state, completion, free plan, and action blockers visible. Put file naming, nonblocking findings and detailed Word requirements in More options. After downloading, keep the saved CV reachable from My documents.
- Verification. Headless Chromium on the running local server covered Arabic then English at 1440 × 900, 1366 × 768 and 390 × 844. Review fit the viewport at all sizes. The phone sheet opened and editor export showed ATS and collapsed file naming. The demo base-CV allowance blocked before typing. Load, reload and Back sent zero create requests. The live run left double-submit, PDF download and Word download unverified. The affected browser specs were updated.

### Guided review corrections and import review

- D36 · B-C02/B-C03/B-C11. Reuse the guided step frame before the first save so headings, progress and footer actions keep their positions. On phones, open the sample in the preview sheet and keep both entry choices within the first viewport.
- D36 · B-C11. Keep the free plan and download blockers visible. Show exhausted AI usage in More options because it does not block export. Give unavailable Word exports a visible reason.
- D36 · B-C02/B-C11/A01. Put import fields ahead of bulk actions and extraction details. Keep the progress count, Leave, Discard, text assistance, and the source accessible from the review. Clear focused controls above the measured sticky footer.
- D36 · B-C02/A01. Sort fields by required attention and fold exact confirmations with a count. Compare the complete CV-only request body in the review test and keep the existing separate approvals and save choices.
- Verification. Headless Chromium on the existing local server covered Arabic then English at 1440 × 900, 1366 × 768 and 390 × 844. Both approved synthetic PDFs opened in review. Phone fields cleared the sticky footer and the original opened in one tap. The walkthrough stopped before saving a CV.

### Owner review fixes · parts 1 and 2

- D36 · Review. Open the parsed-text mode directly from a finding and keep the selected finding when its report is current. Use the shared control and secondary boundaries to distinguish navigation from keeping a finding. Shorten the three visible tab labels while retaining their accessible names.
- D36 · Editor. Scroll section tracks at their natural tab widths and reveal keyboard focus. Keep the selected accent through hover and focus in Write, Design and Review. Use the typography-specific Arabic label in CV and letter Design.
- D36 · Applications. Give Calendar the shell’s reading scroll. Keep the board’s horizontal rail on phones and let the page own vertical scrolling. Use readable stage and shortcut foreground tokens and keep the full menu within the viewport.
- D36 · Phone controls. Use the shared modal for entry editing, with focus restored to the entry. Use inset bottom-navigation outlines and preserve 44 px touch areas for application tabs, Insights legend buttons and section headings.
- D36 · Insights. Preserve link semantics for the missing-source action and suppress the native-button mismatch.
- Verification. The populated Review was checked in headless Chromium at 1440 × 900, 1366 × 768 and 390 × 844 in Arabic and English, light and dark. Local unit tests passed. The affected browser specs require the synthetic browser test database.

### Owner review fixes · part 3

- D36 · Applications. Use distinct stage groups with a quiet stage marker. Keep the saved collapse preference. Show the localized follow-up date in lists and cards and keep the user's note on the application detail.
- D36 · Trash. Put Empty trash beside the title and swap Select all for bulk actions on selection. Use soft green for restore and soft red for permanent-delete entry points. Reserve solid red for confirmation.
- D36 · Review and homepage. Show the full Arabic AI tab label when it fits, with AI in narrower panels and the full accessible name. Restore the homepage language-choice boundary to its previous appearance.
- Verification. Headless Chromium on the running server covered Arabic and English at 1440 × 900, 1366 × 768 and 390 × 844 with 14 active applications, 20 across all six stages, and 11 Trash items. Browser-only fixtures covered one and zero items. Four full-page homepage screenshots matched the previous captures pixel for pixel. The affected browser specs were updated for CI.

### Owner review fixes · part 4

- D36 · Applications and settings. Align saved text to the interface edge while preserving its reading direction. Use shared rounded stage groups and a compact three-column Insights summary. Use Latin digits for session relative times through the shared formatter.
- D36 · Job details. Keep short facts compact and give salary, contacts and tags the rail width. Use a direction-aware stage arrow and a consistent timeline header, with dates under titles on phones.
- D36 · Activity. Keep the filter beside the heading, disclose the composer with its draft retained, and separate the saved application note from the timeline. Keep original interview details and protected-event actions.
- Verification. Headless Chromium on the running server covered both locales at 1440 × 900, 1366 × 768 and 390 × 844, including dark mode, 24 browser-fixture events, long mixed-language content, few and empty entries, menu access and focus return. Also checked Documents, Trash, Calendar, Insights and Settings. Screenshots are in /tmp/sirawise-fixes/owner-fixes/part-4/.

### Owner review fixes · 2026-12-17

- D36 · Documents. Group list rows on the shared table surface, put saved language beside the name, and use the available width for the linked application and edit time.
- D36 · Application details. Center each fact and use compact quiet edit buttons with the shared touch target. Give stacked Next step actions equal widths on phones.
- D36 · Editors. Share the inset section track and divider across CV modes and letter Design. Keep the mobile Design sheet inside the editor viewport.
- D36 · Auth recovery. Give resend priority, pair it with a quiet sign-in link, and keep delivery and expiration guidance in plain text.
- Verification. Headless Chromium on localhost used the demo account read-only and a browser-only fixture for independent letter design. Arabic and English were checked at 1440 × 900, 1366 × 768, 390 × 844 and 1900 × 950, with additional dark captures. Maximum fact center offsets were 0.5 px in Arabic and 0 px in English. The visible pencil measured 32 px and its touch target measured 44 × 44 px. Screenshots are in `/tmp/sirawise-fixes/owner-fixes/round-2/`. Updated browser specs require the synthetic browser test database.

- D36, owner review 2026-12-17. The start-choice dialog uses its close control, Escape and backdrop dismissal. The redundant footer Cancel was removed.

### Documents owner review · 2026-12-17

- D36 · Identify the main CV in grid, list and CV choices. Show a copy’s saved main CV name and kind. Feature the most recently edited main CV and retain the existing fallback for an account without one.
- D36 · Put CV kind and counts in the existing Filters sheet alongside sort, view and tags. Show the filter for libraries with both kinds and scope bulk selection to visible results.
- D36 · Let the shared tab track grow with its controls and preserve the inset. Put the cover-letter count before the Beta badge in visual and accessible order.
- Verification · The owner-server document review uses the demo account read-only and intercepted synthetic libraries. Screenshots cover Arabic and English, light and dark at 1440 × 900, 1530 × 900, 1900 × 950 and 390 × 844 in `/tmp/sirawise-fixes/owner-fixes/round-4/`. The isolated integration cases exercise same-account names, a trashed main CV and a cross-account legacy link.

### My documents family folders · 2026-12-17

- D36 · Use design B for main CVs with copies or letters. Show up to three recent rows and attach each matching job letter once. Keep short covers at their natural height and open the existing family view for the full group. Use a wide card for a lone standalone main CV and compact cards when there are several.
- D36 · Keep list view flat for scanning and selection. Search, tags and Copies also show flat matches. Grid selection applies to visible checkboxes. Trash confirms that other copies and letters stay in the library, and the existing Undo restores the selected documents.
- D36 · Retire featured cards and library page rendering. Use one in-memory family index per loaded list and keep the existing PDF download. The family sort uses the newest document edit in each family.
- Verification · For the intercepted 2,300-document list with 200 folders, headless Chromium showed the first card in 6.48 s with the saved previous UI modules and 2.17 s with folders. Scroll frame p95 was 103 ms and 27 ms respectively in this local run.
- Verification · Reviewed Arabic and English, light and dark, at 1440 × 900, 1530 × 900, 1900 × 950, 1366 × 768 and 390 × 844. The demo list contained 173 documents. The neighboring folder rows aligned within 1 px, sampled phone row targets measured at least 58 px high, and cancelling bulk Trash retained only the three visible selections. Captures are in `/tmp/sirawise-fixes/owner-fixes/round-9/`.

### My documents library views · 2026-12-17

- D36 · S17, B-C02 and B-C03. Default to flat, compact Grid when no view preference exists. Keep Folders and List available, honor saved choices, and use the same default in phone Filters.
- D36 · Keep the job-copy action in the main CV menu and align selection with the other compact card actions. Keep the direct action in the family view.
- D36 · Use compact cards for standalone documents below the folders and show the section heading when both groups are present.
- D36 · Let family timestamps wrap on phones so the full time stays readable.
- Verification · Headless Chromium passed 48 view combinations in Arabic and English, light and dark, at 1530 × 900, 1440 × 900, 1366 × 768 and 390 × 844. The demo review covered scroll endpoints, keyboard focus, menu access, remembered choice, empty search and full family timestamps. Compact rows aligned within 1 px in both languages. Captures are in `/tmp/sirawise-fixes/owner-fixes/round-12/`.

### Shared owner audit · 2026-12-17

- J4 · Label the existing Applications import/export menu CSV and keep both commands.
- E3 · Align letter export with the CV export panel and keep the Word explanation readable.
- F1 · Give page, load and offline failures specific recovery while keeping potential private shares neutral.
- F4 · Align the job-copy picker, Trash type and document rename and duplicate wording.
- E2 · Use disclosure rows for letter details and put writing fields ahead of proposal settings. Expanding the recipient inline measured 0.03287 layout shift in both locales at 1530 × 900.
- F2 · Give irreversible actions danger styling and name applications, passkeys and versions in their confirmations.
- D6 · Keep desktop sort and view controls available beside the CV kind selector.
- J5 · Name all three unsuccessful Arabic outcomes in the shared stage vocabulary.
- F5 · Keep recovery actions in reading order and verification instructions at the reading edge.
- D12 · Use the editor section tab track for import review and keep source navigation separate and stable during section changes.
- R1 · Use Edit for existing education, skill, language and certificate entries.
- E5 · Render synthetic letter samples in the existing template renderer.
- E8 · Label both date fields visibly and preserve single dates and validation.
- E11 · Label consecutive whole-CV findings together and explain counts when rules are grouped.
- D14 · Give standalone letter status its own folder-row column.
- R8 · Name the sole missing contact field from the same values as the completeness score.
- F3 · Put the partial import warning before sections and the conflict recovery above the save action.
- R5 · Keep the contact edit pencil in read mode.
- J16 · Present the saved interview date, time and zone as direction-isolated units.
- D3 · Keep Copy for a job in the eligible CV menu and use a singular family heading for one copy.
- D9 · Keep Trash rows in one bordered list with dividers.
- J7 · Wrap the employer and role separately in calendar agenda entries.
- J8 · Use one role title in postings and align the saved description to its reading edge.
- J14 · Hide the group toggle when no stage group is visible and preserve collapse preferences.

### Final design audit · single screens

- D1 · Hide Create when the base-CV allowance is exhausted and keep Upload and the allowance notice available.
- D4 · Use one focusable empty state and one return action when a CV family is missing.
- D5 · For unsupported files, show the rejected file and one primary Choose another file action.
- E1 · Show Restore only after the selected version loads. Keep preview and recovery available while the version is pending or failed, with the phone return control above the notice.
- E4 · Offer one retry for a shared desktop PDF check and parser failure. Hide stale finding controls and keep standalone recoveries.
- J2 · Show the existing first-job and CSV actions in empty Insights.
- J3 · Give each contact detail a labelled row with normal reading direction for saved text.
- R3 · Confirm that two-step sign-in is on, offer one Done action and preserve backup-code copy and download.
- R14 · Use a neutral post-request title and the existing help route without exposing request status.
- J18 · Give the Insights calculations disclosure the same caret as other expandable cards.
- D7 · Give the name the unused Application column space in lists with no linked applications.
- D8 · Match document loading placeholders to the shared grid and compact list layouts, including the live card's existing icon size.
- D11 · Group the safe import-review actions and separate the destructive Discard item from them.
- E9 · Keep basic photo controls visible and put geometry and decoration under More options. Scroll the expanded popover within the viewport without moving its anchor.
- E12 · Explain unavailable writing help with a compact info alert while keeping writing and export available.
- J6 · Explain how Sirawise uses pasted job text below the input and keep the web-reading hint on Link.
- J9 · Wrap CSV review details in a narrower column and preserve keyboard-accessible overflow for wide files.
- J10 · Keep the CV selector as the only source heading in the job workspace.
- J11 · Label the job phrase action Show in CV and preserve source text and approval behavior.
- J12 · Name and label the optional documents sent with an application.
- J13 · Replace the Add a note trigger with one labelled composer and return focus when it closes. The inline timeline still moves as the composer expands.
- J17 · Keep the localized date pattern visible in a blank date field.
- R9 · Explain the empty career record once above the category cards.
- R11 · Name the account deletion review in the page and browser titles and preserve its Privacy navigation.
- Trash selection · The second row was checked immediately, but its checkmark started at zero opacity. The shared checkbox now paints the checkmark on the same frame as the count.

### Final design audit · phone breakage and owner decisions

- P03 · documents-row-menu — Bound the row action menu to the phone workspace and keep the final command reachable by scrolling or keyboard.
- P05 · import-review — Wrap review section labels and put save actions after the fields on phones.
- P06 · import-source — Wrap review section labels above the source controls.
- P07 · import-menu — Wrap review section labels while keeping secondary actions available.
- P08 · import-partial — Keep partial review fields clear of the action bar and wrap the section labels.
- P09 · cv-write — Wrap the shared Write section track on phones and bound its vertical scroll.
- P10 · cv-offline — Wrap the shared Write section track on phones and bound its vertical scroll.
- P11 · cv-locked — Wrap the shared Write section track on phones and bound its vertical scroll.
- P12 · cv-blank — Wrap the shared Write section track on phones and bound its vertical scroll.
- P13 · cv-contact — Wrap the shared Write section track on phones and bound its vertical scroll.
- P14 · cv-write-expanded — Wrap the shared Write section track on phones and bound its vertical scroll.
- P15 · cv-section-summary — Wrap the shared Write section track on phones and bound its vertical scroll.
- P16 · cv-section-experience — Wrap the shared Write section track on phones and bound its vertical scroll.
- P17 · cv-section-education — Wrap the shared Write section track on phones and bound its vertical scroll.
- P18 · cv-section-skills — Wrap the shared Write section track on phones and bound its vertical scroll.
- P19 · cv-section-languages — Wrap the shared Write section track on phones and bound its vertical scroll.
- P20 · cv-section-projects — Wrap the shared Write section track on phones and bound its vertical scroll.
- P21 · cv-section-awards — Wrap the shared Write section track on phones and bound its vertical scroll.
- P22 · cv-section-certifications — Wrap the shared Write section track on phones and bound its vertical scroll.
- P23 · cv-section-interests — Wrap the shared Write section track on phones and bound its vertical scroll.
- P24 · cv-section-profiles — Wrap the shared Write section track on phones and bound its vertical scroll.
- P25 · cv-section-publications — Wrap the shared Write section track on phones and bound its vertical scroll.
- P26 · cv-section-volunteer — Wrap the shared Write section track on phones and bound its vertical scroll.
- P27 · cv-section-references — Wrap the shared Write section track on phones and bound its vertical scroll.
- P28 · cv-section-menu — Wrap the Write section track and bound the Design section menu to the phone panel.
- P29 · cv-add-section — Wrap the shared Write section track on phones and bound its vertical scroll.
- P30 · cv-section-icon — Wrap the shared Write section track on phones and bound its vertical scroll.
- P31 · cv-entry-menu — Wrap the shared Write section track on phones and bound its vertical scroll.
- P32 · cv-photo-menu — Wrap the shared Write section track on phones and bound its vertical scroll.
- P33 · cv-section-columns — Wrap the shared Write section track on phones and bound its vertical scroll.
- P34 · cv-url-label — Wrap the shared Write section track on phones and bound its vertical scroll.
- P35 · cv-rich-formatting — Wrap the shared Write section track on phones and bound its vertical scroll.
- P36 · cv-rich-alignment — Wrap the shared Write section track on phones and bound its vertical scroll.
- P37 · cv-entry-move — Wrap the shared Write section track on phones and bound its vertical scroll.
- P38 · cv-history-preview-error — Retain the earlier in-flow Back to panel control above the version error (E1).
- P39 · applications-calendar — Allow the agenda interview row to grow with long names on phones.
- P40 · applications-import — Wrap the CSV steps within the import sheet.
- P41 · application-add — Reserve scrollbar space beside the job link input on phones.
- P42 · application-paste — Reserve scrollbar space beside pasted job text and keep Link and Paste at the same height on phones.
- P43 · application-applied — Wrap selected CV and letter labels in the phone submission dialog.
- P44 · application-attach — Wrap selected document labels in the phone attachment dialog.
- P45 · application-next-step — Use a wrapping note field on phones and preserve the single-line desktop field.
- P46 · applications-csv-paste — Wrap the CSV steps in the pasted-file flow.
- P47 · applications-csv-mapping — Fit the mapping columns and samples within the phone sheet.
- P48 · applications-csv-review — Show preview row values with their headers in a vertical reading order on phones.
- P49 · application-contact — Retain the existing full-width labeled contact field and short example (J3).
- P50 · applications-board-screening — Wrap long role and employer names in phone board cards.
- P51 · application-board-close — Bound the Close outcome menu to the phone workspace above the navigation.
- P52 · career — Wrap the Career information section index on phones and keep all section links available.
- P53 · career-section-index — Wrap the Career information section index on phones and keep all section links available.
- P54 · career-loading — Wrap the Career information section index on phones and keep all section links available.
- P55 · career-empty — Wrap the Career information section index on phones and keep all section links available.
- P56 · career-contact — Wrap the Career information section index on phones and keep all section links available.
- P57 · career-expanded — Wrap the Career information section index on phones and keep all section links available.
- P58 · career-summary-edit — Wrap the Career information section index on phones and keep all section links available.
- P59 · style-lab — Give the docked workspace Style lab more room for its scrollable controls on phones.
- P60 · style-lab-advanced — Keep advanced options and the footer reachable in the phone Style lab.
- P61 · style-lab-gallery — Keep the gallery settings reachable in the phone Style lab.
- F1 · Use the app shell for signed-in missing and unavailable routes, including invalid template PDF names. Missing and hidden shares use the same recovery; a share that already loaded can show its unavailable message.
- Owner decision 2026-12-18 · Use the primary green Confirm action for uncertain import fields with the same approval checks.
- Owner decision 2026-12-18 · Show location scrolls to line or field evidence and briefly highlights its bounds. Page or section hints remain available when exact evidence is missing.
- Owner decision 2026-12-18 · Add browser assertions for layout shifts including recent input, clipped labels, horizontal overflow and dashboard alignment.
- Owner decision 2026-12-18 · Correct the Folders count fixture and reconcile the Arabic action labels and recovery copy tests with the current catalogs.
