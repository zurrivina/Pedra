import type { School, Sector, Block } from '../services/api'

export type Selected =
  | { kind: 'school'; school: School }
  | { kind: 'sector'; sector: Sector }
  | { kind: 'block'; block: Block }
  | null

// The level is derived from `selected` so map picks and panel picks stay in sync.
// A selected block keeps its sector's block list visible.
export function browseLevel(selected: Selected, schools: School[], sectors: Sector[]) {
  if (!selected) return { school: null, sector: null }
  if (selected.kind === 'school') return { school: selected.school, sector: null }
  const sector = selected.kind === 'sector'
    ? selected.sector
    : sectors.find((s) => s.id === selected.block.sector_id) ?? null
  const schoolId = sector?.school_id ?? (selected.kind === 'block' ? selected.block.school_id : undefined)
  return { school: schools.find((s) => s.id === schoolId) ?? null, sector }
}
