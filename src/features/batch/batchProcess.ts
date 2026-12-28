import { assertDecodableFile, decodeImage, releaseDecoded } from '../../processing/decode'
import { cropAspectRatio } from '../../domain/requirements/settings'
import type { DrawableSource } from '../../processing/crop'
import { computeCropRect } from '../../processing/geometry'
import { processPhoto } from '../photo/processPhoto'
import { processSignature } from '../signature/processSignature'
import { processThumb } from '../thumb/processThumb'
import type { ImageRequirements } from '../../domain/requirements/types'
import type { ProcessedAsset } from '../../domain/jobs/result'
import type { PresetAssetKind } from '../../domain/presets/schema'

export type BatchStatus = 'queued' | 'processing' | 'done' | 'error'

export interface BatchItem {
  id: string
  file: File
  status: BatchStatus
  asset?: ProcessedAsset
  error?: string
}

type Processor = (file: File, profile: ImageRequirements) => Promise<ProcessedAsset>

/** Decode a file for the duration of one job, then free its pixels. */
async function withDecoded<T>(file: File, use: (source: DrawableSource) => Promise<T>): Promise<T> {
  assertDecodableFile(file)
  const source = await decodeImage(file)
  try {
    return await use(source)
  } finally {
    releaseDecoded(source)
  }
}

/**
 * Process one photo with an automatic centre crop (T026): the largest
 * centred rectangle of the target aspect ratio, or the full image when the
 * requirements set none.
 */
export const processSinglePhoto: Processor = (file, profile) =>
  withDecoded(file, (source) =>
    processPhoto({
      source,
      cropRect: computeCropRect(
        source.width,
        source.height,
        cropAspectRatio(profile) ?? source.width / source.height,
      ),
      profile,
      fileName: file.name,
    }),
  )

export const processSingleSignature: Processor = (file, profile) =>
  withDecoded(file, (source) => processSignature({ source, profile, fileName: file.name }))

export const processSingleThumb: Processor = (file, profile) =>
  withDecoded(file, (source) => processThumb({ source, profile, fileName: file.name }))

export type BatchKind = PresetAssetKind | 'thumb'

function getProcessor(kind: BatchKind) {
  if (kind === 'signature') return processSingleSignature
  if (kind === 'thumbImpression' || kind === 'thumb') return processSingleThumb
  return processSinglePhoto
}

/**
 * Sequential batch processor (T026) — bounds memory and worker contention
 * by processing one file at a time (not parallel). Returns per-file results
 * in input order. Never throws as a whole; per-file errors are captured.
 */
export async function processBatchPhotos(
  files: File[],
  profile: ImageRequirements,
  onProgress?: (index: number, total: number, item: BatchItem) => void,
): Promise<BatchItem[]> {
  return processBatch(files, 'photo', profile, onProgress)
}

export async function processBatch(
  files: File[],
  kind: BatchKind,
  profile: ImageRequirements,
  onProgress?: (index: number, total: number, item: BatchItem) => void,
  /** Stops before the next file; files not reached stay `queued`. */
  signal?: AbortSignal,
): Promise<BatchItem[]> {
  const processor = getProcessor(kind)
  const kindLabel = kind === 'thumbImpression' ? 'thumb' : kind
  const results: BatchItem[] = files.map((file, index) => ({
    id: `${file.name}-${index}-${Date.now()}`,
    file,
    status: 'queued' as BatchStatus,
  }))

  for (let i = 0; i < results.length; i++) {
    if (signal?.aborted) break
    const item = results[i]
    item.status = 'processing'
    onProgress?.(i, files.length, item)
    try {
      const asset = await processor(item.file, profile)
      item.asset = asset
      item.status = 'done'
    } catch (cause) {
      item.error =
        cause instanceof Error ? cause.message : `This ${kindLabel} could not be processed.`
      item.status = 'error'
    }
    onProgress?.(i, files.length, item)
  }

  return results
}
