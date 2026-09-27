import { describe, it, expect } from 'vitest'
import { cellToChildren, cellToParent, getResolution } from 'h3-js'
import { compactCellsFromIndices, centroidToCell, cellToPolygon, aggregateCells } from '../services/h3geo'

const MADRID_LAT = 40.4168
const MADRID_LNG = -3.7038

describe('h3geo', () => {
  it('computes an r15 cell from lat/lng', () => {
    const cell = centroidToCell(MADRID_LAT, MADRID_LNG)
    expect(cell).not.toBeNull()
    expect(cell!.length).toBe(15)
  })

  it('returns null for missing coords', () => {
    expect(centroidToCell(null, null)).toBeNull()
    expect(centroidToCell(40.0, null)).toBeNull()
  })

  it('compacts a full hexagon of children into one parent', () => {
    const parent = cellToParent(centroidToCell(MADRID_LAT, MADRID_LNG)!, 14)
    const children = cellToChildren(parent, 15)
    expect(children.length).toBe(7)
    const compacted = compactCellsFromIndices(children)
    expect(compacted).toEqual([parent])
  })

  it('does not compact cells from different parents', () => {
    const a = centroidToCell(MADRID_LAT, MADRID_LNG)!
    const b = centroidToCell(MADRID_LAT + 0.01, MADRID_LNG + 0.01)!
    const compacted = compactCellsFromIndices([a, b])
    expect(compacted.length).toBe(2)
  })

  it('drops nulls and empty input', () => {
    expect(compactCellsFromIndices([])).toEqual([])
    expect(compactCellsFromIndices([null, undefined])).toEqual([])
  })

  it('converts a cell to a geojson polygon ring', () => {
    const cell = centroidToCell(MADRID_LAT, MADRID_LNG)!
    const ring = cellToPolygon(cell)
    // geojson rings have 7 points: 6 vertices + closing point, ordered [lng, lat]
    expect(ring.length).toBe(7)
    const first = ring[0]
    expect(first[0]).toBeCloseTo(MADRID_LNG, 1)
    expect(first[1]).toBeCloseTo(MADRID_LAT, 1)
    expect(ring[6]).toEqual(first)
  })

  it('aggregates scattered cells up to a shared ancestor', () => {
    const a = centroidToCell(MADRID_LAT, MADRID_LNG)!
    const b = centroidToCell(MADRID_LAT + 0.0005, MADRID_LNG + 0.0005)!
    const aggregated = aggregateCells([a, b])
    expect(aggregated.length).toBeGreaterThan(0)
    expect(aggregated.length).toBeLessThan(3)
    expect(getResolution(aggregated[0])).toBeLessThan(15)
  })

  it('returns empty for null-only aggregate input', () => {
    expect(aggregateCells([null, undefined])).toEqual([])
  })
})
