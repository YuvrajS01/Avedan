# Avedan

Prepare photos, signatures, thumb impressions and scanned pages for application forms: exact dimensions, format and file size. Everything runs in your browser and nothing is uploaded.

## What it does

- **Photo** — upload, paste or take a photo; crop, rotate, resize and compress to a size range; optionally lighten a plain background.
- **Signature** — draw one, or clean up a photo of a signed paper.
- **Thumb impression** — trim and size a scan.
- **Scan** — mark a page's four corners and get a straight, flat page.
- **Batch** — process many files, name them from a CSV, download one ZIP.
- **Forms and Kit** — start from a form's limits and collect every file it needs. The included forms are made-up examples; add verified ones in `src/domain/presets/seedPresets.ts`.

Passing the technical checks does not guarantee that an authority will accept a file.

## Development

Needs Node 22 or newer.

```sh
npm install
npm run dev        # local server
npm run lint
npm test           # unit tests
npm run build      # type check + production build in dist/
npm run test:e2e   # browser checks of dist/; needs Chrome (or CHROME_PATH)
```

`dist/` is a static site. Serve it from the root of an HTTPS domain; the camera and offline mode need HTTPS.

## Structure

| Path | Contents |
| --- | --- |
| `src/processing/` | Image engine; no UI code |
| `src/domain/` | Requirements, presets, validation, naming, CSV |
| `src/features/` | One folder per screen, plus shared flows |
| `src/workers/` | Runs the pipelines off the main thread |
| `vite.offline.ts` | Build step for offline files and the security policy |
| `.agents/` | Product docs, decisions and task history |

Contributors and coding agents should start with `AGENTS.md`.
