import { describe, it, expect } from 'vitest'
import {
  TARGET_CELL_PX,
  metersPerPixel,
  cellWidthPx,
  resForZoom,
  resBand,
  groupCells,
  cellsToGeoJSON,
  menuFor,
  minZoomForBand,
  joinCells,
  type Names,
} from '../map/mapData'
import type { Block } from '../services/api'
import { latLngToCell, cellToChildren, cellToLatLng, gridDisk } from 'h3-js'
import type { MultiPolygon } from 'geojson'

const LAT = 43.32

describe('metersPerPixel', () => {
  it('matches the web-mercator formula at the equator', () => {
    expect(metersPerPixel(0, 0)).toBeCloseTo(156543.03392, 4)
  })
  it('halves for every zoom level', () => {
    expect(metersPerPixel(14, LAT) / metersPerPixel(15, LAT)).toBeCloseTo(2, 6)
  })
  it('shrinks toward the poles', () => {
    expect(metersPerPixel(12, 60)).toBeLessThan(metersPerPixel(12, 0))
  })
})

describe('cellWidthPx', () => {
  it('shrinks by sqrt(7) for every extra resolution', () => {
    expect(cellWidthPx(12, 16, LAT) / cellWidthPx(13, 16, LAT)).toBeCloseTo(Math.sqrt(7), 1)
  })
  it('doubles with every extra zoom level', () => {
    expect(cellWidthPx(15, 20, LAT) / cellWidthPx(15, 19, LAT)).toBeCloseTo(2, 6)
  })
})

describe('resForZoom', () => {
  it('maps zoom to the resolution whose cell size fits the screen', () => {
    expect(resForZoom(20, LAT)).toBe(13)
    expect(resForZoom(19, LAT)).toBe(13)
    expect(resForZoom(18, LAT)).toBe(12)
    expect(resForZoom(17, LAT)).toBe(11)
    expect(resForZoom(16, LAT)).toBe(10)
    expect(resForZoom(15, LAT)).toBe(10)
    expect(resForZoom(14, LAT)).toBe(9)
    expect(resForZoom(13, LAT)).toBe(8)
    expect(resForZoom(12, LAT)).toBe(8)
  })
  it('takes latitude into account', () => {
    expect(resForZoom(15, 0)).toBe(9)
    expect(resForZoom(15, LAT)).toBe(10)
  })
  it('picks the res with the smallest log distance to TARGET_CELL_PX, ties to the higher res', () => {
    const z = 15
    const err = (res: number) => Math.abs(Math.log(cellWidthPx(res, z, LAT) / TARGET_CELL_PX))
    const expected = Array.from({ length: 12 }, (_, i) => i + 4).reduce((best, res) =>
      err(res) <= err(best) ? res : best, 4)
    expect(resForZoom(z, LAT)).toBe(expected)
  })
  it('is deterministic and clamped at extreme zooms', () => {
    expect(resForZoom(0, LAT)).toBe(resForZoom(0, LAT))
    expect(resForZoom(0, LAT)).toBe(4)
    expect(resForZoom(1, LAT)).toBeGreaterThanOrEqual(4)
    expect(resForZoom(24, LAT)).toBe(15)
    expect(resForZoom(24, LAT)).toBeLessThanOrEqual(15)
  })
})

describe('resBand', () => {
  it('maps resolutions to entity bands', () => {
    expect(resBand(15)).toBe('blocks')
    expect(resBand(14)).toBe('blocks')
    expect(resBand(13)).toBe('blocks')
    expect(resBand(12)).toBe('sectors')
    expect(resBand(11)).toBe('sectors')
    expect(resBand(10)).toBe('schools')
    expect(resBand(4)).toBe('schools')
  })
})
// --- task 2 fixtures: three res-15 cells that provably share one res-13 parent ---
const parent13 = latLngToCell(43.32, -8.91, 13)
const children15 = cellToChildren(parent13, 15)

const block = (id: string, cell: string, over: Partial<Block> = {}): Block => {
  const [lat, lng] = cellToLatLng(cell)
  return {
    id,
    name: `Block ${id}`,
    sector_id: 'sector-1',
    school_id: 'school-1',
    h3_index: cell,
    centroid_lat: lat,
    centroid_lng: lng,
    ...over,
  }
}

const NAMES: Names = {
  sectors: { 'sector-1': 'Sector Uno', 'sector-2': 'Sector Dos' },
  schools: { 'school-1': 'School One' },
}
const blocks = [block('b1', children15[0]), block('b2', children15[1])]
const otherSector = [block('b3', children15[2], { sector_id: 'sector-2' })]

