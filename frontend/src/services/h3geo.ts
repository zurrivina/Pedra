import { cellToBoundary, cellToParent } from 'h3-js'

export type CellRef = [number, number][]

// ponytail: raw compact() leaves sparse scattered r15 cells as tiny hexagons
// that force absurd zoom. Aggregate children up to a shared ancestor so a
// group renders as a handful of visible hexagons that grow as the group's
// blocks spread out. Result is capped at a few parent cells to stay pretty.
export function aggregateCells(indices: (string | null | undefined)[]): string[] {
  const present = indices.filter((i): i is string => !!i)
  if (present.length === 0) return []
  let res = 15
  let cells = new Set(present)
  while (res > 0) {
    const parents = new Set<string>()
    for (const c of cells) parents.add(cellToParent(c, res - 1))
    if (parents.size > 4) break
    cells = parents
    res -= 1
  }
  return [...cells]
}

export function cellToPolygon(index: string): CellRef {
  return cellToBoundary(index, true) as CellRef
}
