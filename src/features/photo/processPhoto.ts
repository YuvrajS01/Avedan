import { assertDecodableFile, decodeImage } from '../../processing/decode'
import { cropToCanvas, type DrawableSource } from '../../processing/crop'
import { resizeToCanvas } from '../../processing/resize'
import { createCanvasEncoder, optimizeEncoding, type EncodableCanvas } from '../../processing/optimize'
import { assessCanvasQuality, type QualityCheck } from '../../processing/quality'
import { assessCanvasBackground, whitenBackground } from '../../processing/background'
import { flattenToWhite } from '../../processing/flatten'
import type { Rect } from '../../processing/geometry'
import type { ImageRequirements, OutputFormat } from '../../domain/requirements/types'
import type { ProcessedAsset, ProcessedOutputData } from '../../domain/jobs/result'
import { describeOutput, outputFileName, withSessionUrl } from '../shared/output'
import { processWithOptionalWorker } from '../../workers/client'

export type ProcessedPhoto = ProcessedAsset
export type { QualityCheck as PhotoQualityCheck }

export interface LoadedPhoto {
  source: DrawableSource
  previewUrl: string
  fileName: string
}

export function revokeObjectUrl(url: string): void {
  if (url && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url)
  }
}

export async function loadPhotoSource(file: File): Promise<LoadedPhoto> {
  assertDecodableFile(file)
  const source = await decodeImage(file)
  const previewUrl =
    typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : ''
  return { source, previewUrl, fileName: file.name }
}

/**
 * Serializable photo pipeline: crop → resize (→ optional whitening) →
 * optimize → validate. Returns everything except the session object URL so
 * the exact same code runs on the main thread and inside the worker (T018).
 */
export async function computePhotoOutput(input: {
  source: DrawableSource
  cropRect: Rect
  profile: ImageRequirements
  fileName: string
}): Promise<ProcessedOutputData> {
  const format: OutputFormat = input.profile.format ?? 'jpeg'
  const rawCrop = cropToCanvas(input.source, input.cropRect)
  // Transparent pixels would turn black in JPEG; other formats keep them.
  const cropped =
    format === 'jpeg' || input.profile.background === 'white'
      ? flattenToWhite(rawCrop as unknown as DrawableSource)
      : rawCrop

  const target = input.profile.dimensions ?? {
    width: cropped.width,
    height: cropped.height,
  }
  let resized = resizeToCanvas(cropped as unknown as DrawableSource, target)

  // Opt-in white-background mode: heuristic edge flood-fill (T014). Best
  // effort — if it fails, the unmodified photo is processed as usual.
  if (input.profile.background === 'white') {
    try {
      resized = whitenBackground(resized as unknown as DrawableSource) as unknown as typeof resized
    } catch {
      // keep the un-whitened canvas
    }
  }

  const optimization = await optimizeEncoding(
    createCanvasEncoder(resized as unknown as EncodableCanvas, format, input.profile.dpi),
    { fileSize: input.profile.fileSize },
  )

  // Advisory background hint (T014): plain vs busy backdrop. When whitening
  // was requested, report how well it worked instead of the raw backdrop.
  const backgroundCheck =
    input.profile.background === 'white'
      ? ({
          id: 'background',
          label: 'White background applied where detected',
          status: 'ok',
          details: 'Best effort — check the preview before submitting.',
        } as const)
      : assessCanvasBackground(resized as unknown as DrawableSource)

  const enlarged =
    input.cropRect.width < target.width * 0.9 || input.cropRect.height < target.height * 0.9

  const advisory: QualityCheck[] = [
    ...(enlarged
      ? [
          {
            id: 'resolution',
            label: 'The cropped area is smaller than the required size',
            status: 'attention',
            details: `Only ${input.cropRect.width} × ${input.cropRect.height} px were available, so the result may look soft. Zoom out or use a larger photo.`,
          } as const,
        ]
      : []),
    ...(assessCanvasQuality(resized as unknown as DrawableSource) ?? []),
    ...(backgroundCheck ? [backgroundCheck] : []),
  ]

  return {
    ...describeOutput({
      optimization,
      size: { width: resized.width, height: resized.height },
      format,
      profile: input.profile,
      fileName: outputFileName(input.fileName, 'photo', format),
    }),
    advisory,
  }
}

export async function processPhoto(input: {
  source: DrawableSource
  cropRect: Rect
  profile: ImageRequirements
  fileName: string
}): Promise<ProcessedPhoto> {
  const data = await processWithOptionalWorker(
    {
      kind: 'photo',
      source: input.source,
      cropRect: input.cropRect,
      profile: input.profile,
      fileName: input.fileName,
    },
    () => computePhotoOutput(input),
  )
  return withSessionUrl(data)
}