describe('groupCells', () => {
  it('groups blocks sharing a res-13 parent into one blocks-band cell', () => {
    const cells = groupCells(blocks, 13, NAMES)
    expect(cells).toHaveLength(1)
    expect(cells[0].h3).toBe(parent13)
    expect(cells[0].entities.map((e) => e.id)).toEqual(['b1', 'b2'])
    expect(cells[0].entities.every((e) => e.kind === 'block')).toBe(true)
  })
  it('keeps one cell per block at res 15', () => {
    const cells = groupCells(blocks, 15, NAMES)
    expect(cells.map((c) => c.h3).sort()).toEqual([children15[0], children15[1]].sort())
    expect(cells.every((c) => c.entities.length === 1 && c.entities[0].kind === 'block')).toBe(true)
  })
  it('anchors the cell at its H3 centroid, not at a block', () => {
    const [cell] = groupCells(blocks, 13, NAMES)
    const [lat, lng] = cellToLatLng(parent13)
    expect(cell.lat).toBeCloseTo(lat, 9)
    expect(cell.lng).toBeCloseTo(lng, 9)
  })
  it('collapses to one sector entity per cell in the sectors band', () => {
    const [cell] = groupCells(blocks, 12, NAMES)
    expect(cell.entities).toHaveLength(1)
    expect(cell.entities[0]).toMatchObject({ kind: 'sector', id: 'sector-1', name: 'Sector Uno' })
    const meanLat = (blocks[0].centroid_lat! + blocks[1].centroid_lat!) / 2
    const meanLng = (blocks[0].centroid_lng! + blocks[1].centroid_lng!) / 2
    expect(cell.entities[0].lat).toBeCloseTo(meanLat, 9)
    expect(cell.entities[0].lng).toBeCloseTo(meanLng, 9)
  })
  it('keeps one entity per distinct sector when a cell holds two sectors', () => {
    const [cell] = groupCells([...blocks, ...otherSector], 12, NAMES)
    expect(cell.entities.map((e) => e.id)).toEqual(['sector-1', 'sector-2'])
    expect(cell.entities.map((e) => e.name)).toEqual(['Sector Uno', 'Sector Dos'])
  })
  it('uses school entities in the schools band', () => {
    const [cell] = groupCells(blocks, 10, NAMES)
    expect(cell.entities[0]).toMatchObject({ kind: 'school', id: 'school-1', name: 'School One' })
  })
  it('falls back to the raw id when the name is unknown', () => {
    const [cell] = groupCells(blocks, 12, { sectors: {}, schools: {} })
    expect(cell.entities[0].name).toBe('sector-1')
  })
  it('skips blocks without h3_index', () => {
    expect(groupCells([block('b9', children15[0], { h3_index: null })], 15, NAMES)).toEqual([])
    expect(groupCells([...blocks, block('b9', children15[0], { h3_index: null })], 15, NAMES)).toHaveLength(2)
  })
  it('returns an empty list for empty input', () => {
    expect(groupCells([], 13, NAMES)).toEqual([])
  })
  it('sector entity position is the global mean across all cells', () => {
    // Two blocks with same sector_id in different res-12 cells
    const cellA = latLngToCell(43.32, -8.91, 15)
    const cellB = latLngToCell(43.32, -8.40, 15)
    const blocksFar = [
      block('bA', cellA, { sector_id: 'sector-1' }),
      block('bB', cellB, { sector_id: 'sector-1' }),
    ]
    const cells = groupCells(blocksFar, 12, NAMES)
    expect(cells.length).toBeGreaterThan(2) // joined by a path
    const expectedLat = (blocksFar[0].centroid_lat! + blocksFar[1].centroid_lat!) / 2
    const expectedLng = (blocksFar[0].centroid_lng! + blocksFar[1].centroid_lng!) / 2
    for (const cell of cells) {
      expect(cell.entities).toHaveLength(1)
      expect(cell.entities[0]).toMatchObject({ kind: 'sector', id: 'sector-1' })
      expect(cell.entities[0].lat).toBeCloseTo(expectedLat, 9)
      expect(cell.entities[0].lng).toBeCloseTo(expectedLng, 9)
    }
  })
  it('school entity position is the global mean across all cells', () => {
    const cellA = latLngToCell(43.32, -8.91, 15)
    const cellB = latLngToCell(43.32, -8.40, 15)
    const blocksFar = [
      block('bA', cellA, { school_id: 'school-1' }),
      block('bB', cellB, { school_id: 'school-1' }),
    ]
    const cells = groupCells(blocksFar, 10, NAMES)
    expect(cells.length).toBeGreaterThan(2) // joined by a path
    const expectedLat = (blocksFar[0].centroid_lat! + blocksFar[1].centroid_lat!) / 2
    const expectedLng = (blocksFar[0].centroid_lng! + blocksFar[1].centroid_lng!) / 2
    for (const cell of cells) {
      expect(cell.entities).toHaveLength(1)
      expect(cell.entities[0]).toMatchObject({ kind: 'school', id: 'school-1' })
      expect(cell.entities[0].lat).toBeCloseTo(expectedLat, 9)
      expect(cell.entities[0].lng).toBeCloseTo(expectedLng, 9)
    }
  })
})

