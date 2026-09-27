import { describe, it, expect } from 'vitest'
import { getResolution, latLngToCell } from 'h3-js'
import { cellToPolygon, aggregateCells } from '../services/h3geo'

const MADRID_LAT = 40.4168
const MADRID_LNG = -3.7038

const cellAt = (lat: number, lng: number) => latLngToCell(lat, lng, 15)

describe('h3geo', () => {
  it('converts a cell to a geojson polygon ring', () => {
    const cell = cellAt(MADRID_LAT, MADRID_LNG)
    const ring = cellToPolygon(cell)
    // geojson rings have 7 points: 6 vertices + closing point, ordered [lng, lat]
    expect(ring.length).toBe(7)
    const first = ring[0]
    expect(first[0]).toBeCloseTo(MADRID_LNG, 1)
    expect(first[1]).toBeCloseTo(MADRID_LAT, 1)
    expect(ring[6]).toEqual(first)
  })

  it('aggregates scattered cells up to a shared ancestor', () => {
    const a = cellAt(MADRID_LAT, MADRID_LNG)
    const b = cellAt(MADRID_LAT + 0.0005, MADRID_LNG + 0.0005)
    const aggregated = aggregateCells([a, b])
    expect(aggregated.length).toBeGreaterThan(0)
    expect(aggregated.length).toBeLessThan(3)
    expect(getResolution(aggregated[0])).toBeLessThan(15)
  })

  it('returns empty for null-only aggregate input', () => {
    expect(aggregateCells([null, undefined])).toEqual([])
  })
})
