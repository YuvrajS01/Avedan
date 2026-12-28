import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useHashRoute } from '../../hooks/useHashRoute'
import { useRequirements } from '../../hooks/useRequirements'
import { useSessionAssets } from '../../hooks/useSessionAssets'
import { useStepFocus } from '../../hooks/useStepFocus'
import { DropZone } from '../../components/DropZone'
import { BusyNote, ErrorNote } from '../../components/Notices'
import { ProcessedResult } from '../../components/ProcessedResult'
import { RequirementsPanel } from '../../components/RequirementsPanel'
import type { ProcessedAsset } from '../../domain/jobs/result'
import {
  clampQuad,
  defaultQuadForImage,
  estimateQuadSize,
  type Point,
  type Quad,
} from '../../processing/perspective'
import { loadPhotoSource, revokeObjectUrl, type LoadedPhoto } from '../photo/processPhoto'
import { processDocument } from './processDocument'

type Step = 'intake' | 'adjust' | 'result'

const CORNERS: Array<{ key: keyof Quad; label: string }> = [
  { key: 'tl', label: 'Top left corner' },
  { key: 'tr', label: 'Top right corner' },
  { key: 'br', label: 'Bottom right corner' },
  { key: 'bl', label: 'Bottom left corner' },
]

const NUDGE: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

/** Relative shape difference above which the output would look squashed. */
const SHAPE_TOLERANCE = 0.15

