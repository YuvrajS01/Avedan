# Architecture & Product Decisions

## D001 — Client-side image processing

**Decision:** All core image processing runs in the browser.

**Reason:** Government application photos/signatures are sensitive personal data. The app's primary trust proposition is that images do not need to leave the user's device.

## D002 — Requirements are configuration data

**Decision:** Form requirements are represented as typed data objects.

**Reason:** Exam/application requirements change independently from processing algorithms and UI.

## D003 — Presets need source metadata

**Decision:** Every public form preset carries authority, source URL/reference, and last-verified date.

**Reason:** Stale application requirements can cause real-world submission problems.

## D004 — No acceptance guarantee

**Decision:** Validation is described as technical compatibility guidance, not official acceptance.

**Reason:** The downstream portal may enforce undocumented or changing rules.

## D005 — Processing engine separate from UI

**Decision:** Pure processing functions should not depend on React components.

**Reason:** Makes unit testing, worker execution, and future reuse much easier.

## D006 — Optimize to constraints

**Decision:** The compressor prioritizes satisfying required format/dimensions/file-size constraints while maximizing quality.

**Reason:** Users care about the portal's constraints, not JPEG quality numbers.

## D007 — Advanced features are progressive enhancement

**Decision:** Face guidance, background removal, and ML-based checks should not block basic photo preparation.

**Reason:** Core utility should remain fast and broadly compatible.

## D008 — Hash-based navigation without a router library

**Decision:** The shell uses a small hash router (`src/app/routes.ts` + `useHashRoute`) instead of React Router or similar.

**Reason:** The MVP has five flat views; a router dependency adds bundle weight without UX benefit. Browser back/forward still works via `hashchange`. Revisit only if nested routes or URL state are needed.

## D009 — Toolchain: Vite + React 19 + Vitest, no UI framework

**Decision:** Build with Vite 7/TypeScript strict, test with Vitest + jsdom + Testing Library, style with plain mobile-first CSS custom properties (no Tailwind/component library).

**Reason:** Matches the recommended stack in the technical architecture, keeps dependencies minimal, and keeps processing code free to be framework-independent.

## D010 — Canvas creation is injectable in processing code

**Decision:** All canvas-creating processing functions accept a `CanvasFactory` parameter (defaulting to `document.createElement('canvas')`).

**Reason:** Unit tests can verify crop/resize/encode behavior without a real canvas implementation (jsdom has none), and the same seam will allow OffscreenCanvas inside a Web Worker later without rewriting the engine.

## D011 — Processing errors are typed codes, not raw exceptions

**Decision:** The processing layer throws `ProcessingError` with stable machine codes (`unsupported-type`, `empty-file`, `decode-failed`, `encode-failed`, `invalid-input`, `canvas-unavailable`) and user-actionable messages.

**Reason:** Keeps error UX (per UI spec: tell users what to do next) decoupled from failure mechanics, and lets the UI layer map codes to copy without parsing messages.

## D012 — Optimizer takes an injected encoder function

**Decision:** `optimizeEncoding` receives an `EncodeAt(quality, scale)` callback instead of touching canvases directly; `createCanvasEncoder` is a thin adapter.

**Reason:** The search logic is unit-testable with deterministic fake codecs, the same optimizer serves any encoder (canvas now, OffscreenCanvas in a worker later), and dimension-reduction policy stays explicit via `allowedScales` rather than hidden inside the loop.

## D013 — T004 ships generic example profiles, not form presets

**Decision:** The photo flow's requirement selector offers a few generic example profiles (portrait 3:4, square 1:1, small exam photo) plus custom fields, explicitly labeled as unverified examples. Authority-backed presets with source/verification metadata remain T008.

**Reason:** The photo flow needs data-driven targets now (FR-01/D002), but shipping unverified "presets" would violate D003/D004. Generic templates avoid implying official endorsement.

## D014 — Crop state maps viewport to source pixels via pure math

**Decision:** The cropper renders pan/zoom as CSS transforms over a cover-fit image and derives the source-pixel crop rect with pure functions (`cropMath.ts`) only at confirm time.

**Reason:** Keeps per-frame interaction cheap (no canvas redraws while dragging), keeps all geometry unit-testable without a DOM canvas, and produces an exact source rect for the engine pipeline.

## D015 — Signatures fit within dimensions; never upscaled

**Decision:** Signature outputs are resized to fit *within* the required box while preserving their natural post-trim aspect ratio, and small sources are never enlarged.

**Reason:** Trimmed signatures have unpredictable aspect ratios; forcing exact dimensions would distort strokes, and upscaling degrades quality. Photo outputs keep exact-dimension semantics because portals mandate them there.

## D016 — Shared result model for all asset flows

**Decision:** `ProcessedAsset`/`ValidationCheck` live in `domain/jobs/result.ts` and one shared result component renders metadata, checks, and download for every asset type.

**Reason:** Photo and signature flows must stay consistent (FR-07) without duplicating UI, and future asset types (thumb impressions, documents) plug into the same contract.

## D017 — Validation engine follows the spec result shape verbatim

**Decision:** `validateOutput` emits the exact check/result shape from `.agents/specs/VALIDATION.md` (`pass`/`attention`/`not-run`), reports all four categories deterministically (unconstrained ones as `not-run`), and supports `exact` vs `within` dimension modes.

**Reason:** A single deterministic engine keeps photo/signature semantics explicit, makes the no-guarantee language testable, and gives T010's advisory checks a ready-made place to land.

## D018 — Camera capture reuses the file intake path

**Decision:** Captured camera frames are encoded locally to a JPEG `File` and passed through the same intake function as uploads, rather than introducing a separate camera pipeline.

**Reason:** One processing path means one set of guarantees (crop → optimize → validate → download), simpler tests, and zero new privacy surface: frames only ever exist in local canvases/blobs.

## D019 — Seed presets are illustrative until manually verified

**Decision:** The preset registry ships only clearly-labeled illustrative templates with full verification metadata (authority, source URL, last-verified date). Real exam/recruitment entries are added only after manual verification against official sources.

**Reason:** Shipping plausible-looking but unverified "official" values would violate D003/D004 and could cause real submission failures. The schema and freshness UI make stale or unverified data visible instead of authoritative.

## D020 — Canvas re-encode is the EXIF stripping mechanism

**Decision:** All exports are produced by decoding the source, drawing it to a canvas and re-encoding via `toBlob`; original file bytes are never copied to output.

**Reason:** Browser canvas re-encoding does not carry EXIF/GPS metadata into the result, satisfying the privacy spec's metadata-stripping goal with zero extra dependencies or code paths.

## D021 — Service worker caches static shell only

**Decision:** The service worker precaches the app shell and uses stale-while-revalidate for same-origin GET requests only; cross-origin and non-GET requests bypass caching entirely.

