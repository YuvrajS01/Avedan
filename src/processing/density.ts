import type { OutputFormat } from '../domain/requirements/types'
import { blobToUint8Array, crc32 } from '../utils/zip'

/**
 * Record print density (DPI) in an encoded image. Canvas exports always claim
 * 72/96 DPI, so a "35 × 45 mm at 300 DPI" photo would print at the wrong size
 * and fail portals that read the density field. Pixels are never touched.
 */

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

/** Set the JFIF density, adding the header segment when it is missing. */
export function setJpegDensity(bytes: Uint8Array, dpi: number): Uint8Array {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes
  const hi = (dpi >> 8) & 0xff
  const lo = dpi & 0xff
  const isJfif =
    bytes[2] === 0xff &&
    bytes[3] === 0xe0 &&
    String.fromCharCode(...bytes.subarray(6, 10)) === 'JFIF'
  if (isJfif) {
    const out = bytes.slice()
    out.set([1, hi, lo, hi, lo], 13)
    return out
  }
  const segment = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, hi, lo, hi, lo, 0, 0]
  return concat([bytes.subarray(0, 2), new Uint8Array(segment), bytes.subarray(2)])
}

/** Length of the PNG signature plus the mandatory first (IHDR) chunk. */
const PNG_HEADER_LENGTH = 33

/** Insert a pHYs chunk (pixels per metre) straight after IHDR. */
export function setPngDensity(bytes: Uint8Array, dpi: number): Uint8Array {
  if (bytes.length < PNG_HEADER_LENGTH || bytes[0] !== 0x89 || bytes[1] !== 0x50) return bytes
  const perMetre = Math.round(dpi / 0.0254)
  const chunk = new Uint8Array(21)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, 9)
  chunk.set([0x70, 0x48, 0x59, 0x73], 4)
  view.setUint32(8, perMetre)
  view.setUint32(12, perMetre)
  chunk[16] = 1
  view.setUint32(17, crc32(chunk.subarray(4, 17)))
  return concat([
    bytes.subarray(0, PNG_HEADER_LENGTH),
    chunk,
    bytes.subarray(PNG_HEADER_LENGTH),
  ])
}

export async function withDensity(blob: Blob, format: OutputFormat, dpi: number): Promise<Blob> {
  const density = Math.round(dpi)
  // WebP has no density field outside EXIF.
  if (format === 'webp' || !(density > 0 && density <= 0xffff)) return blob
  const bytes = await blobToUint8Array(blob)
  const out = format === 'jpeg' ? setJpegDensity(bytes, density) : setPngDensity(bytes, density)
  return new Blob([out as Uint8Array<ArrayBuffer>], { type: blob.type })
}
