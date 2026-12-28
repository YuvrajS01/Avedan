import { describe, expect, it } from 'vitest'
import { analyzeInk, inkBoundsFromAnalysis, whitenPaper } from '../processing/ink'

const WIDTH = 240
const HEIGHT = 160

/** Unevenly lit grey paper with sensor noise and an optional ink stroke. */
function paperPhoto(ink?: { x: number; y: number; width: number; height: number; darkness: number }) {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4)
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const light = 215 - (y / HEIGHT) * 60 + (((x * 7 + y * 13) % 5) - 2)
      const inked =
        ink && x >= ink.x && x < ink.x + ink.width && y >= ink.y && y < ink.y + ink.height
      const value = inked ? light * (1 - ink.darkness) : light
      pixels.set([value * 0.98, value * 0.98, value, 255], (y * WIDTH + x) * 4)
    }
  }
  return pixels
}

describe('ink on photographed paper', () => {
  const stroke = { x: 60, y: 70, width: 100, height: 4, darkness: 0.8 }

  it('finds only the ink despite grey paper and a lighting gradient', () => {
    const analysis = analyzeInk(paperPhoto(stroke), WIDTH, HEIGHT)
    expect(analysis).not.toBeNull()
    const { x, y, width, height } = stroke
    expect(inkBoundsFromAnalysis(analysis!, WIDTH, HEIGHT)).toEqual({ x, y, width, height })
  })

  it('still separates a faint pen', () => {
    const { x, y, width, height } = stroke
    const analysis = analyzeInk(paperPhoto({ ...stroke, darkness: 0.25 }), WIDTH, HEIGHT)
    expect(inkBoundsFromAnalysis(analysis!, WIDTH, HEIGHT)).toEqual({ x, y, width, height })
  })

  it('reports blank paper as having no ink', () => {
    expect(analyzeInk(paperPhoto(), WIDTH, HEIGHT)).toBeNull()
  })

  it('ignores isolated dark specks', () => {
    const pixels = paperPhoto(stroke)
    pixels.set([10, 10, 10, 255], (5 * WIDTH + 5) * 4)
    const bounds = inkBoundsFromAnalysis(analyzeInk(pixels, WIDTH, HEIGHT)!, WIDTH, HEIGHT)
    expect(bounds).toMatchObject({ x: 60, y: 70 })
  })

  it('whitens paper and keeps the ink dark', () => {
    const pixels = paperPhoto(stroke)
    whitenPaper(pixels, WIDTH, HEIGHT, analyzeInk(pixels, WIDTH, HEIGHT)!)
    const at = (x: number, y: number) => pixels[(y * WIDTH + x) * 4]
    expect(at(3, 3)).toBe(255)
    expect(at(230, 155)).toBe(255)
    expect(at(100, 72)).toBeLessThan(80)
  })

  it('finds a solid blob such as a thumb impression', () => {
    const blob = { x: 70, y: 30, width: 90, height: 100, darkness: 0.6 }
    const analysis = analyzeInk(paperPhoto(blob), WIDTH, HEIGHT, { paperReach: 4 })
    const bounds = inkBoundsFromAnalysis(analysis!, WIDTH, HEIGHT)!
    expect(Math.abs(bounds.x - blob.x)).toBeLessThanOrEqual(2)
    expect(Math.abs(bounds.height - blob.height)).toBeLessThanOrEqual(4)
  })
})