**Reason:** Guarantees no user image data can ever enter a cache while keeping the full client-side flow available offline after first load.

## D022 — Crop box sizing lives in pure math, not CSS width/max-height

**Decision:** The crop box is sized via `cropBoxStyle()` in `cropMath.ts` (`aspect-ratio` plus `width: min(100%, calc(60vh * ratio))`); `.crop-box` CSS no longer sets `width` or `max-height`.

**Reason:** `width: 100%` combined with `max-height: 60vh` silently broke the target aspect ratio whenever the derived height exceeded the viewport cap (typical for portrait targets on desktop). The visible box then had a different ratio than the export target, and exact-dimension resize distorted faces. Sizing in pure math keeps FR-04 (cropper maintains target aspect ratio) testable and layout-independent.

## D023 — Visual redesign: token system, real dark theme, step-scoped chrome

**Decision:** All UI styling is driven by design tokens in `src/styles/global.css` (`:root` light values, `[data-theme="dark"]` overrides). Theme is a two-state toggle (light/dark) initialized from `prefers-color-scheme`, persisted in `localStorage` under `avedan-theme`, and applied pre-paint by an inline bootstrap script in `index.html` to avoid flashes. The requirements panel renders only on intake/choose steps; crop/camera/result screens carry the target in their own context instead. The signature draw canvas intentionally keeps a light "paper" surface in both themes because signature output must be dark ink on a light background.

**Reason:** A single token source keeps both themes feeling like one product and makes contrast/hierarchy auditable. Step-scoped chrome follows the progressive-disclosure principle (only controls relevant to the current step) and fixes the hierarchy problem of a settings panel appearing above the page heading. The paper canvas avoids an invisible-ink failure in dark mode without complicating the processing pipeline. Two-state theme (instead of a three-state system option) was chosen for simplicity; first visit still respects the OS preference.

**Consequence:** Test copy updated in two places only — the result-screen reset button was renamed from "Start over" to "Make another" (PhotoView.test, SignatureView.test assert the new name); all other tested labels, roles, and flows are unchanged.

## D024 — Visual identity: "Document Desk" editorial aesthetic

**Decision:** The UI commits to a paper-and-ink identity: OKLCH tokens tinted toward green ink (light = warm paper, dark = deep green-charcoal), Fraunces Variable for display type and Public Sans Variable (a typeface designed for government use) for UI text, self-hosted via Fontsource so the PWA stays fully offline. The home screen is an editorial numbered index with hairline rules instead of card grids; the photo flow gains an Add → Frame → Ready stepper; the result preview is presented as a printed photograph (matte frame + caption). One orchestrated staggered entrance per view (`rise`, ease-out-quint), disabled under `prefers-reduced-motion`.

**Reason:** The redesign brief asked for a calm, trustworthy document tool that still feels deliberately designed. A serif display face gives quiet authority without marketing energy; Public Sans reinforces the civic-document context; hairline-index navigation removes the generic "SaaS card grid" look. Fonts are the only new dependencies and are static assets, not code.

**Consequence:** No behavior, processing, or accessibility changes — all 160 tests pass unchanged. `color-mix`/OKLCH require a modern browser (2023+), matching the existing canvas/getUserMedia baseline.

## D025 — SaaS application shell: 2-column desktop, single-column mobile

**Decision:** The app shell is a CSS grid with a persistent 272px sidebar + flexible main column on desktop (`--sidebar-width` / `--content-max`), collapsing to a single column on mobile where the sidebar becomes a top bar with horizontal nav. Inside the main, workspaces are also 2-column on desktop: `home-layout` (intro left sticky, index right), `intake-grid` (requirements left, drop zone right), `workspace` (crop stage left sticky, controls right), `forms-layout` (search left, 2-col preset grid right), `result-layout` (figure left sticky, metadata right). The sidebar nav uses outline icons with SaaS active state (soft accent background on desktop, underline on mobile). The main footer is hidden on desktop (sidebar bottom carries the privacy note) to avoid duplication.

**Reason:** The brief asked for a proper SaaS-style webapp that is 2-column on desktop and single-column on mobile. A sidebar + main shell gives the SaaS information architecture while the inner 2-column workspaces keep the primary task (prepare → validate → download) obvious and reduce scrolling on desktop. Sticky panels keep context visible.

**Consequence:** No routing, processing, or test changes — only layout. `160/160` tests still pass; the single brand link / single NavBar avoids duplicate accessible names.

## D026 — Sidebar + single-column content; manual-first requirements with preset autofill

**Decision:** All pages render as sidebar + single column (the 2-col inner workspace grids from D025 were removed). The Photo page leads with a "Load preset" dropdown that autofills the always-visible manual fields (Width, Height, Max size KB, Format) — the fields are the default state and there is no separate "Custom…" mode. The Custom route was removed entirely (`ROUTES` is now Home/Photo/Signature/Forms); the preset dropdown resets to its placeholder after selection so it reads as an autofill action, not a mode switch. Forms page keeps the search bar on top with preset cards stacked below in the body.

**Reason:** Consistency: every page shares the sidebar + single-column rhythm like the signature page (one large card + smaller cards below). Requirement-first editing means the manual fields are always visible and editable; presets are shortcuts that fill them rather than hidden modes. Removing the placeholder Custom route eliminates a dead end.

**Consequence:** `routes.ts`, `NavBar.tsx`, `HomeView.tsx` updated; `src/features/custom/` deleted. Tests updated where they asserted the old flows (routes test dropped `#/custom`; App test uses Forms for the brand-return path; PhotoView custom-dimensions test replaced by a "load preset autofills fields" test). 160/160 tests pass.

## D027 — Signature preview is WYSIWYG (trimmed)

**Decision:** When a signature image is uploaded, the "Check your signature" preview now renders the *trimmed* result (`trimToCanvas` → PNG blob URL) instead of the raw uploaded file; the original file object URL is revoked immediately. If no ink is found at preview time, the raw preview is kept and the friendly `invalid-input` error still surfaces on Continue.

**Reason:** Previously the preview showed the untouched scan/photo — a small signature appeared as a tiny mark floating inside large white paper margins, which read as if the app had padded the canvas with white. Showing the trimmed output makes the preview match the exported file exactly.

**Consequence:** Preview object URL lifecycle unchanged for cleanup (`releaseSessionAssets` still revokes `loaded.previewUrl`, which now points at the trimmed blob). 160/160 tests pass.

## D028 — Result matte hugs the image; caption removed

**Decision:** The result preview no longer renders a `<figcaption>` inside `.result-figure`. The filename and size remain in the meta tiles below. `.result-figure` stays `width: fit-content` + paper-white (`oklch(99.2% 0.004 100)`) with light border and shadow, so the matte always hugs the image. The previous caption's intrinsic width was wider than small signatures and forced the white card to grow, which read as artificial side padding.

