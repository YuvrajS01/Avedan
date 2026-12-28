import type { InkBounds } from './trim'

/**
 * Paper-aware ink analysis for signatures and thumb impressions.
 *
 * A photographed sheet is grey and unevenly lit, so a fixed "near white"
 * threshold treats the whole page as ink. Instead, the paper brightness is
 * estimated locally and every pixel is judged by how much darker it is than
 * the paper around it. Deterministic heuristics only — no models (D007).
 */

export interface InkAnalysisOptions {
  /**
   * How far (in blocks) to look for paper around a pixel. Thin strokes need
   * little; solid blobs such as thumb impressions need more.
   */
  paperReach?: number
}

export interface InkAnalysis {
  /** Darkness relative to local paper, 0 (paper) to 255 (black). */
  darkness: Uint8Array
  /** Darkness at or below which a pixel is paper. */
  paperLimit: number
  /** Darkness at or above which a pixel is fully ink. */
  inkLimit: number
  /** Local paper brightness, one value per block. */
  paper: Float32Array
  columns: number
  rows: number
  blockSize: number
}

const BLOCKS_ACROSS = 24
const MIN_BLOCK = 8
/** Darkest pixels must differ from paper by this much to count as ink. */
const MIN_INK_DARKNESS = 0.14 * 255
/** An image whose brightest areas are darker than this has no visible paper. */
const MIN_PAPER_LUMA = 90
/** Removing lone noise pixels only makes sense on photo-sized inputs. */
const DESPECKLE_MIN_SIZE = 64

function lumaAt(pixels: Uint8ClampedArray, i: number): number {
  return 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]
}

/** Value below which `fraction` of the histogram's samples fall. */
function percentile(histogram: Uint32Array, total: number, fraction: number): number {
  const wanted = total * fraction
  let seen = 0
  for (let value = 0; value < histogram.length; value++) {
    seen += histogram[value]
    if (seen >= wanted) return value
  }
  return histogram.length - 1
}

/** Bilinear lookup between block centres. */
function paperAt(analysis: Pick<InkAnalysis, 'paper' | 'columns' | 'rows' | 'blockSize'>, x: number, y: number): number {
  const { paper, columns, rows, blockSize } = analysis
  const bx = Math.min(Math.max((x + 0.5) / blockSize - 0.5, 0), columns - 1)
  const by = Math.min(Math.max((y + 0.5) / blockSize - 0.5, 0), rows - 1)
  const x0 = Math.floor(bx)
  const y0 = Math.floor(by)
  const x1 = Math.min(x0 + 1, columns - 1)
  const y1 = Math.min(y0 + 1, rows - 1)
  const fx = bx - x0
  const fy = by - y0
  const top = paper[y0 * columns + x0] * (1 - fx) + paper[y0 * columns + x1] * fx
  const bottom = paper[y1 * columns + x0] * (1 - fx) + paper[y1 * columns + x1] * fx
  return top * (1 - fy) + bottom * fy
}

/**
 * Separate ink from paper in an opaque RGBA buffer.
 * Returns null when nothing stands out from the paper, or no paper is visible.
 */
export function analyzeInk(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  options: InkAnalysisOptions = {},
): InkAnalysis | null {
  const reach = options.paperReach ?? 1
  const blockSize = Math.max(MIN_BLOCK, Math.ceil(Math.max(width, height) / BLOCKS_ACROSS))
  const columns = Math.ceil(width / blockSize)
  const rows = Math.ceil(height / blockSize)

  // Bright percentile per block: ignores strokes crossing the block.
  const raw = new Float32Array(columns * rows)
  const histogram = new Uint32Array(256)
  let brightest = 0
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      histogram.fill(0)
      const xEnd = Math.min(width, (column + 1) * blockSize)
      const yEnd = Math.min(height, (row + 1) * blockSize)
      let count = 0
      for (let y = row * blockSize; y < yEnd; y++) {
        for (let x = column * blockSize; x < xEnd; x++) {
          histogram[Math.round(lumaAt(pixels, (y * width + x) * 4))]++
          count++
        }
      }
      const value = percentile(histogram, count, 0.8)
      raw[row * columns + column] = value
      if (value > brightest) brightest = value
    }
  }
  if (brightest < MIN_PAPER_LUMA) return null

  // Spread paper brightness over blocks that are mostly covered in ink.
  const paper = new Float32Array(columns * rows)
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      let best = 1
      for (let r = Math.max(0, row - reach); r <= Math.min(rows - 1, row + reach); r++) {
        for (let c = Math.max(0, column - reach); c <= Math.min(columns - 1, column + reach); c++) {
          best = Math.max(best, raw[r * columns + c])
        }
      }
      paper[row * columns + column] = best
    }
  }

  const grid = { paper, columns, rows, blockSize }
  const darkness = new Uint8Array(width * height)
  histogram.fill(0)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      const relative = 1 - lumaAt(pixels, p * 4) / paperAt(grid, x, y)
      const value = Math.max(0, Math.round(relative * 255))
      darkness[p] = value
      histogram[value]++
    }
  }

  // Thresholds follow the pen: faint ink still separates from paper.
  const darkest = percentile(histogram, width * height, 0.9995)
  if (darkest < MIN_INK_DARKNESS) return null
  return {
    ...grid,
    darkness,
    paperLimit: Math.max(0.07 * 255, darkest * 0.25),
    inkLimit: darkest * 0.6,
  }
}

/** Bounding box of the ink found by `analyzeInk`, ignoring lone noise pixels. */
export function inkBoundsFromAnalysis(
  analysis: InkAnalysis,
  width: number,
  height: number,
): InkBounds | null {
  const { darkness, paperLimit } = analysis
  const despeckle = Math.min(width, height) >= DESPECKLE_MIN_SIZE
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (darkness[y * width + x] <= paperLimit) continue
      if (despeckle) {
        let neighbours = 0
        for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
          for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
            if (darkness[ny * width + nx] > paperLimit) neighbours++
          }
        }
        // The pixel itself is included in the count.
        if (neighbours < 3) continue
      }
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }

  if (maxX < 0) return null
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
}

/**
 * Turn paper pure white in place while keeping the ink's own colour and its
 * soft edges. Shading is divided out, so shadows on the page disappear.
 */
export function whitenPaper(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  analysis: InkAnalysis,
): void {
  const { darkness, paperLimit, inkLimit } = analysis
  const range = Math.max(1, inkLimit - paperLimit)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      const i = p * 4
      const strength = Math.min(1, Math.max(0, (darkness[p] - paperLimit) / range))
      const gain = 255 / paperAt(analysis, x, y)
      for (let channel = 0; channel < 3; channel++) {
        const lit = Math.min(255, pixels[i + channel] * gain)
        pixels[i + channel] = 255 + (lit - 255) * strength
      }
      pixels[i + 3] = 255
    }
  }
}
