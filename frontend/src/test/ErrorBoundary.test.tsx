import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ErrorBoundary from '../components/ErrorBoundary'

function Boom(): never {
  throw new Error('boom')
}

describe('ErrorBoundary', () => {
  it('shows fallback with Reload button when a child throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    // jsdom reports the rethrown error on window; swallow it to keep output clean
    window.addEventListener('error', (e) => e.preventDefault())
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
  })
})
