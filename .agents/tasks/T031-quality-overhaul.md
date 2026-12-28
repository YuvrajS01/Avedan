# T031 — Quality overhaul: output correctness, trust, accessibility

**Status:** READY_FOR_REVIEW (2026-12-28)
**Priority:** P0
**Depends on:** T021–T030
**Decisions:** D057–D064

## Fixed defects

- Document scan bent page content instead of correcting perspective.
- Signatures photographed on paper were not trimmed or cleaned.
- Transparent images turned black in JPG.
- Creating a batch ZIP killed the per-file downloads and previews.
- The app showed a blank page offline after one visit.
- Batch counted files that failed their checks as "passed".
- Example presets were shown as "Verified".
- Templates were ignored while a form preset was active.
- Names containing dots (`john.smith.jpg`) lost their extension.
- 200 × 260 px targets were cropped at 3:4 and slightly stretched.
- Scaled-down signatures reported the wrong size in the checks list.
- The camera could stay on when leaving during the permission prompt.
- Browsers that cannot encode WebP produced mislabelled PNG files.

## Added

- Paste from clipboard, rotate, wheel/pinch/keyboard zoom, redo, "Adjust" from the result.
- Batch progress, stop, remove file. A4 document templates and page-shape hint.
- DPI in exports, low-resolution hint, plain-language input problems.
- Skip link, focus moves to each new screen, page titles, keyboard-movable corners, stronger text contrast, error boundary.
- Browser tests, CI workflow, README, PNG app icons.

## Not verified

- Real phones, Safari and Firefox (only desktop Chrome was driven).
- CI has not run on GitHub yet.
