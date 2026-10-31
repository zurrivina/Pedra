import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import BlockPanel from '../components/BlockPanel'
import { fetchBlockRoutes, type Block } from '../services/api'

vi.mock('../services/api', () => ({
  fetchBlockRoutes: vi.fn(),
}))

const mockedFetchBlockRoutes = vi.mocked(fetchBlockRoutes)

describe('BlockPanel Component', () => {
  const mockBlock: Block = {
    id: 'block-1',
    name: 'Test Block',
    sector_id: 'sector-1',
    school_id: 'school-1',
    sector_name: 'Test Sector',
    school_name: 'Test School',
    model_path: '/path/to/model.glb',
    centroid_lat: 40.4,
    centroid_lng: -3.7,
  }

  const mockRoutes = [
    { id: 'route-1', name: 'Route 1', grade: '6a', grade_ss: null, length: null, height: null, block_id: 'block-1', geometry: null },
    { id: 'route-2', name: 'Route 2', grade: '6b+', grade_ss: null, length: null, height: null, block_id: 'block-1', geometry: null },
    { id: 'route-3', name: 'Route 3', grade: null, grade_ss: null, length: null, height: null, block_id: 'block-1', geometry: null },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    mockedFetchBlockRoutes.mockResolvedValue(mockRoutes)
  })

  const renderPanel = (block: Block = mockBlock) => {
    return render(<BlockPanel block={block} />)
  }

  it('should render routes list with name and grade', async () => {
    renderPanel()

    await waitFor(() => {
      expect(screen.getByText('Route 1')).toBeInTheDocument()
      expect(screen.getByText('6a')).toBeInTheDocument()
      expect(screen.getByText('Route 2')).toBeInTheDocument()
      expect(screen.getByText('6b+')).toBeInTheDocument()
      expect(screen.getByText('Route 3')).toBeInTheDocument()
    })
  })

  it('should show inline error when fetchBlockRoutes rejects', async () => {
    mockedFetchBlockRoutes.mockRejectedValueOnce(new Error('Failed to fetch routes'))
    renderPanel()

    await waitFor(() => {
      expect(screen.getByText(/failed to fetch routes/i)).toBeInTheDocument()
    })
  })

})
