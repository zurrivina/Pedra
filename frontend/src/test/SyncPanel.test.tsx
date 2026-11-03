import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import SyncPanel from '../components/SyncPanel'
import { importFromFilesystem, type SyncResult } from '../services/api'

vi.mock('../services/api', () => ({
  importFromFilesystem: vi.fn(),
}))

const mockedImportFromFilesystem = vi.mocked(importFromFilesystem)

describe('SyncPanel Component', () => {
  const mockOnClose = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should render sync panel with Run Import button and initial status', () => {
    render(<SyncPanel onClose={mockOnClose} />)

    expect(screen.getByRole('button', { name: /run import/i })).toBeInTheDocument()
    expect(screen.getByText(/no sync performed yet/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /close/i })).toBeInTheDocument()
  })

  it('should show imported counts on successful sync', async () => {
    mockedImportFromFilesystem.mockResolvedValueOnce({ imported: { schools: 1, sectors: 2, blocks: 3 }, deleted: { blocks: 4 } })

    render(<SyncPanel onClose={mockOnClose} />)

    fireEvent.click(screen.getByRole('button', { name: /run import/i }))

    await waitFor(() => {
      expect(screen.getByText((content) => content.includes('Imported:') && content.includes('schools') && content.includes('1') && content.includes('sectors') && content.includes('2') && content.includes('blocks') && content.includes('3') && content.includes('Deleted:') && content.includes('4'))).toBeInTheDocument()
    })
  })

  it('should disable Run Import button while syncing', async () => {
    let resolveFn: (value: SyncResult) => void
    mockedImportFromFilesystem.mockImplementationOnce(() => new Promise((resolve) => { resolveFn = resolve }))

    render(<SyncPanel onClose={mockOnClose} />)

    const runImportButton = screen.getByRole('button', { name: /run import/i })
    fireEvent.click(runImportButton)

    expect(runImportButton).toBeDisabled()
    expect(screen.getByText(/sync in progress/i)).toBeInTheDocument()

    resolveFn!({ imported: { schools: 1 }, deleted: {} })

    await waitFor(() => {
      expect(runImportButton).not.toBeDisabled()
    })
  })

  it('should show error inline on sync failure', async () => {
    mockedImportFromFilesystem.mockRejectedValueOnce(new Error('Sync failed: permission denied'))

    render(<SyncPanel onClose={mockOnClose} />)

    fireEvent.click(screen.getByRole('button', { name: /run import/i }))

    await waitFor(() => {
      expect(screen.getByText(/sync failed: permission denied/i)).toBeInTheDocument()
    })
  })

  it('should call onClose when close button is clicked', async () => {
    mockedImportFromFilesystem.mockResolvedValue({ imported: {}, deleted: {} })

    render(<SyncPanel onClose={mockOnClose} />)

    const closeButton = screen.getByRole('button', { name: /close/i })
    fireEvent.click(closeButton)

    expect(mockOnClose).toHaveBeenCalled()
  })
})
