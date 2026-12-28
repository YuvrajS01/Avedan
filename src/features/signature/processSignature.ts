import type { DrawableSource } from '../../processing/crop'
import type { ImageRequirements } from '../../domain/requirements/types'
import type { ProcessedAsset, ProcessedOutputData } from '../../domain/jobs/result'
import { processWithOptionalWorker } from '../../workers/client'
import { computeInkOutput } from '../shared/inkPipeline'
import { withSessionUrl } from '../shared/output'

interface SignatureInput {
  source: DrawableSource
  profile: ImageRequirements
  fileName: string
}

/** Serializable signature pipeline; identical in-thread and in-worker (T018). */
export function computeSignatureOutput(input: SignatureInput): Promise<ProcessedOutputData> {
  return computeInkOutput('signature', input)
}

export async function processSignature(input: SignatureInput): Promise<ProcessedAsset> {
  return withSessionUrl(
    await processWithOptionalWorker({ kind: 'signature', ...input }, () => computeSignatureOutput(input)),
  )
}
