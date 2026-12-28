import type { FormPreset } from '../domain/presets/schema'
import { presetFreshness } from '../domain/presets/registry'

/** Trust badge: illustrative presets must never look verified (D058). */
export function PresetBadge({ preset }: { preset: FormPreset }) {
  if (preset.illustrative) return <span className="badge badge-neutral">Example only</span>
  return presetFreshness(preset) === 'verified' ? (
    <span className="badge badge-verified">Verified</span>
  ) : (
    <span className="badge badge-stale">Needs re-verification</span>
  )
}

/** Where a preset's numbers come from, and how much to trust them. */
export function PresetProvenance({ preset }: { preset: FormPreset }) {
  if (preset.illustrative) {
    return <>Made-up example values, not a real form. Check your form’s own instructions.</>
  }
  return (
    <>
      Last verified {preset.lastVerified}
      {preset.sourceUrl && (
        <>
          {' · '}
          <a href={preset.sourceUrl} target="_blank" rel="noreferrer">
            Official source
          </a>
        </>
      )}{' '}
      — always confirm against the official source.
    </>
  )
}

interface PresetContextProps {
  preset: FormPreset
  intro?: string
  onClear?: () => void
}

export function PresetContext({ preset, intro = 'Form preset:', onClear }: PresetContextProps) {
  return (
    <div className="preset-context">
      <p>
        {intro} <strong>{preset.name}</strong> · {preset.authority}
      </p>
      <p className="profile-note">
        <PresetProvenance preset={preset} />
      </p>
      {onClear && (
        <button type="button" className="button button-ghost button-small" onClick={onClear}>
          Use generic settings instead
        </button>
      )}
    </div>
  )
}