export function DocumentView() {
  const { presetId, navigate } = useHashRoute()
  const requirements = useRequirements('document', presetId)
  const { profile, summary, preset, issues } = requirements
  const [step, setStep] = useState<Step>('intake')
  const [loaded, setLoaded] = useState<LoadedPhoto | null>(null)
  const [quad, setQuad] = useState<Quad | null>(null)
  const [result, setResult] = useState<ProcessedAsset | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const mounted = useSessionAssets(loaded, result)
  useStepFocus(step)

  const reset = useCallback(() => {
    setLoaded(null)
    setQuad(null)
    setResult(null)
    setError(null)
    setStep('intake')
  }, [])

  const handleFile = async (file: File) => {
    if (issues.length > 0) {
      setError(issues[0])
      return
    }
    setBusy(true)
    setError(null)
    try {
      const next = await loadPhotoSource(file)
      if (!mounted.current) {
        revokeObjectUrl(next.previewUrl)
        return
      }
      setLoaded(next)
      setQuad(defaultQuadForImage(next.source.width, next.source.height))
      setStep('adjust')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This document could not be opened.')
    } finally {
      setBusy(false)
    }
  }

  const handleProcess = async () => {
    if (!loaded || !quad) return
    setBusy(true)
    setError(null)
    try {
      const processed = await processDocument({
        source: loaded.source,
        quad,
        profile,
        fileName: loaded.fileName,
      })
      if (!mounted.current) {
        revokeObjectUrl(processed.url)
        return
      }
      setResult(processed)
      setStep('result')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The document could not be processed.')
    } finally {
      setBusy(false)
    }
  }

  if (step === 'result' && result) {
    return (
      <ProcessedResult
        result={result}
        summary={summary}
        noun="document"
        onReset={reset}
        onAdjust={() => setStep('adjust')}
        preset={preset}
      />
    )
  }

  if (step === 'adjust' && loaded && quad) {
    const { width, height } = loaded.source

    const moveCorner = (key: keyof Quad, move: (point: Point) => Point) =>
      setQuad((current) =>
        current ? clampQuad({ ...current, [key]: move(current[key]) }, width, height) : current,
      )

    const handleDrag = (key: keyof Quad) => (event: PointerEvent<HTMLButtonElement>) => {
      const rect = imageRef.current?.getBoundingClientRect()
      if (!event.currentTarget.hasPointerCapture?.(event.pointerId) || !rect?.width) return
      const point = {
        x: ((event.clientX - rect.left) * width) / rect.width,
        y: ((event.clientY - rect.top) * height) / rect.height,
      }
      moveCorner(key, () => point)
    }

    const handleKey = (key: keyof Quad) => (event: KeyboardEvent<HTMLButtonElement>) => {
      const direction = NUDGE[event.key]
      if (!direction) return
      event.preventDefault()
      const distance = Math.max(1, Math.max(width, height) * (event.shiftKey ? 0.02 : 0.004))
      moveCorner(key, (point) => ({
        x: point.x + direction.x * distance,
        y: point.y + direction.y * distance,
      }))
    }

    const page = estimateQuadSize(quad)
    const target = profile.dimensions
    const squashed =
      target !== undefined &&
      Math.abs((target.width / target.height) * (page.height / page.width) - 1) > SHAPE_TOLERANCE
    const matched = target && {
      // Keep the target's longest side; follow the page's own shape.
      width: Math.round((Math.max(target.width, target.height) * page.width) / Math.max(page.width, page.height)),
      height: Math.round((Math.max(target.width, target.height) * page.height) / Math.max(page.width, page.height)),
    }

    return (
      <section className="view" aria-labelledby="adjust-title">
        <h1 id="adjust-title">Adjust corners</h1>
        <p className="lede">
          Drag the 4 handles onto the corners of the page. It will be straightened to{' '}
          <strong>{summary}</strong>.
        </p>
        <div className="quad-stage">
          <img
            ref={imageRef}
            src={loaded.previewUrl || undefined}
            alt="Document to correct"
            className="quad-image"
            draggable={false}
          />
          <svg
            className="quad-overlay"
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <polygon points={CORNERS.map(({ key }) => `${quad[key].x},${quad[key].y}`).join(' ')} />
          </svg>
          {CORNERS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className="quad-handle"
              aria-label={`${label} — drag, or use arrow keys`}
              onPointerDown={(event) => event.currentTarget.setPointerCapture?.(event.pointerId)}
              onPointerMove={handleDrag(key)}
              onKeyDown={handleKey(key)}
              style={{
                left: `${(quad[key].x / width) * 100}%`,
                top: `${(quad[key].y / height) * 100}%`,
              }}
            />
          ))}
        </div>
        {squashed && matched && (
          <div className="notice" role="status">
            <p>The page’s shape does not match the target size, so text would look stretched.</p>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={() =>
                requirements.update({
                  width: String(matched.width),
                  height: String(matched.height),
                  physWidth: '',
                  physHeight: '',
                })
              }
            >
              Use {matched.width} × {matched.height} px instead
            </button>
          </div>
        )}
        {busy && <BusyNote>Straightening the page…</BusyNote>}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="step-actions">
          <div className="action-group">
            <button type="button" className="button button-secondary" onClick={reset} disabled={busy}>
              Back
            </button>
            <button
              type="button"
              className="button button-ghost"
              onClick={() => setQuad(defaultQuadForImage(width, height))}
              disabled={busy}
            >
              Reset corners
            </button>
          </div>
          <button
            type="button"
            className="button button-primary"
            onClick={handleProcess}
            disabled={busy}
          >
            Continue
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="view" aria-labelledby="document-title">
      <h1 id="document-title">Document scan</h1>
      <p className="lede">
        Upload a photo of a document, mark its 4 corners, and get a straight, flat page.
      </p>
      <RequirementsPanel requirements={requirements} onClearPreset={() => navigate('document')} />
      <DropZone
        title="Drop your document here"
        buttonLabel="Upload document"
        inputLabel="Upload document image"
        hint="Photograph the whole page in even light"
        disabled={busy}
        onFiles={([file]) => handleFile(file)}
      />
      {busy && <BusyNote>Opening your document…</BusyNote>}
      {error && <ErrorNote>{error}</ErrorNote>}
      <p className="privacy-note">Your document stays on this device — nothing is uploaded.</p>
    </section>
  )
}
