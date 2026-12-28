# Next Task

## Active task

T031 quality overhaul — **ready for owner review** on branch `feat/t031-quality-overhaul`. See `.agents/tasks/T031-quality-overhaul.md` and decisions D057–D064.

## Owner steps

1. Review and merge; confirm the new CI workflow passes on GitHub.
2. Check on real devices: iPhone Safari and Android Chrome (camera, pinch zoom, corner handles, install, offline), plus desktop Firefox.
3. Try real signatures and thumb impressions on paper; the cleanup thresholds were tuned on synthetic images.
4. Add the first verified form preset to `src/domain/presets/seedPresets.ts` using its checklist. Every current preset is a made-up example, so this is the biggest remaining product gap. Agents must not guess values.

## Backlog

- Automatic page-corner detection (manual corners work today).
- PDF export/compression, OCR (ROADMAP Phase 4/5) — scope as new task files first.
- HEIC input.

New tasks must be added to `.agents/tasks/` and indexed in `TASK_INDEX.md`.
