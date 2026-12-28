import { correctPerspective, estimateQuadSize, type Quad } from '../../processing/perspective'
import {
  createCanvasEncoder,
  optimizeEncoding,
  type EncodableCanvas,
} from '../../processing/optimize'
import type { ImageRequirements, OutputFormat } from '../../domain/requirements/types'
import type { ProcessedAsset, ProcessedOutputData } from '../../domain/jobs/result'
import type { DrawableSource } from '../../processing/crop'
import { processWithOptionalWorker } from '../../workers/client'
import { describeOutput, outputFileName, withSessionUrl } from '../shared/output'

interface DocumentInput {
  source: DrawableSource
  /** Page corners in source pixels. */
  quad: Quad
  profile: ImageRequirements
  fileName: string
}

/**
 * Serializable document pipeline: perspective correct → optimize → validate.
 * Without target dimensions the page keeps its own outlined size.
 */
export async function computeDocumentOutput(input: DocumentInput): Promise<ProcessedOutputData> {
  const { profile } = input
  const size = profile.dimensions ?? estimateQuadSize(input.quad)
  const corrected = correctPerspective(input.source, input.quad, size.width, size.height)
  const format: OutputFormat = profile.format ?? 'jpeg'

  const optimization = await optimizeEncoding(
    createCanvasEncoder(corrected as unknown as EncodableCanvas, format, profile.dpi),
    { fileSize: profile.fileSize },
  )
  return describeOutput({
    optimization,
    size,
    format,
    profile,
    fileName: outputFileName(input.fileName, 'document', format),
  })
}

export async function processDocument(input: DocumentInput): Promise<ProcessedAsset> {
  return withSessionUrl(
    await processWithOptionalWorker({ kind: 'document', ...input }, () =>
      computeDocumentOutput(input),
    ),
  )
}
