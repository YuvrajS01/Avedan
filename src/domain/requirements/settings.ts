import { dimensionsFromPhysical, type Size } from '../../processing/geometry'
import type { PresetAssetKind } from '../presets/schema'
import {
  DOCUMENT_PROFILES,
  PHOTO_PROFILES,
  SIGNATURE_PROFILES,
  THUMB_PROFILES,
  type RequirementProfile,
} from './profiles'
import type { ImageRequirements, OutputFormat } from './types'

/** What is being prepared; each kind has its own defaults and templates. */
export type RequirementKind = 'photo' | 'signature' | 'thumb' | 'document'

/** Raw form state behind the requirements panel (strings as typed). */
export interface RequirementSettings {
  width: string
  height: string
  minKb: string
  maxKb: string
  format: OutputFormat
  whiteBg: boolean
  cleanPaper: boolean
  /** Optional physical size (T017); pixels are derived from these. */
  physWidth: string
  physHeight: string
  unit: 'mm' | 'cm'
  dpi: string
}

interface KindConfig {
  /** Preset section that describes this kind. */
  presetKind: PresetAssetKind
  profiles: RequirementProfile[]
  defaults: RequirementSettings
}

const BASE: RequirementSettings = {
  width: '',
  height: '',
  minKb: '',
  maxKb: '',
  format: 'jpeg',
  whiteBg: false,
  cleanPaper: false,
  physWidth: '',
  physHeight: '',
  unit: 'mm',
  dpi: '300',
}

export const KIND_CONFIG: Record<RequirementKind, KindConfig> = {
  photo: {
    presetKind: 'photo',
    profiles: PHOTO_PROFILES,
    defaults: { ...BASE, width: '300', height: '400' },
  },
  signature: {
    presetKind: 'signature',
    profiles: SIGNATURE_PROFILES,
    defaults: { ...BASE, width: '300', height: '100', maxKb: '20', cleanPaper: true },
  },
  thumb: {
    presetKind: 'thumbImpression',
    profiles: THUMB_PROFILES,
    defaults: { ...BASE, width: '240', height: '240', maxKb: '30' },
  },
  document: {
    presetKind: 'photo',
    profiles: DOCUMENT_PROFILES,
    defaults: { ...BASE, width: '1240', height: '1754' },
  },
}

export function toPositiveInt(value: string): number | undefined {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

function physicalMm(settings: RequirementSettings): Size | undefined {
  const factor = settings.unit === 'cm' ? 10 : 1
  // Rounded to 0.01 mm so 3.5 cm does not become 35.000000000000004 mm.
  const toMm = (value: string) => Math.round(Number(value) * factor * 100) / 100
  const width = toMm(settings.physWidth)
  const height = toMm(settings.physHeight)
  return width > 0 && height > 0 && Number.isFinite(width * height) ? { width, height } : undefined
}

/** Pixel size implied by the physical size and DPI, when both are usable. */
export function physicalPixels(settings: RequirementSettings): Size | null {
  const mm = physicalMm(settings)
  const dpi = Number(settings.dpi)
  if (!mm || !Number.isFinite(dpi) || dpi <= 0) return null
  return dimensionsFromPhysical({ widthMm: mm.width, heightMm: mm.height }, dpi)
}

export function profileFromSettings(settings: RequirementSettings): ImageRequirements {
  const width = toPositiveInt(settings.width)
  const height = toPositiveInt(settings.height)
  const minKb = toPositiveInt(settings.minKb)
  const maxKb = toPositiveInt(settings.maxKb)
  const hasDimensions = width !== undefined && height !== undefined
  const hasPhysical = physicalPixels(settings) !== null

  return {
    id: 'manual',
    label: 'Manual',
    dimensions: hasDimensions ? { width, height } : undefined,
    aspectRatio: hasDimensions ? width / height : undefined,
    format: settings.format,
    fileSize:
      minKb !== undefined || maxKb !== undefined
        ? {
            ...(minKb !== undefined ? { minBytes: minKb * 1024 } : {}),
            ...(maxKb !== undefined ? { maxBytes: maxKb * 1024 } : {}),
          }
        : undefined,
    background: settings.whiteBg ? 'white' : undefined,
    physicalSizeMm: hasPhysical ? physicalMm(settings) : undefined,
    dpi: hasPhysical ? Math.round(Number(settings.dpi)) : undefined,
  }
}

/** Fill the panel from a template or form preset. */
export function settingsFromProfile(
  profile: ImageRequirements,
  kind: RequirementKind,
): RequirementSettings {
  const kb = (bytes: number | undefined) => (bytes ? String(Math.round(bytes / 1024)) : '')
  return {
    ...KIND_CONFIG[kind].defaults,
    width: profile.dimensions ? String(profile.dimensions.width) : '',
    height: profile.dimensions ? String(profile.dimensions.height) : '',
    minKb: kb(profile.fileSize?.minBytes),
    maxKb: kb(profile.fileSize?.maxBytes ?? profile.fileSize?.targetBytes),
    format: profile.format ?? KIND_CONFIG[kind].defaults.format,
    whiteBg: profile.background === 'white',
    physWidth: profile.physicalSizeMm ? String(profile.physicalSizeMm.width) : '',
    physHeight: profile.physicalSizeMm ? String(profile.physicalSizeMm.height) : '',
    unit: 'mm',
    dpi: profile.dpi !== undefined ? String(profile.dpi) : BASE.dpi,
  }
}

/** Canvas limits differ per browser; past this, exports start failing. */
export const MAX_SIDE_PX = 10000

/** Plain-language problems that would make the settings silently ineffective. */
export function settingsIssues(settings: RequirementSettings): string[] {
  const issues: string[] = []
  const invalid = (value: string) => value.trim() !== '' && toPositiveInt(value) === undefined
  if (invalid(settings.width) || invalid(settings.height)) {
    issues.push('Width and height must be whole numbers above 0.')
  } else if ((settings.width.trim() === '') !== (settings.height.trim() === '')) {
    issues.push('Enter both width and height, or leave both empty to keep the original size.')
  } else if (Math.max(Number(settings.width), Number(settings.height)) > MAX_SIDE_PX) {
    issues.push(`Width and height can be at most ${MAX_SIDE_PX} px.`)
  }

  const badKb = (value: string) => value.trim() !== '' && !/^\d+$/.test(value.trim())
  if (badKb(settings.minKb) || badKb(settings.maxKb)) {
    issues.push('File sizes must be whole numbers of KB.')
  }
  const min = toPositiveInt(settings.minKb)
  const max = toPositiveInt(settings.maxKb)
  if (min !== undefined && max !== undefined && min > max) {
    issues.push('The minimum file size is larger than the maximum.')
  }
  return issues
}

/**
 * Aspect ratio to crop to. Exact pixels win over a nominal ratio: "3:4" and
 * 200 × 260 px disagree slightly, and cropping to 3:4 would stretch faces.
 */
export function cropAspectRatio(profile: ImageRequirements): number | undefined {
  return profile.dimensions
    ? profile.dimensions.width / profile.dimensions.height
    : profile.aspectRatio
}
