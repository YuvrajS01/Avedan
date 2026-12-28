import type { AssetOutcome, ProcessedAsset, ProcessedOutputData } from '../../domain/jobs/result'
import type { ImageRequirements, OutputFormat } from '../../domain/requirements/types'
import { validateOutput } from '../../domain/validation/engine'
import type { OptimizationResult } from '../../processing/optimize'
import type { Size } from '../../processing/geometry'

export function outputFileName(source: string, fallback: string, format: OutputFormat): string {
  const base = source.replace(/\.[^.]+$/, '') || fallback
  return `${base}-avedan.${format === 'jpeg' ? 'jpg' : format}`
}

/** Assemble and validate a finished output; shared by every pipeline. */
export function describeOutput(input: {
  optimization: OptimizationResult
  size: Size
  format: OutputFormat
  profile: ImageRequirements
  fileName: string
  dimensionMode?: 'exact' | 'within'
}): ProcessedOutputData {
  const { optimization, format, profile } = input
  // The optimizer may have scaled down; report what was actually encoded.
  const width = Math.max(1, Math.round(input.size.width * optimization.scale))
  const height = Math.max(1, Math.round(input.size.height * optimization.scale))
  const { sizeBytes } = optimization
  return {
    blob: optimization.blob,
    fileName: input.fileName,
    width,
    height,
    format,
    sizeBytes,
    quality: optimization.quality,
    outcome: optimization.outcome as AssetOutcome,
    dpi: format === 'webp' ? undefined : profile.dpi,
    validation: validateOutput(
      profile,
      { width, height, format, sizeBytes },
      { dimensionMode: input.dimensionMode },
    ),
  }
}

/** Attach the main-thread-only object URL used for preview and download. */
export function withSessionUrl(data: ProcessedOutputData): ProcessedAsset {
  return {
    ...data,
    url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(data.blob) : '',
  }
}
