import { defaultCanvasFactory, drawWithContext, type CanvasFactory, type CanvasLike, type DrawableSource } from './crop'

/** Rotate `source` by 90° clockwise into a new canvas. */
export function rotateQuarterTurn(
  source: DrawableSource,
  createCanvas: CanvasFactory = defaultCanvasFactory,
): CanvasLike {
  const { width, height } = source
  return drawWithContext(createCanvas(height, width), (ctx) => {
    ctx.setTransform(0, 1, -1, 0, height, 0)
    ctx.drawImage(source, 0, 0, width, height)
  })
}
