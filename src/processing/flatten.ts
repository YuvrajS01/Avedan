import { defaultCanvasFactory, drawWithContext, type CanvasFactory, type CanvasLike, type DrawableSource } from './crop'

/**
 * Composite `source` over opaque white. JPEG has no alpha channel, and
 * browsers encode transparent pixels as black, so anything headed for JPEG
 * (or pixel analysis that assumes paper) must be flattened first.
 */
export function flattenToWhite(
  source: DrawableSource,
  createCanvas: CanvasFactory = defaultCanvasFactory,
): CanvasLike {
  const { width, height } = source
  return drawWithContext(createCanvas(width, height), (ctx) => {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(source, 0, 0, width, height)
  })
}
