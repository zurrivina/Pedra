import { useState } from 'react'
import type { School, Sector, Block } from '../services/api'
import { browseLevel, type Selected } from '../map/browse'
import BlockPanel from './BlockPanel'

const STORAGE_KEY = 'pedra_info_collapsed'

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

// One tree: picking a row expands it in place; picking an open row collapses it to its parent.
export default function InfoPanel({ schools, sectors, blocks, selected, onPickSchool, onPickSector, onPickBlock, onClear }: Props) {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const { school: openSchool, sector: openSector } = browseLevel(selected, schools, sectors)
  const openBlock = selected?.kind === 'block' ? selected.block : null

  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    try {
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
    } catch {
      // storage unavailable: collapse state just isn't remembered
    }
  }

  const renderBlock = (block: Block) => {
    const open = openBlock?.id === block.id
    return (
      <li key={block.id}>
        <button className="info-row" aria-expanded={open} onClick={() => (open && openSector ? onPickSector(openSector) : onPickBlock(block))}>
          {block.name}
        </button>
        {open && <BlockPanel block={block} />}
      </li>
    )
  }

  const renderSector = (sector: Sector, school: School) => {
    const open = openSector?.id === sector.id
    const sectorBlocks = blocks.filter((b) => b.sector_id === sector.id)
    return (
      <li key={sector.id}>
        <button className="info-row" aria-expanded={open} onClick={() => (open ? onPickSchool(school) : onPickSector(sector))}>
          {sector.name}
        </button>
        {open && (sectorBlocks.length === 0
          ? <div className="detail-panel-empty">No blocks</div>
          : <ul className="info-tree">{sectorBlocks.map(renderBlock)}</ul>)}
      </li>
    )
  }

  const renderSchool = (school: School) => {
    const open = openSchool?.id === school.id
    const schoolSectors = sectors.filter((s) => s.school_id === school.id)
    return (
      <li key={school.id}>
        <button className="info-row" aria-expanded={open} onClick={() => (open ? onClear() : onPickSchool(school))}>
          {school.name}
        </button>
        {open && (
          <>
            {school.created_at && (
              <div className="detail-panel-meta">Created: {new Date(school.created_at).toLocaleDateString()}</div>
            )}
            {schoolSectors.length === 0
              ? <div className="detail-panel-empty">No sectors</div>
              : <ul className="info-tree">{schoolSectors.map((s) => renderSector(s, school))}</ul>}
          </>
        )}
      </li>
    )
  }

  return (
    <div className={`info-panel${collapsed ? ' info-panel--collapsed' : ''}`}>
      <button className="info-toggle" onClick={toggle} aria-expanded={!collapsed} aria-controls="info-body">
        {collapsed ? 'Info ▸' : 'Info ◂'}
      </button>
      {!collapsed && (
        <nav id="info-body" className="info-body" aria-label="Schools, sectors and blocks">
          {schools.length === 0
            ? <div className="detail-panel-empty">Nothing here</div>
            : <ul className="info-tree">{schools.map(renderSchool)}</ul>}
        </nav>
      )}
    </div>
  )
}
