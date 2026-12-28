import { useMemo, useState } from 'react'
import { useHashRoute } from '../../hooks/useHashRoute'
import {
  FORM_PRESETS,
  requirementsFromPreset,
} from '../../domain/presets/registry'
import { describeRequirements } from '../../domain/requirements/profiles'
import { assetLabel, requiredAssetKinds } from '../../domain/presets/helpers'
import type { PresetAssetKind } from '../../domain/presets/schema'
import type { Route } from '../../app/routes'
import { PresetBadge, PresetProvenance } from '../../components/PresetContext'

const PREPARE: Record<PresetAssetKind, { route: Route; label: string }> = {
  photo: { route: 'photo', label: 'Prepare photo' },
  signature: { route: 'signature', label: 'Prepare signature' },
  thumbImpression: { route: 'thumb', label: 'Prepare thumb' },
}

export function FormsView() {
  const { navigate } = useHashRoute()
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return FORM_PRESETS
    return FORM_PRESETS.filter((preset) =>
      [preset.name, preset.authority, preset.description ?? '']
        .join(' ')
        .toLowerCase()
        .includes(needle),
    )
  }, [query])

  return (
    <section className="view" aria-labelledby="forms-title">
      <h1 id="forms-title">Form requirements</h1>
      <p className="lede">
        Pick a form to fill in its photo, signature and thumb-impression limits.
        The entries below are examples until real forms are verified.
      </p>
      <label className="field search-field">
        <span>Search forms</span>
        <input
          type="search"
          className="search-input"
          value={query}
          placeholder="Search by name or authority"
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <ul className="preset-list">
        {filtered.map((preset) => {
          const kinds = requiredAssetKinds(preset)
          return (
            <li key={preset.id} className="card preset-card">
              <div className="preset-head">
                <h2 className="preset-name">{preset.name}</h2>
                <PresetBadge preset={preset} />
              </div>
              <span className="action-hint">{preset.authority}</span>
              {kinds.map((kind) => {
                const requirements = requirementsFromPreset(preset, kind)
                return (
                  requirements && (
                    <span key={kind} className="preset-line">
                      {assetLabel(kind)}: {describeRequirements(requirements)}
                    </span>
                  )
                )
              })}
              <span className="preset-meta">
                <PresetProvenance preset={preset} />
              </span>
              <div className="preset-actions">
                {kinds.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() => navigate(PREPARE[kind].route, { presetId: preset.id })}
                  >
                    {PREPARE[kind].label}
                  </button>
                ))}
                <button
                  type="button"
                  className="button button-ghost button-small"
                  onClick={() => navigate('kit', { presetId: preset.id })}
                >
                  View kit
                </button>
                {preset.photo && (
                  <button
                    type="button"
                    className="button button-ghost button-small"
                    onClick={() => navigate('batch', { presetId: preset.id })}
                  >
                    Batch photos
                  </button>
                )}
              </div>
            </li>
          )
        })}
        {filtered.length === 0 && (
          <li className="placeholder-card card">No forms match your search.</li>
        )}
      </ul>
      <p className="privacy-note">
        Presets are technical references only — they do not guarantee that an
        authority will accept your file.
      </p>
    </section>
  )
}
