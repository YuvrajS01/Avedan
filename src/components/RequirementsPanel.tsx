import type { ReactNode } from 'react'
import { PROFILE_NOTE } from '../domain/requirements/profiles'
import {
  KIND_CONFIG,
  physicalPixels,
  type RequirementSettings,
} from '../domain/requirements/settings'
import type { RequirementsState } from '../hooks/useRequirements'
import { PresetContext } from './PresetContext'

interface RequirementsPanelProps {
  requirements: RequirementsState
  onClearPreset: () => void
  /** Extra controls shown above the template picker. */
  children?: ReactNode
  /** Offer paper cleanup here (batch); single flows offer it on the preview. */
  showCleanPaper?: boolean
}

/** Requirement inputs shared by every flow. */
export function RequirementsPanel({
  requirements,
  onClearPreset,
  children,
  showCleanPaper = false,
}: RequirementsPanelProps) {
  const { kind, settings, update, preset, issues } = requirements
  const pixels = physicalPixels(settings)

  const numberField = (
    label: string,
    key: keyof RequirementSettings,
    extra: { min?: number; step?: string; placeholder?: string } = {},
  ) => (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        inputMode={extra.step ? 'decimal' : 'numeric'}
        min={1}
        {...extra}
        value={settings[key] as string}
        onChange={(event) => update({ [key]: event.target.value })}
      />
    </label>
  )

  return (
    <div className="requirements-panel panel">
      <div className="panel-body">
        {preset && <PresetContext preset={preset} onClear={onClearPreset} />}
        {children}
        <label className="field">
          <span>Load preset</span>
          <select
            aria-label="Load preset"
            value={requirements.templateId}
            onChange={(event) => requirements.loadTemplate(event.target.value)}
          >
            <option value="">— Choose a preset to autofill —</option>
            {KIND_CONFIG[kind].profiles.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <div className="custom-fields">
          {numberField('Width (px)', 'width')}
          {numberField('Height (px)', 'height')}
          {numberField('Min size (KB)', 'minKb', { min: 0, placeholder: 'none' })}
          {numberField('Max size (KB)', 'maxKb', { min: 0, placeholder: 'none' })}
          <label className="field">
            <span>Format</span>
            <select
              value={settings.format}
              onChange={(event) =>
                update({ format: event.target.value as RequirementSettings['format'] })
              }
            >
              <option value="jpeg">JPG</option>
              <option value="png">PNG</option>
              <option value="webp">WebP</option>
            </select>
          </label>
        </div>
        <details className="advanced-fields">
          <summary>Physical size (advanced)</summary>
          <div className="custom-fields">
            <label className="field">
              <span>Unit</span>
              <select
                value={settings.unit}
                onChange={(event) =>
                  update({ unit: event.target.value as RequirementSettings['unit'] })
                }
              >
                <option value="mm">mm</option>
                <option value="cm">cm</option>
              </select>
            </label>
            {numberField('DPI', 'dpi')}
            {numberField('Physical width', 'physWidth', { min: 0, step: '0.1', placeholder: '—' })}
            {numberField('Physical height', 'physHeight', { min: 0, step: '0.1', placeholder: '—' })}
          </div>
          {pixels && (
            <p className="profile-note">
              Derived {pixels.width} × {pixels.height} px from {settings.physWidth} ×{' '}
              {settings.physHeight} {settings.unit} at {settings.dpi} DPI. Pixels are editable
              afterwards. JPG and PNG files also record this DPI for printing.
            </p>
          )}
        </details>
        {kind === 'photo' && (
          <label className="check-field">
            <input
              type="checkbox"
              checked={settings.whiteBg}
              onChange={(event) => update({ whiteBg: event.target.checked })}
            />
            <span>Lighten a plain background to white (best effort)</span>
          </label>
        )}
        {showCleanPaper && (kind === 'signature' || kind === 'thumb') && (
          <CleanPaperField requirements={requirements} />
        )}
        <p className="target-summary">
          Target: <strong>{requirements.summary}</strong>
        </p>
        {issues.length > 0 && (
          <ul className="issue-list" role="alert">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        )}
        <p className="profile-note">{PROFILE_NOTE}</p>
      </div>
    </div>
  )
}

export function CleanPaperField({
  requirements,
  disabled,
}: {
  requirements: RequirementsState
  disabled?: boolean
}) {
  return (
    <label className="check-field">
      <input
        type="checkbox"
        checked={requirements.settings.cleanPaper}
        disabled={disabled}
        onChange={(event) => requirements.update({ cleanPaper: event.target.checked })}
      />
      <span>Clean up the paper (removes shadows and grey background)</span>
    </label>
  )
}
