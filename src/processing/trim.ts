import { cropToCanvas, defaultCanvasFactory, type CanvasFactory, type CanvasLike, type DrawableSource } from './crop'
import { ProcessingError } from './errors'
import { flattenToWhite } from './flatten'
import { analyzeInk, inkBoundsFromAnalysis, whitenPaper, type InkAnalysisOptions } from './ink'
import { resizeToCanvas } from './resize'

export interface TrimOptions {
  /** Luminance (0–255) at or below which a pixel counts as ink. */
  maxLuminance?: number
  /** Alpha (0–255) at or above which a pixel can count as ink. */
  minAlpha?: number
}

export interface InkBounds {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Bounding box of "ink" (dark or opaque pixels) in an RGBA pixel buffer.
 * Returns null when the input contains no ink at all.
 */
export function computeInkBounds(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  options: TrimOptions = {},
): InkBounds | null {
  const maxLuminance = options.maxLuminance ?? 245
  const minAlpha = options.minAlpha ?? 8

  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (pixels[i + 3] < minAlpha) continue
      const luminance =
        0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
      if (luminance <= maxLuminance) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }

  if (maxX < 0 || maxY < 0) return null
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

/** Longest side analysed; beyond this extra pixels only cost memory. */
const MAX_INK_SIDE = 3000

export interface PrepareInkOptions extends InkAnalysisOptions {
  /** Turn the paper pure white, keeping the ink colour. */
  cleanPaper?: boolean
}

/**
 * Render `source` over white and crop away the empty paper around the ink.
 * Works for flat digital images as well as unevenly lit photos of paper.
 * Throws `invalid-input` when no content is found (empty signature).
 */
export function trimToCanvas(
  source: DrawableSource,
  createCanvas: CanvasFactory = defaultCanvasFactory,
  options: PrepareInkOptions = {},
): CanvasLike {
  const longest = Math.max(source.width, source.height)
  const input =
    longest > MAX_INK_SIDE
      ? (resizeToCanvas(
          source,
          {
            width: Math.max(1, Math.round((source.width * MAX_INK_SIDE) / longest)),
            height: Math.max(1, Math.round((source.height * MAX_INK_SIDE) / longest)),
          },
          createCanvas,
        ) as unknown as DrawableSource)
      : source
  const { width, height } = input

  const work = flattenToWhite(input, createCanvas)
  const ctx = work.getContext('2d')
  if (!ctx || typeof ctx.getImageData !== 'function') {
    throw new ProcessingError('canvas-unavailable', 'Pixel data could not be read.')
  }

  const image = ctx.getImageData(0, 0, width, height)
  const analysis = analyzeInk(image.data, width, height, options)
  // Without visible paper there is nothing to compare against; fall back to
  // the absolute threshold only for images that are dark overall.
  const bounds = analysis
    ? inkBoundsFromAnalysis(analysis, width, height)
    : isDarkImage(image.data)
      ? computeInkBounds(image.data, width, height)
      : null

  if (!bounds) {
    throw new ProcessingError(
      'invalid-input',
      'No signature content was found. Draw or upload an image with clearly visible ink.',
    )
  }

  if (options.cleanPaper && analysis && typeof ctx.putImageData === 'function') {
    whitenPaper(image.data, width, height, analysis)
    ctx.putImageData(image, 0, 0)
  }

  return cropToCanvas(work as unknown as DrawableSource, bounds, createCanvas)
}

function isDarkImage(pixels: Uint8ClampedArray): boolean {
  let sum = 0
  for (let i = 0; i < pixels.length; i += 4) sum += pixels[i] + pixels[i + 1] + pixels[i + 2]
  return pixels.length > 0 && sum / ((pixels.length / 4) * 3) < 90
}
