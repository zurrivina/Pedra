import { useState } from 'react'
import type { School, Sector, Block } from '../services/api'
import BlockPanel from './BlockPanel'

export type Selected =
  | { kind: 'school'; school: School }
  | { kind: 'sector'; sector: Sector }
  | { kind: 'block'; block: Block }
  | null

// The level is derived from `selected` so map picks and panel picks stay in sync.
// A selected block keeps its sector's block list visible.
// eslint-disable-next-line react-refresh/only-export-components -- pure helper kept next to its only consumer
export function browseLevel(selected: Selected, schools: School[], sectors: Sector[]) {
  if (!selected) return { school: null, sector: null }
  if (selected.kind === 'school') return { school: selected.school, sector: null }
  const sector = selected.kind === 'sector'
    ? selected.sector
    : sectors.find((s) => s.id === selected.block.sector_id) ?? null
  const schoolId = sector?.school_id ?? (selected.kind === 'block' ? selected.block.school_id : undefined)
  return { school: schools.find((s) => s.id === schoolId) ?? null, sector }
}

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
  isAdmin?: boolean
  onRoutesChanged?: (block: Block) => void
}

// One tree: picking a row expands it in place; picking an open row collapses it to its parent.
export default function InfoPanel({ schools, sectors, blocks, selected, onPickSchool, onPickSector, onPickBlock, onClear, isAdmin, onRoutesChanged }: Props) {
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
        {open && <BlockPanel block={block} isAdmin={isAdmin} onChanged={onRoutesChanged} />}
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
