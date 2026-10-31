import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import InfoPanel from '../components/InfoPanel'
import { browseLevel, type Selected } from '../map/browse'
import type { School, Sector, Block } from '../services/api'

vi.mock('../services/api', () => ({
  fetchBlockRoutes: vi.fn().mockResolvedValue([
    { id: 'r1', name: 'Route A', grade: '6a', grade_ss: null, length: null, height: null, block_id: 'b1', geometry: null },
  ]),
}))

const schools: School[] = [{ id: 'sc1', name: 'Mens' }, { id: 'sc2', name: 'Other' }]
const sectors: Sector[] = [
  { id: 'se1', school_id: 'sc1', name: 'Faro' },
  { id: 'se2', school_id: 'sc2', name: 'Elsewhere' },
]
const blocks: Block[] = [
  { id: 'b1', sector_id: 'se1', school_id: 'sc1', name: 'Elefante', centroid_lat: 1, centroid_lng: 2 },
  { id: 'b2', sector_id: 'se2', school_id: 'sc2', name: 'Far Block', centroid_lat: 1, centroid_lng: 2 },
]

// Mirrors MapShell: picks set `selected`, clear resets it.
function Harness({ onBlock }: { onBlock?: (b: Block) => void }) {
  const [selected, setSelected] = useState<Selected>(null)
  return (
    <InfoPanel
      schools={schools}
      sectors={sectors}
      blocks={blocks}
      selected={selected}
      onPickSchool={(school) => setSelected({ kind: 'school', school })}
      onPickSector={(sector) => setSelected({ kind: 'sector', sector })}
      onPickBlock={(block) => { onBlock?.(block); setSelected({ kind: 'block', block }) }}
      onClear={() => setSelected(null)}
    />
  )
}

describe('InfoPanel', () => {
  beforeEach(() => localStorage.clear())

  it('expands school -> sector -> block in place and collapses back up', async () => {
    const onBlock = vi.fn()
    render(<Harness onBlock={onBlock} />)

    expect(screen.queryByText('Faro')).toBeNull()
    fireEvent.click(screen.getByText('Mens'))
    expect(screen.getByText('Faro')).toBeTruthy()
    // the tree stays: other schools remain listed, their sectors stay closed
    expect(screen.getByText('Other')).toBeTruthy()
    expect(screen.queryByText('Elsewhere')).toBeNull()

    fireEvent.click(screen.getByText('Faro'))
    fireEvent.click(screen.getByText('Elefante'))
    expect(onBlock).toHaveBeenCalledWith(blocks[0])
    expect(screen.getByText('Elefante').getAttribute('aria-expanded')).toBe('true')
    expect(await screen.findByText('Route A')).toBeTruthy()

    fireEvent.click(screen.getByText('Elefante'))
    expect(screen.getByText('Elefante').getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(screen.getByText('Faro'))
    expect(screen.queryByText('Elefante')).toBeNull()
    fireEvent.click(screen.getByText('Mens'))
    expect(screen.queryByText('Faro')).toBeNull()
  })

  it('derives level from a selection made on the map', () => {
    expect(browseLevel({ kind: 'block', block: blocks[0] }, schools, sectors)).toEqual({ school: schools[0], sector: sectors[0] })
    expect(browseLevel(null, schools, sectors)).toEqual({ school: null, sector: null })
  })

  it('remembers the collapsed state in localStorage', () => {
    const { unmount } = render(<Harness />)
    const toggle = screen.getByRole('button', { name: /Info/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Mens')).toBeNull()
    unmount()

    render(<Harness />)
    expect(screen.getByRole('button', { name: /Info/ }).getAttribute('aria-expanded')).toBe('false')
  })
})
