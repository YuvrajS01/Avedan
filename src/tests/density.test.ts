import { describe, expect, it } from 'vitest'
import { setJpegDensity, setPngDensity, withDensity } from '../processing/density'
import { crc32 } from '../utils/zip'

const JFIF = [0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]

describe('print density', () => {
  it('rewrites an existing JFIF density without changing the size', () => {
    const out = setJpegDensity(new Uint8Array([...JFIF, 0xff, 0xd9]), 300)
    expect(out).toHaveLength(JFIF.length + 2)
    // unit = dots per inch, then 300 × 300 big-endian
    expect(Array.from(out.subarray(13, 18))).toEqual([1, 1, 44, 1, 44])
  })

  it('adds a JFIF segment when the encoder omitted it', () => {
    const out = setJpegDensity(new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0, 2]), 200)
    expect(Array.from(out.subarray(0, 4))).toEqual([0xff, 0xd8, 0xff, 0xe0])
    expect(Array.from(out.subarray(13, 18))).toEqual([1, 0, 200, 0, 200])
    expect(Array.from(out.subarray(20))).toEqual([0xff, 0xdb, 0, 2])
  })

  it('inserts a valid pHYs chunk after the PNG header', () => {
    const png = new Uint8Array(40)
    png.set([0x89, 0x50, 0x4e, 0x47])
    const out = setPngDensity(png, 300)
    const view = new DataView(out.buffer)
    expect(String.fromCharCode(...out.subarray(37, 41))).toBe('pHYs')
    expect(view.getUint32(41)).toBe(11811)
    expect(view.getUint32(50)).toBe(crc32(out.subarray(37, 50)))
    expect(out).toHaveLength(61)
  })

  it('leaves unknown data, WebP and unusable densities alone', async () => {
    const other = new Uint8Array([1, 2, 3])
    expect(setJpegDensity(other, 300)).toBe(other)
    expect(setPngDensity(other, 300)).toBe(other)
    const webp = new Blob([other], { type: 'image/webp' })
    expect(await withDensity(webp, 'webp', 300)).toBe(webp)
    expect(await withDensity(webp, 'jpeg', 0)).toBe(webp)
  })
})