**Reason:** The screenshots showed white side-fill that was not in the downloaded file. The caption duplicated data already shown in the meta tiles and, via `fit-content`, stretched the matte. Removing it makes the preview and the download visually identical.

**Consequence:** No processing change; purely presentational. The matte now matches the image exactly.

## D029 — Result matte width is capped to displayed image

**Decision:** `.result-figure` now has `max-width: min(340px, 100%)` and `width: fit-content`; `.result-preview` uses `max-width: 100%` instead of `min(300px, 100%)`. The caption was already removed in D028, but the figure's `fit-content` still used the image's intrinsic width (e.g., 1200px scan) while the image was displayed at 300px, leaving hundreds of pixels of white matte to the right. Capping the figure to the displayed width makes the matte hug the preview on all viewports.

**Reason:** Screenshots showed white side-fill in both the preview (raw upload) and the result (narrow signature 231×100 inside a 278px matte). The matte should match the downloaded file, which has no padding.

**Consequence:** Visual only; no processing change. Preview and result now show identical tight bounds.

## D030 — Signature manual-first requirements

**Decision:** The signature page now mirrors the photo page: a "Load preset" dropdown sits above always-visible manual fields (Width, Height, Max size KB, Format). Selecting a preset autofills those fields; there is no separate "Custom…" mode. Default manual values are 300×100, 20KB, JPEG (matching the Standard profile).

**Reason:** Consistency — every requirements editor is sidebar + single column with one large card on top and smaller cards below; manual fields are always editable and presets are shortcuts, not hidden modes.

**Consequence:** `SignatureView.tsx` now uses `profileFromCustom` like `PhotoView`; tests still expect the initial "300 × 100 px · JPEG · ≤ 20 KB" summary, which the new defaults preserve.

## D031 — Preset loader shows the selected preset

**Decision:** The "Load preset" `<select>` in both Photo and Signature is now controlled (`value={presetSelect}` / `onChange={setPresetSelect}`) and retains the chosen preset label after autofill. Previously it used `defaultValue=""` and reset to `""` on every change, so the placeholder "— Choose a preset to autofill —" remained visible even after a preset had been applied.

**Reason:** Users reported the loader appeared stuck on the placeholder. A preset loader should read as an action that leaves a visible selection.

**Consequence:** No test change needed; the new PhotoView test asserts the autofill via the controlled select.

## D032 — Preview and result mattes match the page background

**Decision:** `.result-figure` (used for both the "Check your signature" preview and the "Your signature/photo is ready" result) now uses `background: var(--surface)` and `border: 1px solid var(--border)` instead of paper-white `oklch(99.2% ...)`. The image itself remains opaque white (draw canvas fills `#FFFEFB`, pipeline `flattenToWhite()`), so the signature's white paper is the image data, while the matte's padding matches the page.

**Reason:** The screenshots showed a wide white card around a narrow signature (the figcaption's intrinsic width stretched the matte, and `fit-content` used the image's intrinsic width). With the caption removed in D028 and the matte capped to the displayed image width in D029, the remaining white was the matte's own background. Matching it to the page makes the image's white determine the bounds.

**Consequence:** Visual only, in both themes. Draw preview already used trimmed PNGs (D027), so preview and download are now identical.

## D033 — Quality intelligence uses deterministic heuristics; face detection deferred

**Decision:** Advisory blur/lighting/contrast hints come from deterministic pixel statistics (Rec.709 luma, mean/stddev, Laplacian variance) computed on a downscaled render — no ML model is downloaded. Face-position guidance remains future work requiring an explicit opt-in client-side model per the PRIVACY spec.

**Reason:** Satisfies T010's optionality/no-blocking/no-external-inference criteria by construction: nothing to load lazily, nothing that can fail the core flow (assessment is wrapped and returns undefined on any failure), zero new dependencies. Skin-tone-based face heuristics were rejected as unreliable and biased.

## D034 — Advisory hints are separate from technical validation

**Decision:** Quality hints attach to `ProcessedAsset.advisory` and render in their own "Optional quality hints" section, never merged into the pass/fail `ValidationResult` nor affecting the download action.

**Reason:** Keeps FR-07 technical checks objective and deterministic, while still giving users actionable guidance (per VALIDATION spec: advisory unless objectively required).

## D035 — Manual edits take precedence over an active form preset

**Decision:** In the photo flow, editing any manual requirement field (width, height, min/max size, format) while a form preset is active via `#/photo?preset=…` now switches the job to the edited manual settings (`manualEdited` flag). Previously `profile` always used the preset profile in that state, so visible edits silently had no effect on the processed output.

**Reason:** Found in the 2026-08-22 MVP release audit (blocker B1). Editable controls that do not affect the result can produce files that differ from what the user configured — unacceptable for a compliance tool.

**Consequence:** Preset context (source link, verification date) remains visible; the target summary now reflects edits immediately. Regression-tested in `PhotoView.test.tsx`.

## D036 — Minimum file size is a first-class manual field

**Decision:** Both photo and signature flows expose an optional "Min size (KB)" field alongside Max. Ranged presets (e.g. exam photo 20–50 KB) autofill both bounds, and switching to generic settings preserves the full range instead of collapsing it to the max.

**Reason:** Found in the MVP release audit (blocker B2). The engine and validation already supported `minBytes`; only the UI dropped it, so outputs below a form's real minimum could pass validation unchecked — PRD §5 lists minimum/maximum bytes under MVP custom requirements.

**Consequence:** The optimizer reports `too-small` with an explanatory note when the minimum cannot be reached naturally. 177/177 tests pass.

## MVP release checkpoint (2026-08-22)

MVP scope (T001–T010) audited against the PRD, specs, and implementation; declared **release-ready**. Engineering gates: typecheck ✓, lint ✓, tests 177/177 ✓, production build ✓. Privacy claims verified against source (no network calls, no analytics). Audit details: `.agents/project/MVP_RELEASE_AUDIT.md`. Two blockers found during audit were fixed (D035/D036). V2 begins at T011 (manual on-device verification gate).

## D037 — Camera stream attaches after the video element mounts

**Decision:** `CameraStep` now attaches the `MediaStream` in an effect keyed on the ready state, after the `<video>` has mounted, instead of inside `begin()` while the state was still `starting` (when `videoRef.current` is always null). Playback start is guarded for environments where `play()` does not return a promise.

**Reason:** Post-release defect report: camera light turned on but the preview stayed blank. The `<video>` only renders in the ready state, so the pre-mount `attachStream` call never found an element; the stream ran with no visible preview. Regression-tested by asserting `video.srcObject === stream`.

**Consequence:** Preview now displays as soon as permission is granted; switch/retry flows re-attach on each transition to ready. 178/178 tests pass.

## T011 outcome (2026-08-22)

Manual verification passed on real hardware; MVP release checkpoint cleared;
`v0.1.0-mvp` tagged and published.

