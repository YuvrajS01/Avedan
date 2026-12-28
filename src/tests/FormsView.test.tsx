import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FormsView } from '../features/forms/FormsView'
import { FORM_PRESETS } from '../domain/presets/registry'

describe('FormsView', () => {
  it('lists presets with authority, summaries and verification badges', () => {
    render(<FormsView />)
    expect(screen.getByText(FORM_PRESETS[0].name)).toBeInTheDocument()
    expect(screen.getAllByText(/Example Authority|Example University|Example Recruitment Board/i).length).toBeGreaterThan(0)
  })

  it('never presents illustrative presets as verified (D058)', () => {
    render(<FormsView />)
    const examples = FORM_PRESETS.filter((preset) => preset.illustrative)
    expect(screen.getAllByText('Example only')).toHaveLength(examples.length)
    expect(screen.queryByText(/^Verified$/i)).toBeNull()
    expect(screen.queryByRole('link', { name: /official source/i })).toBeNull()
  })

  it('never claims official acceptance', () => {
    render(<FormsView />)
    expect(screen.getByText(/do not guarantee/i)).toBeInTheDocument()
    const text = document.body.textContent?.toLowerCase() ?? ''
    expect(text).not.toContain('guaranteed to be accepted')
    expect(text).not.toContain('officially approved')
  })

  it('filters presets by search query', async () => {
    const user = userEvent.setup()
    render(<FormsView />)
    await user.type(screen.getByLabelText(/search forms/i), 'university')
    expect(screen.getByText(FORM_PRESETS[1].name)).toBeInTheDocument()
    expect(screen.queryByText(FORM_PRESETS[0].name)).not.toBeInTheDocument()
  })

  it('navigates to the photo flow with the selected preset', async () => {
    const user = userEvent.setup()
    render(<FormsView />)
    await user.click(screen.getAllByRole('button', { name: /prepare photo/i })[0])
    expect(window.location.hash).toBe(`#/photo?preset=${FORM_PRESETS[0].id}`)
  })
})

describe('FormsView signature wiring', () => {
  it('navigates to the signature flow with the selected preset', async () => {
    const user = userEvent.setup()
    render(<FormsView />)
    // One action per preset card; the first belongs to FORM_PRESETS[0].
    const first = screen.getAllByRole('button', { name: /prepare signature/i })[0]
    await user.click(first)
    expect(window.location.hash).toBe(`#/signature?preset=${FORM_PRESETS[0].id}`)
  })

  it('only offers signature wiring for presets that define a signature', async () => {
    render(<FormsView />)
    const cards = screen.getAllByRole('button', { name: /prepare signature/i })
    // One action per preset that defines signature requirements; photo-only
    // presets (e.g. the white-background template) have none.
    const withSignature = FORM_PRESETS.filter((preset) => preset.signature)
    expect(cards).toHaveLength(withSignature.length)
  })
})

describe('FormsView thumb impression (T021)', () => {
  it('renders thumb impression summaries for presets that define them', () => {
    render(<FormsView />)
    const thumbPreset = FORM_PRESETS.find((preset) => preset.thumbImpression)
    expect(thumbPreset).toBeDefined()
    expect(screen.getByText(thumbPreset!.name)).toBeInTheDocument()
    // Data-driven line: "Thumb impression: ..."
    expect(screen.getAllByText(/Thumb impression:/i).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: /prepare thumb/i }).length).toBeGreaterThan(0)
  })

  it('search finds the thumb kit preset by description', async () => {
    const user = userEvent.setup()
    render(<FormsView />)
    await user.type(screen.getByLabelText(/search forms/i), 'thumb')
    const thumbPreset = FORM_PRESETS.find((preset) => preset.thumbImpression)
    expect(screen.getByText(thumbPreset!.name)).toBeInTheDocument()
  })

  it('navigates to the thumb flow with the selected preset', async () => {
    const user = userEvent.setup()
    render(<FormsView />)
    const thumbButton = screen.getAllByRole('button', { name: /prepare thumb/i })[0]
    await user.click(thumbButton)
    const thumbPreset = FORM_PRESETS.find((preset) => preset.thumbImpression)
    expect(window.location.hash).toBe(`#/thumb?preset=${thumbPreset!.id}`)
  })

  it('navigates to the batch flow with the selected preset', async () => {
    const user = userEvent.setup()
    render(<FormsView />)
    const batchButton = screen.getAllByRole('button', { name: /batch photos/i })[0]
    await user.click(batchButton)
    expect(window.location.hash).toMatch(/^#\/batch\?preset=/)
  })
})
