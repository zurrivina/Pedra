import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import BrowsePanel from '../components/BrowsePanel'
import { browseLevel, type Selected } from '../map/browse'
import type { School, Sector, Block } from '../services/api'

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
    <BrowsePanel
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

describe('BrowsePanel', () => {
  beforeEach(() => localStorage.clear())

  it('navigates school -> sector -> block and back up', () => {
    const onBlock = vi.fn()
    render(<Harness onBlock={onBlock} />)

    expect(screen.queryByText('Faro')).toBeNull()
    fireEvent.click(screen.getByText('Mens'))
    expect(screen.getByText('Faro')).toBeTruthy()
    expect(screen.queryByText('Elsewhere')).toBeNull()

    fireEvent.click(screen.getByText('Faro'))
    fireEvent.click(screen.getByText('Elefante'))
    expect(onBlock).toHaveBeenCalledWith(blocks[0])
    expect(screen.queryByText('Far Block')).toBeNull()

    fireEvent.click(screen.getByLabelText('Back'))
    expect(screen.getByText('Faro')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Back'))
    expect(screen.getByText('Other')).toBeTruthy()
  })

  it('derives level from a selection made on the map', () => {
    expect(browseLevel({ kind: 'block', block: blocks[0] }, schools, sectors)).toEqual({ school: schools[0], sector: sectors[0] })
    expect(browseLevel(null, schools, sectors)).toEqual({ school: null, sector: null })
  })

  it('remembers the collapsed state in localStorage', () => {
    const { unmount } = render(<Harness />)
    const toggle = screen.getByRole('button', { name: /Browse/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('Mens')).toBeNull()
    unmount()

    render(<Harness />)
    expect(screen.getByRole('button', { name: /Browse/ }).getAttribute('aria-expanded')).toBe('false')
  })
})