## D038 — Live camera guidance reuses the deterministic quality engine

**Decision:** Capture-time framing hints (T012) are computed by sampling the live video into a ~160 px canvas every 700 ms and running the existing `assessImageQuality` heuristics (`processing/quality.ts`). Hints collapse to one message with priority dark > bright > blurry > flat > good, render as a single advisory `role="status"` line, and never block or gate capture.

**Reason:** Highest-priority V2 item ("camera framing guidance") achievable with zero new dependencies, zero model downloads, and bounded CPU cost — consistent with D033 (no ML until opt-in) and D034 (advisory separate from validation).

**Consequence:** Face-position guidance (T013) will extend the same hint surface once an opt-in detector is chosen.

## D039 — Face guidance uses the native FaceDetector; bundled models deferred

**Decision:** Face positioning assistance (T013) is a progressive enhancement over the browser-native `FaceDetector` API, behind an explicit opt-in toggle ("Face framing") shown only where the API exists. No model is downloaded and no new dependency is added. Guidance derives from bounding-box geometry only (absent / too far / too close / off-center). The bundled-WASM model path is deferred until native coverage proves insufficient; if ever added it must pass the PRIVACY opt-in gate with disclosed payload numbers.

**Reason:** Satisfies V2 priorities 2/3 with zero privacy surface change and bounded CPU cost (detection piggybacks on the T012 700 ms sampling loop, guarded against overlapping runs). Hint priority merges as light/blur > face positioning > contrast, since poor light or blur also makes detection unreliable.

**Consequence:** Head-angle (roll) guidance needs landmarks — deferred with the same privacy gate. Auto-crop pre-positioning from a detected face is deferred to a follow-up so this task changes no crop behavior.

## D040 — Background handling is advisory + opt-in heuristics, no segmentation

**Decision:** Background quality (T014) is an advisory check from border-band uniformity statistics (band 8% of the smaller side, RGB distance ≤30 to the border mean, plain ≥0.6). White-background mode is opt-in per job (`ImageRequirements.background: 'white'`), implemented as an edge-seeded flood fill that whitens only background-like regions connected to the border; enclosed areas and out-of-tolerance subject pixels are never touched. Whitening failures fall back to the unmodified photo, and the result screen labels the effect "best effort — check the preview".

**Reason:** Completes V2 priorities 8–9 with deterministic, testable pixel math and zero privacy surface change. VALIDATION spec requires background checks stay advisory unless objectively measurable — whitening is never claimed as compliance.

**Consequence:** ML matting remains a V3/V4 concern. The requirement field is data, so presets can carry `background: 'white'` later without UI changes.

## D041 — Auto-crop suggestion seeds the initial framing only

**Decision:** When camera face framing is enabled and a face was detected at capture, the crop stage opens pre-positioned via `cropMath.faceFraming()` (face center horizontally centered, at 42% box height, sized to ~55% of the box; zoom clamped to the slider range). The suggestion is applied once after layout measurement and is dismissed by any manual pan, keyboard pan, zoom change, or reset. Without opt-in or detection, nothing changes.

**Reason:** Completes V2 priority 7 while preserving FR-04 (user-adjustable framing): a suggestion must never fight the user. Applying it only before first interaction keeps manual control absolute.

**Consequence:** Canonical placement constants (`CANONICAL_FACE_HEIGHT`, `FACE_TARGET_Y`) are exported for tuning. Head-angle guidance still requires landmarks — unchanged deferral.

## D042 — Signature outputs may scale down; Forms presets reach both flows

**Decision:** The signature pipeline now passes `allowedScales = [1, 0.9 … 0.5]` to the optimizer whenever a file-size constraint exists — legitimate because signature validation already uses `within` dimension semantics — and reports the actually-encoded dimensions. Forms preset cards expose "Prepare signature", and the signature page resolves the preset like the photo page (context panel + autofill + manual-edit precedence per D035).

**Reason:** Closes MVP audit findings I1/I2. PNG encoders ignore quality, so without scaling an oversized PNG had no recourse but "too large". Scaling is only permitted where dimensions are not exact-mandatory; the photo flow never scales (architecture rule).

**Consequence:** Reported metadata matches the downloaded bytes in every case. Presets carrying min-size ranges still surface `too-small` honestly rather than padding.

## T016 outcome (2026-08-22)

MVP audit findings I1 and I2 closed: signature outputs may scale down within `within` semantics (D042), and Forms presets now reach both photo and signature flows. 225/225 tests passing.

## D043 — Physical size derives pixels; validation stays pixel-based

**Decision:** The photo requirements panel offers an optional "Physical size (advanced)" disclosure (mm/cm + DPI, default 300). Derived pixels fill the editable Width/Height fields through the existing `dimensionsFromPhysical` engine math; invalid or partial input changes nothing. Validation continues to check pixels only, and no DPI metadata is embedded in exported files.

**Reason:** Many government forms state photo sizes physically (35 × 45 mm). PRD §5 lists optional physical size/DPI under custom requirements; the engine math existed since T002 but had no UI. Deriving into the standard px fields keeps a single source of truth and avoids a second validation path.

**Consequence:** Presets already carry `physicalSizeMm`/`dpi` in the schema, so future verified presets can prefill these fields without further UI work.

## D044 — Encode/optimize runs in a worker with identical in-thread fallback

**Decision:** The encode → measure → optimize loop moved into a dedicated module worker (`src/workers/process.worker.ts`). The photo and signature pipelines were split into serializable cores (`computePhotoOutput` / `computeSignatureOutput`) that return `ProcessedOutputData` (no object URL), shared verbatim between the worker and the main thread. A client dispatcher (`src/workers/client.ts`) uses the worker only when `Worker` + `createImageBitmap` exist, converts any source to a transferable `ImageBitmap`, transfers it (structured clone, no base64), and silently falls back to the identical in-thread pipeline on any unsupported environment or worker failure.

**Reason:** MVP audit MINOR M4 and the architecture rule that heavy processing should run off the main thread when practical. Splitting the pipelines rather than duplicating them guarantees output parity by construction; the fallback keeps older browsers and the jsdom test environment fully functional.

**Consequence:** `src/processing/*` remains framework-independent — `defaultCanvasFactory` now falls back to `OffscreenCanvas` when `document` is absent, and `encodeCanvas` supports OffscreenCanvas's `convertToBlob`. Object URLs are still created only on the main thread (workers lack `URL.createObjectURL`). The worker bundle is emitted automatically by Vite (`new URL('./process.worker.ts', import.meta.url)`); no new dependencies.

## D045 — Preset physical/background data flows end-to-end; seed registry is owner-ready

