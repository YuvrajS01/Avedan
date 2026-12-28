import { useCallback, useMemo, useState } from 'react'
import { findFormPreset, requirementsFromPreset } from '../domain/presets/registry'
import type { FormPreset } from '../domain/presets/schema'
import { describeRequirements } from '../domain/requirements/profiles'
import {
  KIND_CONFIG,
  physicalPixels,
  profileFromSettings,
  settingsFromProfile,
  settingsIssues,
  type RequirementKind,
  type RequirementSettings,
} from '../domain/requirements/settings'
import type { ImageRequirements } from '../domain/requirements/types'

const PHYSICAL_FIELDS = ['physWidth', 'physHeight', 'unit', 'dpi'] as const

export interface RequirementsState {
  kind: RequirementKind
  settings: RequirementSettings
  /** Resolved constraints handed to the engine. */
  profile: ImageRequirements
  summary: string
  /** Problems that must be fixed before processing. */
  issues: string[]
  preset: FormPreset | undefined
  templateId: string
  update: (patch: Partial<RequirementSettings>) => void
  loadTemplate: (id: string) => void
}

interface Draft {
  /** Identifies what the draft was initialised from. */
  source: string
  settings: RequirementSettings
  /** Manual edits take precedence over the form preset (D035). */
  edited: boolean
  templateId: string
}

/**
 * Requirement settings for one asset kind: form preset → template → manual
 * edits, resolved into engine requirements. Switching the preset or the kind
 * starts from a fresh draft.
 */
export function useRequirements(
  kind: RequirementKind,
  presetId: string | undefined,
): RequirementsState {
  const preset = useMemo(() => findFormPreset(presetId), [presetId])
  const presetProfile = useMemo(
    () => (preset ? requirementsFromPreset(preset, KIND_CONFIG[kind].presetKind) : undefined),
    [preset, kind],
  )

  const source = `${kind}:${presetProfile ? presetProfile.id : ''}`
  const fresh = (): Draft => ({
    source,
    settings: presetProfile
      ? settingsFromProfile(presetProfile, kind)
      : KIND_CONFIG[kind].defaults,
    edited: false,
    templateId: '',
  })
  const [stored, setDraft] = useState<Draft>(fresh)
  let draft = stored
  if (stored.source !== source) {
    // Adjust state during render so no frame shows the previous settings.
    // Leaving a preset keeps its numbers as an editable starting point.
    const leftPreset = !presetProfile && stored.source.startsWith(`${kind}:`)
    draft = leftPreset ? { ...stored, source, edited: true } : fresh()
    setDraft(draft)
  }
  const { settings, edited, templateId } = draft

  const update = useCallback((patch: Partial<RequirementSettings>) => {
    setDraft((current) => {
      const settings = { ...current.settings, ...patch }
      // Physical size fills the pixel fields, which stay editable (T017).
      if (PHYSICAL_FIELDS.some((field) => field in patch)) {
        const pixels = physicalPixels(settings)
        if (pixels) {
          settings.width = String(pixels.width)
          settings.height = String(pixels.height)
        }
      }
      // Paper cleanup is a processing choice, not a requirement of the form.
      const edited = current.edited || Object.keys(patch).some((key) => key !== 'cleanPaper')
      return { ...current, settings, edited }
    })
  }, [])

  const loadTemplate = useCallback(
    (id: string) => {
      const template = KIND_CONFIG[kind].profiles.find((profile) => profile.id === id)
      setDraft((current) =>
        template
          ? {
              ...current,
              templateId: id,
              edited: true,
              settings: {
                ...settingsFromProfile(template, kind),
                cleanPaper: current.settings.cleanPaper,
              },
            }
          : { ...current, templateId: '' },
      )
    },
    [kind],
  )

  const profile = useMemo<ImageRequirements>(() => {
    const base = presetProfile && !edited ? presetProfile : profileFromSettings(settings)
    return kind === 'signature' || kind === 'thumb'
      ? { ...base, cleanPaper: settings.cleanPaper }
      : base
  }, [presetProfile, edited, settings, kind])

  return {
    kind,
    settings,
    profile,
    summary: describeRequirements(profile),
    issues: settingsIssues(settings),
    preset,
    templateId,
    update,
    loadTemplate,
  }
}
