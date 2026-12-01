# PDF import layout fixtures

The app PDFs use Forme 0.31.0, the bundled Noto Sans Arabic 2.009 font, and the local Noto Sans fallback. The mixed app PDF uses the two-column Azurill template. LibreOffice exports the synthetic Word-compatible DOCX in this directory. The native directory contains the Chromium PDFs and original HTML.

The source resumes and native HTML define the expected text and field associations. The manifest records the producer and SHA-256 of each PDF. The rotated text fixture tests that a quarter turn preserves the text and reports complete coverage.

The Chromium review fixture uses a three-cell RTL table and a detached month. The scan fixture has a raster page and selectable footer. The mixed fixture has both pages. Regenerate these three fixtures with `pnpm --filter @reactive-resume/tooling fixtures:pdf-import --record-browser` and the installed Chromium.

Exports from Word for Windows, Word for macOS, Google Docs, and Canva remain open. Keep the source documents, versions, fonts, hashes, and independently authored expectations.

These fixtures cover PDF import and ATS reading. A04 and A05 retain their independent export gates.
