import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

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
    expect(slider).toHaveValue('0')
    expect(slider).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: /Lås placering/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Dela långa meningar på två rader' })).toBeChecked()
  })

  it('enables the create button once there is text, and counts distinct lines', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Visa ett exempel' }))
    expect(screen.getByRole('button', { name: 'Skapa ordmoln' })).toBeEnabled()
    expect(screen.getByText(/8 olika rader/)).toBeInTheDocument()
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
})