**Decision:** `ImageRequirements` gained optional descriptive `physicalSizeMm` and `dpi` fields, and `requirementsFromPreset` now maps a preset's background ('white' only — 'original'/'transparent' never activate whitening), physical size, and DPI into the engine requirements. The photo page prefills the physical-size fields, DPI, and white-background toggle from selected presets (both hash-route and the "Load preset" dropdown), keeping manual-edit precedence (D035). Seed preset data moved to `src/domain/presets/seedPresets.ts` with a written owner verification checklist; one new illustrative template exercises the white-background flag.

**Reason:** T019 prepares the registry so owner-verified official presets (D003/D019) require only data entry. Previously the schema accepted `background`/`physicalSizeMm`/`dpi` but the mapping silently dropped them, so verified presets could not express white-background or physical-size forms.

**Consequence:** Validation remains pixel-based (D043) — physical fields feed UI prefill and requirement summaries (`mm @ DPI`) only. Adding a real preset is now pure data entry in one documented file, validated at load time.

## D046 — Worker jobs carry a watchdog timeout; silence degrades to in-thread

**Decision:** Every processing-worker round-trip (`src/workers/client.ts`) arms a 15-second watchdog. If the worker responds with neither a result nor an error within that window, the client rejects the job and `processWithOptionalWorker` reruns the identical pipeline in-thread. Response/error paths clear the timer; the worker is always terminated afterwards.

**Reason:** A field report of the app hanging on "Preparing your photo…" could not be reproduced in headless Chrome (dev + production preview both completed via the real worker chunk), pointing to an environment-specific stall where a module worker loads but never answers (engine quirk, CSP, extension, or blocked script). In that failure mode neither `onerror` nor a response arrives, so the original promise-based wrapper could wait forever. The watchdog bounds every possible stall without penalizing legitimate long encodes, which finish in seconds.

**Consequence:** Worst case on a stalled worker is one wasted background attempt plus an in-thread rerun — slower, but never stuck. No protocol change; the timeout is not configurable because legitimate jobs are far below it by design.

## D047 — V3 preset engine supports thumb impressions; Forms rendering is data-driven

**Decision:** The preset schema was extended to `photo | signature | thumbImpression` as specified in `REQUIREMENTS_SCHEMA.md` (previously only photo/signature). `FormPreset` now carries optional `thumbImpression?: PresetRequirements`, `PresetAssetKind` includes `'thumbImpression'`, and `PRESET_ASSET_KINDS` enumerates the canonical order. `validateFormPreset` accepts thumbImpression with identical rules (format, pixelSize, aspectRatio, physicalSizeMm, dpi, fileSizeBytes, background) and now requires at least one of the three kinds. `requirementsFromPreset` maps thumbImpression identically (dimensions, aspectRatio, fileSize, background white-only, physicalSizeMm/dpi). `FormsView` iterates over `ASSET_KINDS` to render requirement lines (`Photo:` / `Signature:` / `Thumb impression:` via `ASSET_LABEL`) instead of hardcoded photo/signature branches, and surfaces a thumb-specific hint when the preset defines a thumb requirement. One illustrative preset `example-thumb-kit` (photo 350×450 white BG 20–50 KB + signature 10–20 KB + 240×240 thumb 10–30 KB) exercises the new path; it is clearly labelled illustrative with `lastVerified: 2026-08-20` and `sourceUrl: https://example.gov/kit` and never claims official authority.

**Reason:** V3要 turn Avedan from a generic image-preparation tool into a form/application preparation assistant. The preset must be able to describe photo/signature/thumb requirements, official source, verification metadata and freshness in a data-driven way without hardcoding exam rules into UI. ThumbImpression was already in the spec but missing from the implementation; closing that gap is the prerequisite for the thumb flow (T022), requirement validation (T023) and application kits (T024). Adding only one thumb example keeps the database intentionally small (incremental, per the V3 brief) while proving the engine, UI and tests handle the new kind end-to-end.

**Consequence:** Forms search and freshness badges include the thumb preset; `describeRequirements` already covers the new kind. Validation stays pixel-based (D043). No processing pipeline yet for thumb — T022 will reuse trim/fit-within/optimizer patterns from signature. 250 tests passing (5 new: thumb-only acceptance, thumb mapping, missing thumb → undefined, and two FormsView thumb rendering/search cases); typecheck/lint/build clean.

## D048 — Thumb impression flow reuses signature pipeline with dedicated route and worker kind

**Decision:** Thumb impressions get a dedicated `#/thumb` route, `ThumbView` (upload drag-drop → trimmed preview → result) and `processThumb`/`computeThumbOutput` pipeline. Processing reuses `trimToCanvas` → `computeFitDimensions` (fit-within, never upscale) → `flattenToWhite` → `optimizeEncoding` with `THUMB_ALLOWED_SCALES [1,0.9..0.5]` when file-size constrained → `validateOutput` `within` mode. Worker protocol extended to `ProcessKind 'photo'|'signature'|'thumb'` with `ThumbProcessRequest` and `handleProcessRequest` dispatch; `client.ts` now sends/transfer correct kind. Thumb profiles (`THUMB_PROFILES` 240×240 JPEG ≤30KB, 200×200 PNG ≤20KB) are data-driven like photo/signature; manual edits take precedence over a preset (`D035` pattern) and the preset context banner (name, authority, lastVerified, official source) is identical to other flows. NavBar and routing include Thumb with a fingerprint icon; Forms cards now show both Prepare signature and Prepare thumb buttons data-driven per preset.

**Reason:** Government forms that require a thumb impression need the same technical constraints as signatures (square, ≤ size, within semantics) but with thumb-specific guidance (inked thumb on white paper, dark ink). Reusing the proven signature pipeline avoids duplicating optimizer/validation logic while keeping privacy guarantees (canvas re-encode strips EXIF, no upload, session URLs revoked). A dedicated route keeps the mental model clear (Photo/Signature/Thumb are parallel asset types) and satisfies T022’s acceptance without hardcoding exam rules.

**Consequence:** Photo, signature and thumb now share the same worker/client fallback pattern (watchdog 15s still applies). `FormsView` is fully data-driven for 3 kinds; App shell has 5 top-level routes. 257 tests passing (ThumbView 5 new, App/thumb nav + routes thumb mapping); typecheck/lint/build clean. Application kits (T024) can now aggregate all three kinds.

## D049 — Preset-aware validation helper and explicit result banner

**Decision:** Added `src/domain/presets/helpers.ts` (`requiredAssetKinds` filters `PRESET_ASSET_KINDS`, `assetLabel`, `dimensionModeForKind` exact/within, `presetKindsSummary`) and made `ProcessedResult` preset-aware via optional `preset` prop. When a result was produced under a preset (`#/photo?preset=id`, etc.), the result screen now shows "Validated against {name} · {authority}" + lastVerified + Official source link + "always confirm against the official source" disclaimer directly above the technical checks, in addition to the existing no-guarantee privacy note. The banner derives entirely from the preset object (data-driven) and uses `within` for signature/thumb, `exact` for photo, consistent with D015/D042. Photo/Signature/Thumb views now forward `activePreset` to `ProcessedResult`.

