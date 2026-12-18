import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { levelFor, shownValue } from './services/sliderValue'
import { FakeRecognizer } from './test/fakeSpeech'

describe('App (simple mode)', () => {
  beforeEach(() => localStorage.clear())

  it('shows only the simple-mode controls', () => {
    render(<App />)
    expect(screen.getByLabelText(/Titel/)).toBeInTheDocument()
    expect(screen.getByLabelText('Ord och meningar')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Skapa ordmoln' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Exportera PDF' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Exportera PNG' })).toBeDisabled()
  })

  it('shows the word slider at "all words" with the layout locked', () => {
    render(<App />)
    const slider = screen.getByRole('slider', { name: 'Visa ord' })
    expect(slider).toHaveValue('100')
    expect(screen.getByRole('spinbutton', { name: /Visa ord, värde/ })).toHaveValue(100)
    expect(screen.getByRole('checkbox', { name: /Lås placering/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Dela långa meningar på två rader' })).toBeChecked()
  })

  it('enables the create button once there is text, and counts unique and total lines', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Visa ett exempel' }))
    expect(screen.getByRole('button', { name: 'Skapa ordmoln' })).toBeEnabled()
    expect(screen.getByText(/8 unika rader av totalt 11 rader/)).toBeInTheDocument()
  })

  it('clears everything back to the defaults after asking once', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.type(screen.getByLabelText(/Titel/), 'Klass 3B')
    await user.click(screen.getByRole('button', { name: 'Visa ett exempel' }))
    await user.click(screen.getByRole('checkbox', { name: /Lås placering/ }))
    await user.click(screen.getByRole('checkbox', { name: 'Dela långa meningar på två rader' }))

    // A double click opens the question and then lands on Avbryt, which takes Rensa allt's place.
    await user.dblClick(screen.getByRole('button', { name: 'Rensa allt' }))
    expect(screen.getByLabelText(/Titel/)).toHaveValue('Klass 3B')
    expect(screen.getByRole('button', { name: 'Rensa allt' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Rensa allt' }))
    expect(screen.getByRole('button', { name: 'Avbryt' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Avbryt' }))
    expect(screen.getByLabelText(/Titel/)).toHaveValue('Klass 3B')

    await user.click(screen.getByRole('button', { name: 'Rensa allt' }))
    await user.click(screen.getByRole('button', { name: 'Ja, rensa' }))
    expect(screen.getByLabelText(/Titel/)).toHaveValue('')
    expect(screen.getByLabelText('Ord och meningar')).toHaveValue('')
    expect(screen.getByRole('checkbox', { name: /Lås placering/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Dela långa meningar på två rader' })).toBeChecked()
    expect(screen.getByRole('slider', { name: 'Visa ord' })).toHaveValue('100')
    expect(screen.getByRole('slider', { name: 'Storlek i PDF' })).toHaveValue('100')
    expect(screen.getByRole('button', { name: 'Skapa ordmoln' })).toBeDisabled()
  })

  it('restores the last project from autosave', () => {
    localStorage.setItem(
      'wordcloud-last-project',
      JSON.stringify({ version: 1, mode: 'simple', title: 'Sparad', text: 'Glad', updatedAt: '2026-12-10T00:00:00Z' }),
    )
    render(<App />)
    expect(screen.getByLabelText(/Titel/)).toHaveValue('Sparad')
    expect(screen.getByLabelText('Ord och meningar')).toHaveValue('Glad')
  })

  it('shows the slider value and lets you type one', async () => {
    const user = userEvent.setup()
    render(<App />)
    const box = screen.getByRole('spinbutton', { name: /Visa ord, värde/ })
    await user.clear(box)
    await user.type(box, '45')
    expect(screen.getByRole('slider', { name: 'Visa ord' })).toHaveValue('45')
    await user.clear(box)
    await user.type(box, '300')
    await user.tab()
    // 300 is out of range, so the last valid value (30) stays.
    expect(box).toHaveValue(30)
    expect(screen.getByRole('slider', { name: 'Visa ord' })).toHaveValue('30')
    // The saved value is the one shown.
    await waitFor(() => expect(JSON.parse(localStorage.getItem('wordcloud-last-project') ?? '{}').showWords).toBe(30))
  })

  it('restores the saved "Visa ord" value as it was shown', () => {
    localStorage.setItem(
      'wordcloud-last-project',
      JSON.stringify({
        version: 1,
        mode: 'simple',
        title: '',
        text: 'Glad',
        showWords: 60,
        updatedAt: '2026-12-10T00:00:00Z',
      }),
    )
    render(<App />)
    expect(screen.getByRole('slider', { name: 'Visa ord' })).toHaveValue('60')
    expect(screen.getByRole('spinbutton', { name: /Visa ord, värde/ })).toHaveValue(60)
  })

  it('maps the shown value to the stored level and back', () => {
    expect(shownValue(0)).toBe(100)
    expect(shownValue(1)).toBe(0)
    expect(levelFor(100)).toBe(0)
    expect(levelFor(25)).toBe(0.75)
    expect(shownValue(levelFor(37))).toBe(37)
  })

  it('has no example text in the title field', () => {
    render(<App />)
    expect(screen.getByLabelText(/Titel/)).not.toHaveAttribute('placeholder')
  })

  it('opens a saved file and restores its text and settings', async () => {
    const user = userEvent.setup()
    render(<App />)
    const project = {
      version: 1,
      mode: 'simple',
      title: 'Från fil',
      text: 'Glad\nSnäll',
      showWords: 50,
      lockLayout: false,
      updatedAt: '2026-12-11T00:00:00Z',
    }
    const file = new File([JSON.stringify(project)], 'moln.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('Välj en sparad ordmolnsfil'), file)
    expect(await screen.findByDisplayValue('Från fil')).toBeInTheDocument()
    expect(screen.getByLabelText('Ord och meningar')).toHaveValue('Glad\nSnäll')
    expect(screen.getByRole('checkbox', { name: /Lås placering/ })).not.toBeChecked()
  })

  it('says so when a file cannot be opened', async () => {
    const user = userEvent.setup()
    render(<App />)
    const file = new File(['inte ett ordmoln'], 'fel.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText('Välj en sparad ordmolnsfil'), file)
    expect(await screen.findByRole('alert')).toHaveTextContent('Filen kunde inte öppnas')
  })
})

describe('App voice input', () => {
  beforeEach(() => {
    localStorage.clear()
    FakeRecognizer.instances = []
  })
  afterEach(() => {
    delete (window as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
  })

  it('explains where voice input works when the browser has none', () => {
    render(<App />)
    expect(screen.queryByRole('button', { name: /Tala in/ })).not.toBeInTheDocument()
    expect(screen.getByText('Tal-inmatning fungerar i Chrome, Edge och Safari.')).toBeInTheDocument()
  })

  it('adds each spoken sentence as a new line, and can undo the latest', async () => {
    ;(window as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = FakeRecognizer
    const user = userEvent.setup()
    render(<App />)
    const words = screen.getByLabelText('Ord och meningar')
    await user.type(words, 'Hjälpsam')

    await user.click(screen.getByRole('button', { name: 'Tala in' }))
    expect(screen.getByRole('status')).toHaveTextContent('Lyssnar på svenska')
    expect(screen.getByText(/kan skicka ljudet till Google eller Apple/)).toBeInTheDocument()

    const rec = FakeRecognizer.instances[0]
    act(() => rec.say(['rolig att leka med', true]))
    act(() => rec.say(['du är glad.', true]))
    expect(words).toHaveValue('Hjälpsam\nRolig att leka med\nDu är glad')

    await user.click(screen.getByRole('button', { name: 'Ångra senaste' }))
    expect(words).toHaveValue('Hjälpsam\nRolig att leka med')

    await user.click(screen.getByRole('button', { name: 'Sluta lyssna' }))
    expect(screen.getByRole('button', { name: 'Tala in' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'OK' }))
    expect(localStorage.getItem('wordcloud-speech-info-seen')).toBe('1')
  })
})

describe('App removing a line', () => {
  beforeEach(() => localStorage.clear())

  it('removes just the clicked line, and Ångra puts it back in place', async () => {
    const user = userEvent.setup()
    render(<App />)
    const words = screen.getByLabelText('Ord och meningar')
    await user.type(words, 'Glad{Enter}Rolig att vara med{Enter}Glad')

    await user.click(screen.getByRole('button', { name: 'Ta bort raden ”Rolig att vara med”' }))
    expect(words).toHaveValue('Glad\nGlad')
    expect(screen.getByText('Raden ”Rolig att vara med” togs bort.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ångra' }))
    expect(words).toHaveValue('Glad\nRolig att vara med\nGlad')
    expect(screen.queryByRole('button', { name: 'Ångra' })).not.toBeInTheDocument()
  })

  it('removes one copy of a repeated line', async () => {
    const user = userEvent.setup()
    render(<App />)
    const words = screen.getByLabelText('Ord och meningar')
    await user.type(words, 'Glad{Enter}Snäll{Enter}Glad')

    const crosses = screen.getAllByRole('button', { name: 'Ta bort raden ”Glad”' })
    expect(crosses).toHaveLength(2)
    await user.click(crosses[1])
    expect(words).toHaveValue('Glad\nSnäll')
  })

  it('shows no cross for empty lines', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.type(screen.getByLabelText('Ord och meningar'), 'Glad{Enter}{Enter}')
    expect(screen.getAllByRole('button', { name: /^Ta bort raden/ })).toHaveLength(1)
  })
})
