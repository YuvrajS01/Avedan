import { describe, expect, it } from 'vitest'
import type { DrawableSource } from '../processing/crop'
import {
  clampQuad,
  correctPerspective,
  defaultQuadForImage,
  estimateQuadSize,
  homographyForQuad,
  isConvexQuad,
  warpPerspective,
} from '../processing/perspective'

describe('perspective helpers (T030)', () => {
  it('creates default quad inset by 5%', () => {
    const quad = defaultQuadForImage(1000, 800)
    expect(quad.tl).toEqual({ x: 50, y: 40 })
    expect(quad.tr).toEqual({ x: 950, y: 40 })
    expect(quad.br).toEqual({ x: 950, y: 760 })
    expect(quad.bl).toEqual({ x: 50, y: 760 })
  })

  it('clamps quad inside image bounds', () => {
    const quad = {
      tl: { x: -10, y: -20 },
      tr: { x: 1010, y: -5 },
      br: { x: 1010, y: 810 },
      bl: { x: -10, y: 810 },
    }
    const clamped = clampQuad(quad, 1000, 800)
    expect(clamped.tl).toEqual({ x: 0, y: 0 })
    expect(clamped.tr).toEqual({ x: 1000, y: 0 })
    expect(clamped.br).toEqual({ x: 1000, y: 800 })
    expect(clamped.bl).toEqual({ x: 0, y: 800 })
  })

  it('rejects crossed or collapsed corners with a helpful message', () => {
    const source = { width: 100, height: 100 } as unknown as DrawableSource
    const square = defaultQuadForImage(100, 100)
    const crossed = { ...square, tl: square.tr, tr: square.tl }
    const point = { x: 5, y: 5 }
    expect(isConvexQuad(square)).toBe(true)
    expect(() => correctPerspective(source, crossed, 10, 10)).toThrow(/corners overlap or cross/i)
    expect(() =>
      correctPerspective(source, { tl: point, tr: point, br: point, bl: point }, 10, 10),
    ).toThrow(/corners overlap or cross/i)
  })
})

describe('projective transform', () => {
  // A page seen at an angle: narrow at the top, wide at the bottom.
  const quad = {
    tl: { x: 40, y: 20 },
    tr: { x: 100, y: 20 },
    br: { x: 130, y: 130 },
    bl: { x: 10, y: 130 },
  }
  const project = (u: number, v: number) => {
    const { a, b, c, d, e, f, g, h } = homographyForQuad(quad)
    const w = g * u + h * v + 1
    return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w }
  }

  it('maps the unit square onto the four corners', () => {
    const corners = [
      [project(0, 0), quad.tl],
      [project(1, 0), quad.tr],
      [project(1, 1), quad.br],
      [project(0, 1), quad.bl],
    ]
    for (const [actual, expected] of corners) {
      expect(actual.x).toBeCloseTo(expected.x, 6)
      expect(actual.y).toBeCloseTo(expected.y, 6)
    }
  })

  it('sends the page centre to where its diagonals cross', () => {
    // Diagonals of a projected rectangle still meet at its centre; the old
    // two-triangle approximation missed this by a wide margin.
    const { tl, tr, br, bl } = quad
    const t =
      ((tr.x - tl.x) * (bl.y - tr.y) - (tr.y - tl.y) * (bl.x - tr.x)) /
      ((br.x - tl.x) * (bl.y - tr.y) - (br.y - tl.y) * (bl.x - tr.x))
    const centre = project(0.5, 0.5)
    expect(centre.x).toBeCloseTo(tl.x + t * (br.x - tl.x), 6)
    expect(centre.y).toBeCloseTo(tl.y + t * (br.y - tl.y), 6)
  })

  it('reproduces pixels exactly for an axis-aligned quad', () => {
    const source = new Uint8ClampedArray(4 * 4 * 4).map((_, i) => (i % 4 === 3 ? 255 : i * 3))
    const full = { tl: { x: 0, y: 0 }, tr: { x: 4, y: 0 }, br: { x: 4, y: 4 }, bl: { x: 0, y: 4 } }
    expect(Array.from(warpPerspective(source, 4, 4, full, 4, 4))).toEqual(Array.from(source))
  })

  it('estimates page size from the longest opposite edges', () => {
    expect(estimateQuadSize(quad).width).toBe(120)
  })
})