**Reason:** Users must always be encouraged to verify requirements against the official portal/notification (V3 accuracy rule) and must never see "Officially approved". Surfacing the preset identity at validation time makes the data-driven nature explicit and prevents the illusion that the app’s checks are the authority. The helper centralizes preset-coverage logic for the upcoming Application Kit view (T024) without hardcoding exam thresholds.

**Consequence:** No new dependencies, no processing change. `presetHelpers` is unit-tested (required kinds, labels/modes, summary, seed registry cross-check) and `ProcessedResult` banner is tested (absent vs present with link). 263 tests passing; typecheck/lint/build clean. Kit view can now iterate `requiredAssetKinds` to render per-asset sections.

## D050 — Application Kit view aggregates all required assets data-driven

**Decision:** Added `#/kit?preset=id` route with `src/features/kit/KitView.tsx`. Kit resolves via `findFormPreset` + `presetFreshness`; empty/unknown preset shows not-found with Browse forms CTA. Summary card shows name, authority, year/version, description, lastVerified, freshness badge (verified/stale), official source link, stale warning >12 months, and mandatory "Technical references only — they do not guarantee acceptance. Always confirm against the official portal/notification" disclaimer. Required assets are iterated data-driven via `requiredAssetKinds(preset)` + `requirementsFromPreset` + `describeRequirements` + `assetLabel`, each rendered with its requirement line and a Prepare {label} button routing to `photo/signature/thumb` with `?preset=id`. Session-local note clarifies no upload. `FormsView` now offers a data-driven View kit button per preset (alongside Prepare signature/thumb). `App` + `routes.ts` + `NavBar` include `kit` with a document icon.

**Reason:** V3要 turn Avedan into a form/application preparation assistant — the kit is the single place a user sees everything a form requires (photo/signature/thumb where applicable), verification metadata and per-asset actions, without hardcoding exam rules. Iterating over `requiredAssetKinds` guarantees a photo-only preset renders only Photo, while the thumb-kit renders all three, satisfying the data-driven requirement and the "one carefully selected example preset" progression to a full kit.

**Consequence:** No durable storage; kit progress is session-local placeholder (future per-asset prepared tracking can use helpers). 269 tests passing (KitView 5 new + App kit nav); typecheck/lint/build clean (73 modules). ZIP export (T025) can now build on top of `requiredAssetKinds` and the kit route.

## D051 — Kit export via minimal client-side ZIP with session-local store (no dependency)

**Decision:** Implemented `src/utils/zip.ts` as a hand-rolled minimal ZIP (STORE only, no compression) — local header + central directory + EOCD, CRC32, DOS datetime, UTF-8 flag — instead of adding `jszip` (~36 KB gz) or `fflate` (~8 KB). ZIP is built from already-compressed JPEG/PNG blobs, so STORE is optimal and keeps the bundle at 281 KB JS (84.5 KB gz) vs 262 KB pre-V3 (worker 13.95 KB unchanged). Added `blobToUint8Array` with `arrayBuffer` → FileReader fallback for jsdom. Added `src/domain/kit/store.ts` — in-memory `Map<presetId, Map<kind, {blob,fileName,sizeBytes}>>` with `setKitAsset`/`getKitAsset`/`clearAllKits`, session-local only (no durable storage, D001). Photo/Signature/Thumb views now store to the kit store when `presetId` is present (data-driven kind, no exam logic). `KitView` now shows per-asset `Prepared —` vs `Not yet prepared`, `preparedCount` summary, per-asset Download buttons (ephemeral object URL), and a Download kit ZIP card that collects prepared assets, converts via `blobToUint8Array`, builds ZIP via `createZipBlob` (filenames from stored `fileName`), creates object URL, triggers download, shows Re-download link, handles empty kit, busy and error states, and revokes URLs on replace/unmount. Fallback remains individual downloads if ZIP unavailable.

**Reason:** V3 requires application kits that can be downloaded together while staying fully client-side (PRIVACY). Evaluating dependency weight per the brief, a 2 KB hand-rolled STORE ZIP is sufficient because inputs are already compressed; adding a library would increase bundle weight for no quality gain and would violate the minimal-dependency principle (TECHNICAL_ARCHITECTURE). Session-local store keeps image bytes in memory only, revoked after use, with no upload.

**Consequence:** Kit export is data-driven (ZIP contains exactly the prepared kinds for that preset, filenames from `fileName` which already carries `-avedan.{ext}`). 281 tests passing (zip 4, kitStore 5, KitView 8); typecheck/lint/build clean (75 modules, 281 KB JS). Future batch/institution workflows can reuse the same store + ZIP helper.

## D052 — Batch photo foundation via auto center-crop and sequential queue (Power User)

