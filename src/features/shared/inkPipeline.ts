import { trimToCanvas } from '../../processing/trim'
import { resizeToCanvas } from '../../processing/resize'
import { type CanvasLike, type DrawableSource } from '../../processing/crop'
import { computeFitDimensions } from '../../processing/geometry'
import {
  createCanvasEncoder,
  optimizeEncoding,
  type EncodableCanvas,
} from '../../processing/optimize'
import type { ImageRequirements, OutputFormat } from '../../domain/requirements/types'
import type { ProcessedOutputData } from '../../domain/jobs/result'
import { describeOutput, outputFileName } from './output'

export type InkKind = 'signature' | 'thumb'

/**
 * Ink assets are "fit within" (validation uses `within` mode), so the
 * optimizer may shrink them when a size limit cannot be met — the only
 * recourse for PNG, whose encoder ignores quality (MVP audit finding I1).
 */
const ALLOWED_SCALES = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3]
/** Prefer a smaller sharp image over a full-size one full of artefacts. */
const PREFERRED_MIN_QUALITY = 0.5

const KIND = {
  signature: { fallbackName: 'signature', fallbackFormat: 'png', paperReach: 1 },
  thumb: { fallbackName: 'thumb', fallbackFormat: 'jpeg', paperReach: 4 },
} as const

/** Trim (and optionally clean) an ink image; the preview uses this too. */
export function prepareInk(
  source: DrawableSource,
  kind: InkKind,
  cleanPaper: boolean | undefined,
): CanvasLike {
  return trimToCanvas(source, undefined, { cleanPaper, paperReach: KIND[kind].paperReach })
}

/**
 * Trim empty margins → clean paper → fit resize → encode → optimize →
 * validate. Identical code runs in-thread and in the worker (T018).
 */
export async function computeInkOutput(
  kind: InkKind,
  input: { source: DrawableSource; profile: ImageRequirements; fileName: string },
): Promise<ProcessedOutputData> {
  const { profile } = input
  const trimmed = prepareInk(input.source, kind, profile.cleanPaper)
  const natural = { width: trimmed.width, height: trimmed.height }
  const target = profile.dimensions ? computeFitDimensions(natural, profile.dimensions) : natural
  const resized = resizeToCanvas(trimmed as unknown as DrawableSource, target)
  const format: OutputFormat = profile.format ?? KIND[kind].fallbackFormat

  const encodeAt = createCanvasEncoder(resized as unknown as EncodableCanvas, format, profile.dpi)
  const { fileSize } = profile
  let optimization = await optimizeEncoding(encodeAt, {
    fileSize,
    minQuality: PREFERRED_MIN_QUALITY,
    allowedScales: fileSize ? ALLOWED_SCALES : undefined,
  })
  if (optimization.outcome === 'too-large') {
    optimization = await optimizeEncoding(encodeAt, { fileSize, allowedScales: ALLOWED_SCALES })
  }

  return describeOutput({
    optimization,
    size: target,
    format,
    profile,
    fileName: outputFileName(input.fileName, KIND[kind].fallbackName, format),
    dimensionMode: 'within',
  })
}
