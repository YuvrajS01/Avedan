import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  cropAspectRatio,
  KIND_CONFIG,
  profileFromSettings,
  settingsFromProfile,
  settingsIssues,
} from '../domain/requirements/settings'
import { useRequirements } from '../hooks/useRequirements'

const photo = KIND_CONFIG.photo.defaults

describe('requirement settings', () => {
  it('round-trips every template through the panel', () => {
    for (const kind of ['photo', 'signature', 'thumb', 'document'] as const) {
      for (const template of KIND_CONFIG[kind].profiles) {
        const profile = profileFromSettings(settingsFromProfile(template, kind))
        expect(profile).toMatchObject({
          dimensions: template.dimensions,
          format: template.format,
          ...(template.fileSize ? { fileSize: template.fileSize } : {}),
          ...(template.dpi ? { dpi: template.dpi } : {}),
        })
      }
    }
  })

  it('records DPI only alongside a physical size', () => {
    expect(profileFromSettings(photo).dpi).toBeUndefined()
    const cm = { ...photo, unit: 'cm' as const, physWidth: '3.5', physHeight: '4.5' }
    expect(profileFromSettings(cm)).toMatchObject({
      dpi: 300,
      physicalSizeMm: { width: 35, height: 45 },
    })
  })

  it('explains input that would otherwise be ignored', () => {
    expect(settingsIssues(photo)).toEqual([])
    expect(settingsIssues({ ...photo, width: '', height: '' })).toEqual([])
    expect(settingsIssues({ ...photo, width: '' })[0]).toMatch(/both width and height/i)
    expect(settingsIssues({ ...photo, width: '-3' })[0]).toMatch(/whole numbers/i)
    expect(settingsIssues({ ...photo, width: '50000' })[0]).toMatch(/at most/i)
    expect(settingsIssues({ ...photo, minKb: '60', maxKb: '50' })[0]).toMatch(/larger than/i)
  })

  it('crops to exact pixels rather than a nominal ratio', () => {
    const base = { id: 'x', label: 'X', aspectRatio: 3 / 4 }
    expect(cropAspectRatio(base)).toBe(3 / 4)
    expect(cropAspectRatio({ ...base, dimensions: { width: 200, height: 260 } })).toBe(200 / 260)
  })
})

describe('useRequirements', () => {
  it('applies a template even while a form preset is active', () => {
    const { result } = renderHook(() => useRequirements('photo', 'example-exam-413x531'))
    expect(result.current.profile.dimensions).toEqual({ width: 413, height: 531 })
    act(() => result.current.loadTemplate('square-1x1'))
    expect(result.current.profile.dimensions).toEqual({ width: 600, height: 600 })
  })

  it('starts fresh when the asset kind changes', () => {
    const { result, rerender } = renderHook(
      ({ kind }: { kind: 'photo' | 'signature' }) => useRequirements(kind, undefined),
      { initialProps: { kind: 'photo' } as { kind: 'photo' | 'signature' } },
    )
    act(() => result.current.update({ width: '999' }))
    rerender({ kind: 'signature' })
    expect(result.current.profile.dimensions).toEqual({ width: 300, height: 100 })
  })

  it('does not treat paper cleanup as an edit of the form requirements', () => {
    const { result } = renderHook(() => useRequirements('signature', 'example-exam-413x531'))
    act(() => result.current.update({ cleanPaper: false }))
    expect(result.current.profile.id).toBe('example-exam-413x531:signature')
    expect(result.current.profile.cleanPaper).toBe(false)
  })
})
