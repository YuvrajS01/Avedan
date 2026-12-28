import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useHashRoute } from '../../hooks/useHashRoute'
import { useRequirements } from '../../hooks/useRequirements'
import { useSessionAssets } from '../../hooks/useSessionAssets'
import { useStepFocus } from '../../hooks/useStepFocus'
import { CleanPaperField, RequirementsPanel } from '../../components/RequirementsPanel'
import { ProcessedResult } from '../../components/ProcessedResult'
import { BusyNote, ErrorNote } from '../../components/Notices'
import type { ProcessedAsset } from '../../domain/jobs/result'
import type { ImageRequirements } from '../../domain/requirements/types'
import type { DrawableSource } from '../../processing/crop'
import { encodeCanvas } from '../../processing/encode'
import type { EncodableCanvas } from '../../processing/optimize'
import { setKitAsset } from '../../domain/kit/store'
import { loadPhotoSource, revokeObjectUrl, type LoadedPhoto } from '../photo/processPhoto'
import { prepareInk, type InkKind } from './inkPipeline'

type Step = 'choose' | 'draw' | 'preview' | 'result'

type Processor = (input: {
  source: DrawableSource
  profile: ImageRequirements
  fileName: string
}) => Promise<ProcessedAsset>

interface InkFlowProps {
  kind: InkKind
  noun: string
  title: string
  lede: string
  process: Processor
  renderIntake: (actions: {
    busy: boolean
    openFile: (file: File) => void
    startDrawing: () => void
  }) => ReactNode
  renderDraw?: (actions: {
    busy: boolean
    finish: (canvas: HTMLCanvasElement) => void
    cancel: () => void
  }) => ReactNode
}

/** Object URL of the trimmed (and cleaned) ink — exactly what gets exported. */
async function renderInkPreview(
  source: DrawableSource,
  kind: InkKind,
  cleanPaper: boolean,
): Promise<string> {
  const canvas = prepareInk(source, kind, cleanPaper)
  return URL.createObjectURL(await encodeCanvas(canvas as EncodableCanvas, 'png'))
}

/**
 * Upload/draw → preview → result flow shared by signatures and thumb
 * impressions; they differ only in copy, intake and processing kind.
 */
export function InkFlow({
  kind,
  noun,
  title,
  lede,
  process,
  renderIntake,
  renderDraw,
}: InkFlowProps) {
  const { presetId, navigate } = useHashRoute()
  const requirements = useRequirements(kind, presetId)
  const { profile, summary, preset, issues } = requirements
  const [step, setStep] = useState<Step>('choose')
  const [loaded, setLoaded] = useState<LoadedPhoto | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [result, setResult] = useState<ProcessedAsset | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mounted = useSessionAssets(loaded, result)
  useStepFocus(step)

  // Re-render the preview when a new file arrives or cleanup is toggled.
  const { cleanPaper } = requirements.settings
  useEffect(() => {
    if (!loaded) return
    let cancelled = false
    let url = ''
    renderInkPreview(loaded.source, kind, cleanPaper)
      .then((next) => {
        url = next
        if (cancelled) revokeObjectUrl(next)
        else {
          setPreviewUrl(next)
          setPreviewError(null)
        }
      })
      .catch((cause) => {
        if (cancelled) return
        setPreviewUrl('')
        setPreviewError(cause instanceof Error ? cause.message : null)
      })
    return () => {
      cancelled = true
      revokeObjectUrl(url)
    }
  }, [loaded, kind, cleanPaper])

  const reset = useCallback(() => {
    setLoaded(null)
    setPreviewUrl('')
    setPreviewError(null)
    setResult(null)
    setError(null)
    setStep('choose')
  }, [])

  const openFile = async (file: File) => {
    setBusy(true)
    setError(null)
    try {
      const next = await loadPhotoSource(file)
      if (!mounted.current) {
        revokeObjectUrl(next.previewUrl)
        return
      }
      setLoaded(next)
      setStep('preview')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This image could not be opened.')
    } finally {
      setBusy(false)
    }
  }

  const run = async (source: DrawableSource, fileName: string) => {
    if (issues.length > 0) {
      setError(issues[0])
      return
    }
    setBusy(true)
    setError(null)
    try {
      const processed = await process({ source, profile, fileName })
      if (!mounted.current) {
        revokeObjectUrl(processed.url)
        return
      }
      if (preset) {
        setKitAsset(preset.id, kind === 'thumb' ? 'thumbImpression' : 'signature', {
          blob: processed.blob,
          fileName: processed.fileName,
          sizeBytes: processed.sizeBytes,
        })
      }
      setResult(processed)
      setStep('result')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `The ${noun} could not be processed.`)
    } finally {
      setBusy(false)
    }
  }

  const status = (
    <>
      {busy && <BusyNote>{step === 'choose' ? `Opening your ${noun}…` : `Processing your ${noun}…`}</BusyNote>}
      {error && <ErrorNote>{error}</ErrorNote>}
    </>
  )

  if (step === 'result' && result) {
    return (
      <ProcessedResult
        result={result}
        summary={summary}
        noun={noun}
        onReset={reset}
        preset={preset}
        onOpenKit={preset ? () => navigate('kit', { presetId: preset.id }) : undefined}
      />
    )
  }

  if (step === 'draw' && renderDraw) {
    return (
      <section className="view" aria-labelledby="draw-title">
        <h1 id="draw-title">Draw your {noun}</h1>
        {renderDraw({
          busy,
          finish: (canvas) => run(canvas as unknown as DrawableSource, noun),
          cancel: reset,
        })}
        {status}
      </section>
    )
  }

  if (step === 'preview' && loaded) {
    return (
      <section className="view" aria-labelledby="preview-title">
        <h1 id="preview-title">Check your {noun}</h1>
        <p className="lede">
          Empty margins are trimmed automatically — this is what your {noun} will look like.
          Target: <strong>{summary}</strong>
        </p>
        {!previewError && (
          <div className="result-figure">
            <img
              className="result-preview"
              src={previewUrl || undefined}
              alt={`Uploaded ${noun} preview`}
            />
          </div>
        )}
        <CleanPaperField requirements={requirements} disabled={busy} />
        {!error && previewError && <ErrorNote>{previewError}</ErrorNote>}
        {status}
        <div className="step-actions">
          <button type="button" className="button button-secondary" onClick={reset} disabled={busy}>
            Back
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => run(loaded.source, loaded.fileName)}
            disabled={busy}
          >
            Continue
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="view" aria-labelledby={`${kind}-title`}>
      <h1 id={`${kind}-title`}>{title}</h1>
      <p className="lede">{lede}</p>
      <RequirementsPanel requirements={requirements} onClearPreset={() => navigate(kind)} />
      {renderIntake({ busy, openFile, startDrawing: () => setStep('draw') })}
      {status}
    </section>
  )
}
