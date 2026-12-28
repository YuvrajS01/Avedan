import type { DrawableSource } from '../../processing/crop'
import type { ImageRequirements } from '../../domain/requirements/types'
import type { ProcessedAsset, ProcessedOutputData } from '../../domain/jobs/result'
import { processWithOptionalWorker } from '../../workers/client'
import { computeInkOutput } from '../shared/inkPipeline'
import { withSessionUrl } from '../shared/output'

interface ThumbInput {
  source: DrawableSource
  profile: ImageRequirements
  fileName: string
}

/** Serializable thumb pipeline; identical in-thread and in-worker (T018). */
export function computeThumbOutput(input: ThumbInput): Promise<ProcessedOutputData> {
  return computeInkOutput('thumb', input)
}

export async function processThumb(input: ThumbInput): Promise<ProcessedAsset> {
  return withSessionUrl(
    await processWithOptionalWorker({ kind: 'thumb', ...input }, () => computeThumbOutput(input)),
  )
}
