import type { StyleSpecification } from 'maplibre-gl'
import type { Block } from '../services/api'
import { cellToParent, cellToLatLng, cellsToMultiPolygon, gridDistance, gridPathCells } from 'h3-js'
import type { FeatureCollection } from 'geojson'

// --- H3 resolution math (Task 1) ---
import { getHexagonEdgeLengthAvg } from 'h3-js'

export const TARGET_CELL_PX = 48

export function metersPerPixel(zoom: number, lat: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom)
}

export function cellWidthPx(res: number, zoom: number, lat: number): number {
  const edgeKm = getHexagonEdgeLengthAvg(res, 'km')
  // flat-to-flat hexagon width on screen
  return (Math.sqrt(3) * edgeKm * 1000) / metersPerPixel(zoom, lat)
}

export function resForZoom(zoom: number, lat: number): number {
  let bestRes = 4
  let bestErr = Infinity
  for (let res = 4; res <= 15; res++) {
    const px = cellWidthPx(res, zoom, lat)
    const err = Math.abs(Math.log(px / TARGET_CELL_PX))
    if (err <= bestErr) {
      bestErr = err
      bestRes = res
    }
  }
  return Math.max(4, Math.min(15, bestRes))
}

export type ResBand = 'blocks' | 'sectors' | 'schools'

export function resBand(res: number): ResBand {
  if (res >= 13) return 'blocks'
  if (res >= 11) return 'sectors'
  return 'schools'
}

// Smallest zoom at which `band` is shown at this latitude (0.05 step + epsilon, so it never lands on the edge).
export function minZoomForBand(band: ResBand, lat: number): number {
  for (let z = 0; z <= 22; z += 0.05) {
    if (resBand(resForZoom(z, lat)) === band) return z + 0.01
  }
  return 22
}

// --- H3 hexel aggregation (Task 2) ---

export type EntityRef = { kind: 'block' | 'sector' | 'school'; id: string; name: string; lat: number; lng: number }

export type MapCell = { h3: string; lat: number; lng: number; entities: EntityRef[] }

export type Names = { sectors: Record<string, string>; schools: Record<string, string> }

export function groupCells(blocks: Block[], res: number, names: Names): MapCell[] {
  // Precompute global sector and school centroids over ALL blocks with h3_index
  const sectorSums = new Map<string, { lat: number; lng: number; count: number }>()
  const schoolSums = new Map<string, { lat: number; lng: number; count: number }>()

  for (const block of blocks) {
    if (!block.h3_index) continue
    if (block.centroid_lat == null || block.centroid_lng == null) continue

    const sectorKey = block.sector_id
    const schoolKey = block.school_id

    const sectorAcc = sectorSums.get(sectorKey) ?? { lat: 0, lng: 0, count: 0 }
    sectorAcc.lat += block.centroid_lat
    sectorAcc.lng += block.centroid_lng
    sectorAcc.count += 1
    sectorSums.set(sectorKey, sectorAcc)

    const schoolAcc = schoolSums.get(schoolKey) ?? { lat: 0, lng: 0, count: 0 }
    schoolAcc.lat += block.centroid_lat
    schoolAcc.lng += block.centroid_lng
    schoolAcc.count += 1
    schoolSums.set(schoolKey, schoolAcc)
  }

  const sectorPositions = new Map<string, { lat: number; lng: number }>()
  for (const [key, acc] of sectorSums) {
    sectorPositions.set(key, { lat: acc.lat / acc.count, lng: acc.lng / acc.count })
  }

  const schoolPositions = new Map<string, { lat: number; lng: number }>()
  for (const [key, acc] of schoolSums) {
    schoolPositions.set(key, { lat: acc.lat / acc.count, lng: acc.lng / acc.count })
  }

  // Per entity at this band: the set of cells holding its blocks
  const band = resBand(res)
  const entities = new Map<string, { ref: EntityRef; cells: Set<string> }>()
  for (const block of blocks) {
    if (!block.h3_index) continue
    const cell = res === 15 ? block.h3_index : cellToParent(block.h3_index, res)
    const [lat, lng] = cellToLatLng(cell)
    let key: string
    let make: () => EntityRef
    if (band === 'blocks') {
      key = block.id
      make = () => ({ kind: 'block', id: block.id, name: block.name, lat: block.centroid_lat ?? lat, lng: block.centroid_lng ?? lng })
    } else if (band === 'sectors') {
      key = block.sector_id
      const pos = sectorPositions.get(key) ?? { lat, lng }
      make = () => ({ kind: 'sector', id: block.sector_id, name: names.sectors[block.sector_id] ?? block.sector_id, ...pos })
    } else {
      key = block.school_id
      const pos = schoolPositions.get(key) ?? { lat, lng }
      make = () => ({ kind: 'school', id: block.school_id, name: names.schools[block.school_id] ?? block.school_id, ...pos })
    }
    const entry = entities.get(key) ?? { ref: make(), cells: new Set<string>() }
    entry.cells.add(cell)
    entities.set(key, entry)
  }

  // Bucket by cell after joining each entity's cells, so path cells are clickable too
  const buckets = new Map<string, EntityRef[]>()
  for (const { ref, cells } of entities.values()) {
    for (const h3 of joinCells(cells)) {
      const bucket = buckets.get(h3) ?? []
      bucket.push(ref)
      buckets.set(h3, bucket)
    }
  }

  return [...buckets].map(([h3, refs]) => {
    const [lat, lng] = cellToLatLng(h3)
    return { h3, lat, lng, entities: refs }
  })
}

