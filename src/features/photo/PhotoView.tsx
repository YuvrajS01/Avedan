import { useCallback, useState } from 'react'
import { cropAspectRatio } from '../../domain/requirements/settings'
import { useHashRoute } from '../../hooks/useHashRoute'
import { useRequirements } from '../../hooks/useRequirements'
import { useSessionAssets } from '../../hooks/useSessionAssets'
import { useStepFocus } from '../../hooks/useStepFocus'
import { RequirementsPanel } from '../../components/RequirementsPanel'
import { ProcessedResult } from '../../components/ProcessedResult'
import { setKitAsset } from '../../domain/kit/store'
import type { DrawableSource } from '../../processing/crop'
import { encodeCanvas } from '../../processing/encode'
import { flattenToWhite } from '../../processing/flatten'
import type { Rect } from '../../processing/geometry'
import type { EncodableCanvas } from '../../processing/optimize'
import { rotateQuarterTurn } from '../../processing/rotate'
import { isCameraSupported } from '../camera/camera'
import { CameraStep } from '../camera/CameraStep'
import { CropStep } from './CropStep'
import type { NormalizedFace } from './cropMath'
import { IntakeStep } from './IntakeStep'
import {
  loadPhotoSource,
  processPhoto,
  revokeObjectUrl,
  type LoadedPhoto,
  type ProcessedPhoto,
} from './processPhoto'

type Step = 'intake' | 'camera' | 'crop' | 'result'

export function PhotoView() {
  const { presetId, navigate } = useHashRoute()
  const requirements = useRequirements('photo', presetId)
  const { profile, summary, preset, issues } = requirements
  const [step, setStep] = useState<Step>('intake')
  const [loaded, setLoaded] = useState<LoadedPhoto | null>(null)
  const [capturedFace, setCapturedFace] = useState<NormalizedFace | null>(null)
  const [result, setResult] = useState<ProcessedPhoto | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cameraAvailable] = useState(() => isCameraSupported())
  const mounted = useSessionAssets(loaded, result)
  useStepFocus(step)

  const reset = useCallback(() => {
    setLoaded(null)
    setCapturedFace(null)
    setResult(null)
    setError(null)
    setStep('intake')
  }, [])

  const handleFile = async (file: File, face?: NormalizedFace) => {
    if (issues.length > 0) {
      setError(issues[0])
      setStep('intake')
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
      setCapturedFace(face ?? null)
      setLoaded(next)
      setStep('crop')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This photo could not be opened.')
      setStep('intake')
    } finally {
      setBusy(false)
    }
  }

  const handleRotate = async () => {
    if (!loaded) return
    setBusy(true)
    setError(null)
    try {
      const canvas = rotateQuarterTurn(loaded.source)
      // Only the on-screen preview is JPEG; exports use the canvas itself.
      const preview = flattenToWhite(canvas as unknown as DrawableSource)
      const blob = await encodeCanvas(preview as EncodableCanvas, 'jpeg', 0.9)
      if (!mounted.current) return
      setCapturedFace(null)
      setLoaded({
        ...loaded,
        source: canvas as unknown as DrawableSource,
        previewUrl: URL.createObjectURL(blob),
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This photo could not be rotated.')
    } finally {
      setBusy(false)
    }
  }

  const handleConfirm = async (cropRect: Rect) => {
    if (!loaded) return
    setBusy(true)
    setError(null)
    try {
      const processed = await processPhoto({
        source: loaded.source,
        cropRect,
        profile,
        fileName: loaded.fileName,
      })
      if (!mounted.current) {
        revokeObjectUrl(processed.url)
        return
      }
      if (preset) {
        setKitAsset(preset.id, 'photo', {
          blob: processed.blob,
          fileName: processed.fileName,
          sizeBytes: processed.sizeBytes,
        })
      }
      setResult(processed)
      setStep('result')
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'This photo could not be processed with the selected settings.',
      )
    } finally {
      setBusy(false)
    }
  }

  if (step === 'camera') {
    return <CameraStep onCaptured={handleFile} onUseUpload={() => setStep('intake')} />
  }

  if (step === 'crop' && loaded) {
    const { width, height } = loaded.source
    return (
      <CropStep
        // A rotated photo is a new framing problem: start from scratch.
        key={loaded.previewUrl}
        imageUrl={loaded.previewUrl}
        imageWidth={width}
        imageHeight={height}
        aspectRatio={cropAspectRatio(profile) ?? width / height}
        faceRect={capturedFace ?? undefined}
        summary={summary}
        busy={busy}
        error={error}
        onConfirm={handleConfirm}
        onRotate={handleRotate}
        onCancel={reset}
      />
    )
  }

  if (step === 'result' && result) {
    return (
      <ProcessedResult
        result={result}
        summary={summary}
        noun="photo"
        onReset={reset}
        preset={preset}
        onAdjust={() => setStep('crop')}
        onOpenKit={preset ? () => navigate('kit', { presetId: preset.id }) : undefined}
      />
    )
  }

  return (
    <IntakeStep
      busy={busy}
      error={error}
      cameraAvailable={cameraAvailable}
      onFile={handleFile}
      onCamera={() => setStep('camera')}
    >
      <RequirementsPanel requirements={requirements} onClearPreset={() => navigate('photo')} />
    </IntakeStep>
  )
}
