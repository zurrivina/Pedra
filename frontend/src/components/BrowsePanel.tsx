import { useState } from 'react'
import type { School, Sector, Block } from '../services/api'
import { browseLevel, type Selected } from '../map/browse'

const STORAGE_KEY = 'pedra_browse_collapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

type Props = {
  schools: School[]
  sectors: Sector[]
  blocks: Block[]
  selected: Selected
  onPickSchool: (school: School) => void
  onPickSector: (sector: Sector) => void
  onPickBlock: (block: Block) => void
  onClear: () => void
}

export default function BrowsePanel({ schools, sectors, blocks, selected, onPickSchool, onPickSector, onPickBlock, onClear }: Props) {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const { school, sector } = browseLevel(selected, schools, sectors)

  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    try {
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
    } catch {
      // storage unavailable: collapse state just isn't remembered
    }
  }

  const back = sector && school ? () => onPickSchool(school) : onClear
  const selectedBlockId = selected?.kind === 'block' ? selected.block.id : null

  let title = 'Schools'
  let items: { id: string; name: string; active?: boolean; pick: () => void }[]
  if (sector) {
    title = sector.name
    items = blocks.filter((b) => b.sector_id === sector.id).map((b) => ({ id: b.id, name: b.name, active: b.id === selectedBlockId, pick: () => onPickBlock(b) }))
  } else if (school) {
    title = school.name
    items = sectors.filter((s) => s.school_id === school.id).map((s) => ({ id: s.id, name: s.name, pick: () => onPickSector(s) }))
  } else {
    items = schools.map((s) => ({ id: s.id, name: s.name, pick: () => onPickSchool(s) }))
  }

  return (
    <div className={`browse-panel${collapsed ? ' browse-panel--collapsed' : ''}${selected ? ' browse-panel--detail-open' : ''}`}>
      <button className="browse-toggle" onClick={toggle} aria-expanded={!collapsed} aria-controls="browse-body">
        {collapsed ? 'Browse ▸' : 'Browse ◂'}
      </button>
      {!collapsed && (
        <nav id="browse-body" className="browse-body" aria-label="Browse schools, sectors and blocks">
          <div className="browse-header">
            {school && <button className="browse-back" onClick={back} aria-label="Back">←</button>}
            <h3>{title}</h3>
          </div>
          {items.length === 0 ? (
            <div className="detail-panel-empty">Nothing here</div>
          ) : (
            <ul className="detail-panel-list">
              {items.map((item) => (
                <li key={item.id}>
                  <button onClick={item.pick} aria-current={item.active ? 'true' : undefined}>{item.name}</button>
                </li>
              ))}
            </ul>
          )}
        </nav>
      )}
    </div>
  )
}