// Connect an entity's cells into one blob: Prim-style, repeatedly add the shortest grid path
// from the connected set to the closest remaining cell.
// shortcut: h3 throws across pentagons / very long distances; that link is skipped and the
// entity stays multi-part. Upgrade if real data hits it.
export function joinCells(cells: Set<string>): Set<string> {
  const remaining = new Set(cells)
  const connected = new Set<string>()
  const first = remaining.values().next().value
  if (first === undefined) return connected
  remaining.delete(first)
  connected.add(first)

  while (remaining.size > 0) {
    let best: { from: string; to: string; dist: number } | null = null
    for (const to of remaining) {
      for (const from of connected) {
        try {
          const dist = gridDistance(from, to)
          if (!best || dist < best.dist) best = { from, to, dist }
        } catch {
          // unreachable pair, ignore
        }
      }
    }
    if (!best) break
    try {
      for (const c of gridPathCells(best.from, best.to)) {
        connected.add(c)
        remaining.delete(c)
      }
    } catch {
      remaining.delete(best.to)
      connected.add(best.to) // keep the cell, just unlinked
    }
  }
  for (const c of remaining) connected.add(c)
  return connected
}

// One MultiPolygon feature per entity: adjacent cells merge into a single surface.
export function cellsToGeoJSON(cells: MapCell[]): FeatureCollection {
  const byEntity = new Map<string, { ref: EntityRef; h3s: string[] }>()
  for (const cell of cells) {
    for (const ref of cell.entities) {
      const key = `${ref.kind}:${ref.id}`
      const entry = byEntity.get(key) ?? { ref, h3s: [] }
      entry.h3s.push(cell.h3)
      byEntity.set(key, entry)
    }
  }

  const features = [...byEntity].map(([id, { ref, h3s }]) => ({
    type: 'Feature' as const,
    properties: { id, kind: ref.kind, label: ref.name },
    geometry: { type: 'MultiPolygon' as const, coordinates: cellsToMultiPolygon(h3s, true) },
  }))

  return { type: 'FeatureCollection', features }
}

export type MenuModel = { kind: 'actions'; block: Block } | { kind: 'list'; entities: EntityRef[] }

export function menuFor(cell: MapCell, blocks: Block[]): MenuModel {
  if (cell.entities.length === 1 && cell.entities[0].kind === 'block') {
    const block = blocks.find((b) => b.id === cell.entities[0].id)!
    return { kind: 'actions', block }
  }
  return { kind: 'list', entities: cell.entities }
}

export const TERRAIN_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'pnoa-ortofoto': {
        type: 'raster',
        tiles: [
          'https://www.ign.es/wmts/pnoa-ma?Layer=OI.OrthoimageCoverage&Style=default&TileMatrixSet=EPSG:3857&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/png&TileMatrix={z}&TileCol={x}&TileRow={y}'
        ],
        tileSize: 256,
        maxzoom: 20,
        attribution: '&copy; Instituto Geográfico Nacional (IGN) - PNOA'
    },
    terrainSource: {
      type: 'raster-dem',
      url: 'https://tiles.mapterhorn.com/tilejson.json',
      maxzoom: 16,
    },
  },
  layers: [
    {
      id: 'pnoa-layer',
      type: 'raster',
      source: 'pnoa-ortofoto',
      paint: {
          'raster-opacity': 1.0
      }
    },
  ],
  terrain: {
    source: 'terrainSource',
    exaggeration: 1,
  },
  sky: {},
}