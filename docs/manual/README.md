# PharmAxis User Manual

- `PharmAxis-User-Manual-v1.1.docx` — editable Word version (132 pages, 107 figures).
- `PharmAxis-User-Manual-v1.1.pdf` — the same manual as PDF. A copy is served in the app at `/help/PharmAxis-User-Manual.pdf`.

Version 1.1, 8 December 2026 (1.0 the same day). Covers the web release with Help & Support and PharmAxis for Android 0.1.0 (build 1).
The in-app Help Centre is generated from the same chapter sources: `pnpm help:content` (see `source/help-export.cjs`).
After rebuilding, copy the PDF to `apps/web/public/help/PharmAxis-User-Manual.pdf` and bump `VERSION` in both `build.cjs` and `help-export.cjs`.
Screenshots were taken from the running application with the local demonstration data.

## Regenerating

`source/` holds the generator (docx-js 9, Python, LibreOffice):

- `c1.cjs`–`c6.cjs` — chapter text; `doclib.cjs` — building blocks; `build.cjs` — cover, document information, contents and assembly.
- `fixfields.py` turns the contents placeholders into Word `PAGEREF` fields; `pagemap.py` reads heading pages from a first PDF pass; `uno_toc.py` exports through LibreOffice.
- `make.sh` runs the two passes.

The screenshots (`img/*.jpg`, 1600 px web / 720 px Android) and `dims.json` (`identify -format '"%t":[%w,%h],' img/*.jpg`) are not committed;
they are embedded in the DOCX (`word/media`). Put them in `source/img/` before running `make.sh`.
When the application changes, retake the affected screenshots and update the matching chapter text.