describe('cellsToGeoJSON', () => {
  const rings = (f: { geometry: unknown }) => (f.geometry as MultiPolygon).coordinates

  it('emits one MultiPolygon per entity with id/label/kind properties', () => {
    const fc = cellsToGeoJSON(groupCells(blocks, 13, NAMES))
    expect(fc.features).toHaveLength(2)
    expect(fc.features.map((f) => f.properties)).toEqual([
      { id: 'block:b1', kind: 'block', label: 'Block b1' },
      { id: 'block:b2', kind: 'block', label: 'Block b2' },
    ])
    expect(fc.features[0].geometry?.type).toBe('MultiPolygon')
  })
  it('merges contiguous cells of one entity into a single polygon', () => {
    const ring = gridDisk(parent13, 1)
    const bs = ring.map((c, i) => block(`m${i}`, cellToChildren(c, 15)[0]))
    const fc = cellsToGeoJSON(groupCells(bs, 13, NAMES).map((c) => ({ ...c, entities: [{ kind: 'sector', id: 'x', name: 'X', lat: 0, lng: 0 }] })))
    expect(fc.features).toHaveLength(1)
    expect(rings(fc.features[0])).toHaveLength(1)
  })
  it('joins far-apart cells of one entity into a single polygon', () => {
    const far = [
      block('bA', latLngToCell(43.32, -8.91, 15)),
      block('bB', latLngToCell(43.32, -8.90, 15)),
    ]
    const fc = cellsToGeoJSON(groupCells(far, 12, NAMES))
    expect(fc.features).toHaveLength(1)
    expect(rings(fc.features[0])).toHaveLength(1)
  })
  it('yields exactly one school feature for 3 blocks across 2 sectors', () => {
    const mens = [
      block('a', latLngToCell(43.3200, -8.910, 15), { sector_id: 'sector-1' }),
      block('b', latLngToCell(43.3215, -8.905, 15), { sector_id: 'sector-1' }),
      block('c', latLngToCell(43.3300, -8.890, 15), { sector_id: 'sector-2' }),
    ]
    for (const res of [10, 9, 8]) {
      const fc = cellsToGeoJSON(groupCells(mens, res, NAMES))
      expect(fc.features).toHaveLength(1)
      expect(fc.features[0].properties).toMatchObject({ kind: 'school', label: 'School One' })
      expect(rings(fc.features[0])).toHaveLength(1)
    }
  })
})

describe('joinCells', () => {
  it('connects two distant cells with a path', () => {
    const a = latLngToCell(43.32, -8.91, 12)
    const b = latLngToCell(43.32, -8.90, 12)
    const joined = joinCells(new Set([a, b]))
    expect(joined.size).toBeGreaterThan(2)
    expect(joined.has(a) && joined.has(b)).toBe(true)
  })
})

describe('minZoomForBand', () => {
  it.each(['schools', 'sectors', 'blocks'] as const)('is the first zoom showing %s', (band) => {
    const z = minZoomForBand(band, LAT)
    expect(resBand(resForZoom(z, LAT))).toBe(band)
    if (band !== 'schools') expect(resBand(resForZoom(z - 0.1, LAT))).not.toBe(band)
  })
})

describe('menuFor', () => {
  it('returns actions for a cell holding exactly one block', () => {
    const [cell] = groupCells([blocks[0]], 15, NAMES)
    expect(menuFor(cell, blocks)).toEqual({ kind: 'actions', block: blocks[0] })
  })
  it('returns a chooser list when two blocks share the cell', () => {
    const [cell] = groupCells(blocks, 13, NAMES)
    const model = menuFor(cell, blocks)
    expect(model.kind).toBe('list')
    if (model.kind === 'list') expect(model.entities.map((e) => e.id)).toEqual(['b1', 'b2'])
  })
  it('returns a chooser list for a single sector', () => {
    const [cell] = groupCells(blocks, 12, NAMES)
    const model = menuFor(cell, blocks)
    expect(model.kind).toBe('list')
    if (model.kind === 'list') expect(model.entities[0]).toMatchObject({ kind: 'sector', name: 'Sector Uno' })
  })
})
