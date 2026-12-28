import {
  cropToCanvas,
  defaultCanvasFactory,
  type CanvasFactory,
  type CanvasLike,
  type DrawableSource,
} from './crop'
import { ProcessingError } from './errors'
import { flattenToWhite } from './flatten'
import { resizeToCanvas } from './resize'

export interface Point {
  x: number
  y: number
}

export interface Quad {
  tl: Point
  tr: Point
  br: Point
  bl: Point
}

/**
 * Coefficients of the projective map from the unit square to a quad:
 *   x = (a·u + b·v + c) / (g·u + h·v + 1)
 *   y = (d·u + e·v + f) / (g·u + h·v + 1)
 */
export interface Homography {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
  g: number
  h: number
}

/** Closed-form unit-square → quad projection (Heckbert, 1989). */
export function homographyForQuad({ tl, tr, br, bl }: Quad): Homography {
  const sx = tl.x - tr.x + br.x - bl.x
  const sy = tl.y - tr.y + br.y - bl.y
  const dx1 = tr.x - br.x
  const dx2 = bl.x - br.x
  const dy1 = tr.y - br.y
  const dy2 = bl.y - br.y
  const det = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / det
  const h = (dx1 * sy - sx * dy1) / det
  return {
    a: tr.x - tl.x + g * tr.x,
    b: bl.x - tl.x + h * bl.x,
    c: tl.x,
    d: tr.y - tl.y + g * tr.y,
    e: bl.y - tl.y + h * bl.y,
    f: tl.y,
    g,
    h,
  }
}

/** True when the corners form a proper, un-crossed outline. */
export function isConvexQuad({ tl, tr, br, bl }: Quad): boolean {
  const points = [tl, tr, br, bl]
  return points.every((p, i) => {
    const q = points[(i + 1) % 4]
    const r = points[(i + 2) % 4]
    return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) > 1
  })
}

function distance(p: Point, q: Point): number {
  return Math.hypot(p.x - q.x, p.y - q.y)
}

/** Approximate size of the outlined page, from its longest opposite edges. */
export function estimateQuadSize({ tl, tr, br, bl }: Quad): { width: number; height: number } {
  return {
    width: Math.max(1, Math.round(Math.max(distance(tl, tr), distance(bl, br)))),
    height: Math.max(1, Math.round(Math.max(distance(tl, bl), distance(tr, br)))),
  }
}

/** Resample `quad` out of an RGBA buffer into a straight width × height buffer. */
export function warpPerspective(
  source: Uint8ClampedArray,
  sourceWidth: number,
  sourceHeight: number,
  quad: Quad,
  width: number,
  height: number,
  out: Uint8ClampedArray = new Uint8ClampedArray(width * height * 4),
): Uint8ClampedArray {
  const { a, b, c, d, e, f, g, h } = homographyForQuad(quad)
  const maxX = sourceWidth - 1
  const maxY = sourceHeight - 1

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width
      const w = g * u + h * v + 1
      // Quad coordinates are pixel edges; samples sit at pixel centres.
      const sx = Math.min(Math.max((a * u + b * v + c) / w - 0.5, 0), maxX)
      const sy = Math.min(Math.max((d * u + e * v + f) / w - 0.5, 0), maxY)
      const x0 = Math.floor(sx)
      const y0 = Math.floor(sy)
      const fx = sx - x0
      const fy = sy - y0
      const i00 = (y0 * sourceWidth + x0) * 4
      const i10 = x0 < maxX ? i00 + 4 : i00
      const below = y0 < maxY ? sourceWidth * 4 : 0
      const o = (y * width + x) * 4
      for (let channel = 0; channel < 3; channel++) {
        const top = source[i00 + channel] * (1 - fx) + source[i10 + channel] * fx
        const bottom =
          source[i00 + below + channel] * (1 - fx) + source[i10 + below + channel] * fx
        out[o + channel] = top * (1 - fy) + bottom * fy
      }
      out[o + 3] = 255
    }
  }
  return out
}

/**
 * Perspective-correct a quadrilateral of `source` (pixel coordinates) into an
 * upright rectangle using a true projective transform. Large sources are
 * shrunk first so fine text is averaged rather than skipped.
 */
export function correctPerspective(
  source: DrawableSource,
  quad: Quad,
  targetWidth: number,
  targetHeight: number,
  createCanvas: CanvasFactory = defaultCanvasFactory,
): CanvasLike {
  if (!isConvexQuad(quad)) {
    throw new ProcessingError(
      'invalid-input',
      'The corners overlap or cross. Move each handle to its own corner of the page.',
    )
  }

  const xs = [quad.tl.x, quad.tr.x, quad.br.x, quad.bl.x]
  const ys = [quad.tl.y, quad.tr.y, quad.br.y, quad.bl.y]
  const x = Math.max(0, Math.floor(Math.min(...xs)))
  const y = Math.max(0, Math.floor(Math.min(...ys)))
  const region = {
    x,
    y,
    width: Math.max(1, Math.min(source.width, Math.ceil(Math.max(...xs))) - x),
    height: Math.max(1, Math.min(source.height, Math.ceil(Math.max(...ys))) - y),
  }

  const page = estimateQuadSize(quad)
  const shrink = Math.min(1, Math.max(targetWidth / page.width, targetHeight / page.height) * 1.25)
  const cropped = flattenToWhite(
    cropToCanvas(source, region, createCanvas) as unknown as DrawableSource,
    createCanvas,
  )
  const work =
    shrink < 1
      ? resizeToCanvas(
          cropped as unknown as DrawableSource,
          {
            width: Math.max(1, Math.round(region.width * shrink)),
            height: Math.max(1, Math.round(region.height * shrink)),
          },
          createCanvas,
        )
      : cropped

  const canvas = createCanvas(targetWidth, targetHeight)
  const input = work.getContext('2d')
  const output = canvas.getContext('2d')
  if (!input || !output) {
    throw new ProcessingError('canvas-unavailable', 'A 2D drawing context could not be created.')
  }

  const scaleX = work.width / region.width
  const scaleY = work.height / region.height
  const local = (point: Point): Point => ({
    x: (point.x - region.x) * scaleX,
    y: (point.y - region.y) * scaleY,
  })
  const image = output.createImageData(targetWidth, targetHeight)
  warpPerspective(
    input.getImageData(0, 0, work.width, work.height).data,
    work.width,
    work.height,
    { tl: local(quad.tl), tr: local(quad.tr), br: local(quad.br), bl: local(quad.bl) },
    targetWidth,
    targetHeight,
    image.data,
  )
  output.putImageData(image, 0, 0)
  return canvas
}

/**
 * Default quad inset by 5% — useful as initial corners for the UI when
 * auto-detection is unavailable. Never touches image edges to make handles visible.
 */
export function defaultQuadForImage(width: number, height: number, insetRatio = 0.05): Quad {
  const insetX = width * insetRatio
  const insetY = height * insetRatio
  return {
    tl: { x: insetX, y: insetY },
    tr: { x: width - insetX, y: insetY },
    br: { x: width - insetX, y: height - insetY },
    bl: { x: insetX, y: height - insetY },
  }
}

/**
 * Clamp quad points inside the source image bounds.
 */
export function clampQuad(quad: Quad, width: number, height: number): Quad {
  const clamp = (point: Point): Point => ({
    x: Math.min(Math.max(point.x, 0), width),
    y: Math.min(Math.max(point.y, 0), height),
  })
  return {
    tl: clamp(quad.tl),
    tr: clamp(quad.tr),
    br: clamp(quad.br),
    bl: clamp(quad.bl),
  }
}