**Decision:** Added `#/batch` route with `src/features/batch/batchProcess.ts` (`processSinglePhoto` decodes → `computeCropRect` center crop to `profile.aspectRatio` (or full image) → `processPhoto` via worker when available, same watchdog) and `processBatchPhotos` sequential loop (one file at a time, `onProgress` callback, per-file `BatchItem` `queued`→`processing`→`done`|`error`, error capture, no parallel, session-local). Added `src/features/batch/BatchView.tsx` (`#/batch?preset=id` with findFormPreset→requirementsFromPreset, manual precedence, same requirements panel as Photo including physical/white BG, multi-file intake `multiple` + drag-drop filtering `image/jpeg|png|webp`, file list with name/size, Clear, sequential Process, per-file rows with thumbnail via `asset.url`, dimensions/format/size, validation badge `Passed`/`Needs attention` + attention details, per-file Download link, summary banner `X of Y passed`, Download all ZIP via `createZipBlob` STORE (collects successful `asset.blob`→`blobToUint8Array`→ZIP with `asset.fileName`, object URL → download + Re-download, enabled only when ≥1 success, busy/error, URL revoke on Clear/unmount). Added `batch` to `ROUTES`/`App`/`NavBar` (stacked-photos icon, hash `?preset=id`), and `FormsView` Batch photos button per photo preset (data-driven) navigating to `batch?preset=id`.

**Reason:** Secondary users (coaching institutes, placement cells — PRD §3) prepare the same form photo for dozens of applicants; single-file manual crop flow is too slow. The smallest useful batch reuses the proven photo pipeline (`decode`→`cropToCanvas`→`resize`→`optimize`→`validate`) but replaces manual `CropStep` with deterministic `computeCropRect` center crop (largest centered rectangle of target ratio, geometry already tested) to keep batch predictable and fast. Sequential processing bounds memory/CPU (no concurrent high-res copies, no parallel workers) and reuses the existing worker + 15 s watchdog fallback (D044/D046). ZIP reuses `utils/zip` STORE (already compressed inputs) with no new deps, keeping bundle at 295 KB JS (87.3 KB gz). Privacy stays local (no upload, D001), excellent UX (progress, per-file validation, thumbnails), modular engine untouched.

**Consequence:** Batch photo is now the Power User entry point; manual per-file crop is intentionally deferred (future task can add a per-file crop queue if product value is proven). 295 tests passing (batchProcess 5 + BatchView 7 new, updated App/routes/Forms), 77 modules; typecheck/lint/build clean. `BatchView` requirements remain data-driven (preset or manual, physical/white BG end-to-end). Next is T027 configurable naming — a tiny template that keeps default `{original}-avedan` unchanged.

## D053 — Configurable file naming for batch/kit exports (no eval, sanitize + dedupe)

**Decision:** Added `src/domain/naming/fileNaming.ts` (`sanitizeFileNamePart` replaces `<>:"/\\|?*` + control chars, `renderFileName` with tokens `{original}` `{index}` `{kind}` `{preset}` `{ext}`, fallback to `{original}-avedan`, appends extension if missing, preserves single dot, sanitizes name/ext parts, no `eval`) + `dedupeFileNames` (case-insensitive, appends `-2`/`-3` before extension) + `getNamingTemplate`/`setNamingTemplate` per preset via `localStorage` key `avedan-naming:${presetId}` with `window`/`globalThis` fallback and sanitize. Added `src/components/FileNamingField.tsx` (disclosure “File naming” with input `aria-label` File naming template, placeholder default, live preview `rahul_1.jpg`, tokens help, persists per preset via `onChange`). Integrated into `BatchView` and `KitView`: each holds `namingTemplate` state from `getNamingTemplate(presetId)` (effect on preset changes), renders `FileNamingField` in ZIP card, and ZIP creation now renders names via `renderFileName` with context `{original: file basename or asset basename without -avedan, index, kind, preset, ext}` + `dedupeFileNames` before `createZipBlob` (filenames no longer hard-coded `asset.fileName`). Per-file single downloads in Kit now also use the template; Batch per-file downloads keep original-avedan for simple use but ZIP is templated.

**Reason:** Institutions need predictable filenames matching applicant identifiers (roll number, etc.); the fixed `-avedan` suffix forced manual renaming after ZIP. A tiny, data-driven template keeps the default unchanged for simple users but lets power users type `{original}_{index}` or `{preset}_{kind}_{index}` and see deterministic, sanitized output before ZIP, with no backend and no code execution. `localStorage` per preset keeps the template sticky without server state, and deduping prevents collisions when `{original}` repeats.

**Consequence:** Batch and Kit ZIPs are now data-driven for naming; collisions handled deterministically. 308 tests passing (fileNaming 13 new, updated Batch/Kit ZIPs still pass with default template preserving `original-avedan`); typecheck/lint/build clean, no new deps (77 modules, bundle still ~295 KB). Next is T028 CSV dataset import which can extend the template with `{csv.id}` when present.

## D054 — Institution dataset import via local CSV with preview and matching (privacy-local)

**Decision:** Added `src/domain/dataset/csv.ts` (`parseCSV` handles quoted commas and `""` escaped quotes, trims, lowercases headers, skips empty lines, handles extra columns as `_extra_*`; `matchDatasetToFiles` normalizes basenames case-insensitive, matches by full filename or basename without ext, first-row-wins for duplicates, returns `matched`/`unmatchedFiles`/`unmatchedRows`) and extended `src/domain/naming/fileNaming.ts` to support `{csv.xxx}` tokens (`/\\{csv\\.([^}]+)\\}/gi`, sanitized, case-insensitive keys, missing → `file` fallback). Updated `src/features/batch/BatchView.tsx` with `dataset`/`datasetError` state + `datasetInputRef`, `datasetMatch` memo (`matchDatasetToFiles` when dataset+files present), `handleDatasetFile` (File.text with FileReader fallback, `parseCSV`, error handling, privacy note never leaves device) + `handleClearDataset`, disclosure “Import dataset (CSV) — optional” with file input, preview table (headers + first 5 rows), matched count `X of Y files matched · Y unmatched files · Z unmatched rows`, and `handleDownloadZip` now passes `csvRow` from `datasetMatch.matched.find(m => m.file === item.file)` to `renderFileName` for `{csv.id}` etc., with `dedupeFileNames`.

**Reason:** Institutes already have a spreadsheet with `id`/`name`/`photo` columns; without a dataset import, batch remains a file-list without applicant context, forcing manual rename after ZIP. A tiny local CSV parser (<1 KB, no new dep) with quoted-field handling covers 90% of cases (xlsx deferred), and basename matching handles `rahul.jpg` vs `Rahul.JPG`. Keeping parsing in-memory, never uploaded, cleared on Reset, preserves privacy (D001) and avoids IndexedDB. Extending the naming template with `{csv.id}` lets ZIPs become `123_rahul.jpg` directly, delivering institution value without server workflows.

**Consequence:** Batch now shows CSV preview and matching, and ZIP naming can use `{csv.id}_{original}` deterministically. 319 tests passing (csv 8, fileNaming + csv token 1 extra, BatchView +2 dataset tests); typecheck/lint/build clean (80 modules, 303 KB JS, 89.9 KB gz, no new deps). Next is T029 batch signature/thumb extension — reuse batch foundation with `within` + trim.

## D055 — Batch signature/thumb via kind switch and per-kind processor (Power User)

**Decision:** Extended `src/features/batch/batchProcess.ts` with `processSingleSignature`/`processSingleThumb` and generic `processBatch(files, kind, profile, onProgress)` dispatching via `getProcessor` (`photo`→`processSinglePhoto` with auto `computeCropRect` → `processPhoto`, `signature`→`processSingleSignature` trim→fit-within→`processSignature`, `thumb`→`processSingleThumb` similarly, all `within` + `THUMB_ALLOWED_SCALES` where applicable, sequential, per-file error capture, kind-aware error message). `src/features/batch/BatchView.tsx` now holds `batchKind` state (`photo` default) with `DEFAULT_CUSTOM_BY_KIND` (photo 300×400, signature 300×100, thumb 240×240), `presetKind` memo (`thumb`→`thumbImpression`), `presetProfile`/`profile` kind-aware (`profileFromCustom` now takes `kind` for default aspect 3/4 vs 3 vs 1), effect to reset `custom` to kind default on kind switch, `handlePresetSelect` switches `PHOTO`/`SIGNATURE`/`THUMB_PROFILES` via `findProfile`/`findSignatureProfile`/`findThumbProfile`, `handleProcess` now `processBatch(files, batchKind, profile)`, `handleDownloadZip` kind-aware (`kind: batchKind`, `kindPart` for ZIP name `${preset}-${kind}-${n}.zip`, csv row passed), requirements panel now has `Asset kind` select + dynamic Load preset options and headings/lede/drop-zone/process button/summary/ZIP/privacy note all dynamic via `kindLabel`/`kindSingular`. No new deps, no exam hardcoding.

**Reason:** After batch photos, the next institution bottleneck is signatures and thumb impressions for the same applicants — same queue, different pipeline (`within` dimensions, whitespace trim, no center-crop). Reusing the batch foundation with a kind switch keeps the processing engine modular (D005) and the UX parallel (one batch view, not three separate pages), while still respecting `exact` vs `within` validation (D015/D042) and worker+watchdog (D044/D046).

**Consequence:** Batch now handles all three asset kinds with one sequential queue, per-file `Passed`/`Needs attention` badges, thumbnails, per-file Download, and ZIP (STORE) with kind-aware filenames. 324 tests passing (batchProcess +2 new for signature/thumb delegation, BatchView +2 kind-switch tests, updated App/routes/Forms); typecheck/lint/build clean (80 modules, 305 KB JS). Next is T030 document perspective correction — deferred but now unblocked because batch foundation is proven.

## D056 — Document perspective correction via two-triangle affine warp (no model, no deps)

**Decision:** Implemented `src/processing/perspective.ts` (`affineForTriangle` solves 6-equation affine for src→dest triangle via matrix inversion, `drawTri` clips to dest triangle + `setTransform` + `drawImage`, `correctPerspective` splits quad into two triangles `tl-tr-br` + `tl-br-bl`, draws each, white background, `defaultCanvasFactory` fallback to `OffscreenCanvas`, `defaultQuadForImage` 5% inset, `clampQuad` inside bounds, pure math, deterministic) and `src/features/document/processDocument.ts` (`computeDocumentOutput` perspectiveCorrect → `createCanvasEncoder` → `optimizeEncoding` → `validateOutput` with `pixelSize` as target, `processDocument` in-thread, no worker kind, session URL). Added `src/features/document/DocumentView.tsx` (`#/document?preset=id` with same requirements panel as Photo including physical/white BG and preset manual precedence, intake upload, adjust step with image + SVG quad overlay + 4 draggable corner buttons via `pointermove`/`pointerup` with source-pixel mapping `scaleX = source.width/displayWidth`, `clampQuad`, Reset corners, Continue → `processDocument`, result via `ProcessedResult` noun `document` with preset banner, privacy-local, before/after via thumbnail, never auto-crops without drag). Added `document` to `ROUTES`/`App`/`NavBar` (Scan icon).

**Reason:** Some forms require a scanned document photographed at an angle; generic scanner apps break the privacy-local flow and don't guarantee exact `pixelSize`. A minimal local scan with manual 4-corner fallback (deterministic edge detection deferred, no ML model download per D007) keeps users inside Avedan and reuses `ImageRequirements` for final dimensions, same validation/ZIP path. Two-triangle affine is sufficient for moderate perspective and avoids a homography library or WASM.

**Consequence:** Document scan is now a Power User option alongside Batch; manual corners always work, auto-detection remains future progressive enhancement. 334 tests passing (perspective 4 + DocumentView 5 new, updated App/routes); typecheck/lint/build clean (83 modules, 318 KB JS, 93.6 KB gz), no new deps. V4 Power User tracks (batch photo/sig/thumb + naming + CSV + document) are complete.

## D057 — Real homography replaces the two-triangle document warp (supersedes D056's method)

**Decision:** `correctPerspective` computes the closed-form unit-square → quad projection and resamples with bilinear filtering, shrinking large sources first. Crossed or collapsed corners raise `invalid-input`. Documents now run in the worker (`kind: 'document'`).

**Reason:** Two affine triangles only agree with a projection at the corners. In a real browser, the centre of a page photographed at an angle landed at (0.34, 0.33) of the output instead of (0.5, 0.5), with a visible crease. No dependency was needed for the correct transform.

## D058 — Illustrative presets carry an `illustrative` flag and never look verified (strengthens D019)

**Decision:** Seed examples set `illustrative: true`. They show an "Example only" badge, no "Last verified" date and no "Official source" link. Owner-verified presets omit the flag and keep the freshness badge and link.

**Reason:** Invented values were shown with a green "Verified" badge and links to non-existent `example.gov` pages, contradicting D003/D019.

## D059 — Exports record DPI when a physical size is set (amends D043)

**Decision:** When a physical size and DPI are given, JPEG (JFIF density) and PNG (`pHYs`) exports record that DPI. The bytes are added inside the encoder, so size limits still hold. Validation stays pixel-based; WebP has no density field.

**Reason:** Canvas exports claim 72/96 DPI, so "35 × 45 mm at 300 DPI" files printed at the wrong size and fail portals that read the field.

## D060 — Signature and thumb trimming is relative to local paper brightness

**Decision:** `processing/ink.ts` estimates paper brightness per block and judges ink by contrast against it. Optional "Clean up the paper" divides out shading and whitens paper (default on for signatures, off for thumb impressions). Signature and thumb share one pipeline (`features/shared/inkPipeline.ts`) and one flow (`InkFlow.tsx`). Input is capped at 3000 px on its longest side.

**Reason:** The fixed luminance threshold (245) treated ordinary photographed paper as ink, so nothing was trimmed and the output was a small grey rectangle.

**Limits:** Heuristic. Ruled lines, printed text and page edges inside the photo count as ink.

## D061 — The build enforces offline use and the no-upload promise

**Decision:** `vite.offline.ts` runs at build time. It writes the full asset list and a content hash into `sw.js`, and adds a Content-Security-Policy that only allows same-origin requests. Navigations are network-first; hashed assets are cache-first with `ignoreVary` (hosts sending `Vary: Origin` otherwise hide cached module scripts). Replaces D021's stale-while-revalidate.

**Reason:** The app claimed to work offline after the first load but showed a blank page: the first load's assets were fetched before the worker controlled the page.

**Consequence:** Any future feature needing another origin must change the policy deliberately. The app must be served from the domain root.

## D062 — Requirement settings live in one module, hook and panel

**Decision:** `domain/requirements/settings.ts` (pure), `useRequirements` and `RequirementsPanel` replace five copies. Exact pixels define the crop shape when they disagree with a nominal ratio.

**Reason:** The copies had drifted; for example, choosing a template while a form preset was active had no effect.

## D063 — Reaching a minimum file size by raising quality, never padding

**Decision:** When the normal quality ceiling (0.95) is below `minBytes`, the optimizer searches up to quality 1. If that is still too small, the result is reported as such.

**Reason:** Forms with a 20 KB minimum failed for small photos although a higher-quality encode was within range.

## D064 — Browser tests run against the production build

**Decision:** `npm run test:e2e` drives an installed Chrome through `playwright-core` (dev-only, downloads no browser). CI runs lint, unit tests, build and these checks.

**Reason:** Every defect above passed 334 jsdom tests, which have no canvas pixels, service worker or CSP.
