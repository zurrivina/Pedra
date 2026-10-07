import type { StyleSpecification } from 'maplibre-gl'
import type { Block } from '../services/api'
import { cellToParent, cellToLatLng, cellToBoundary } from 'h3-js'
import type { FeatureCollection } from 'geojson'

export type ZoomBand = 'schools' | 'sectors' | 'blocks'

export const ZOOM_BANDS = { schoolsMax: 9, sectorsMax: 12 } as const

export function layerForZoom(z: number): ZoomBand {
  if (z <= ZOOM_BANDS.schoolsMax) return 'schools'
  if (z <= ZOOM_BANDS.sectorsMax) return 'sectors'
  return 'blocks'
}

export type Position = { lat: number; lng: number }

export type Positions = {
  schools: Map<string, Position>
  sectors: Map<string, Position>
}

export function derivePositions(blocks: Block[]): Positions {
  const sectorSums = new Map<string, { lat: number; lng: number; count: number }>()
  const schoolSums = new Map<string, { lat: number; lng: number; count: number }>()

  for (const block of blocks) {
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

  const sectors = new Map<string, Position>()
  for (const [key, acc] of sectorSums) {
    sectors.set(key, { lat: acc.lat / acc.count, lng: acc.lng / acc.count })
  }

  const schools = new Map<string, Position>()
  for (const [key, acc] of schoolSums) {
    schools.set(key, { lat: acc.lat / acc.count, lng: acc.lng / acc.count })
  }

  return { schools, sectors }
}

export const OSM_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-layer',
      type: 'raster',
      source: 'osm',
    },
  ],
}

// --- H3 resolution math (Task 1) ---
import { getHexagonEdgeLengthAvg } from 'h3-js'

export const TARGET_CELL_PX = 8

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

export const FLY_Z = { block: 18, sector: 15.5, school: 13 } as const

// --- H3 hexel aggregation (Task 2) ---

export type EntityRef = { kind: 'block' | 'sector' | 'school'; id: string; name: string; lat: number; lng: number }

export type MapCell = { h3: string; lat: number; lng: number; entities: EntityRef[] }

export type Names = { sectors: Record<string, string>; schools: Record<string, string> }

export function groupCells(blocks: Block[], res: number, names: Names): MapCell[] {
  const buckets = new Map<string, Block[]>()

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

  // Bucket blocks by cell at target resolution
  for (const block of blocks) {
    if (!block.h3_index) continue
    const cell = res === 15 ? block.h3_index : cellToParent(block.h3_index, res)
    const bucket = buckets.get(cell) ?? []
    bucket.push(block)
    buckets.set(cell, bucket)
  }

  const cells: MapCell[] = []
  const band = resBand(res)

  for (const [h3, blockList] of buckets) {
    const [lat, lng] = cellToLatLng(h3)
    const entities: EntityRef[] = []

    if (band === 'blocks') {
      for (const b of blockList) {
        entities.push({
          kind: 'block',
          id: b.id,
          name: b.name,
          lat: b.centroid_lat ?? lat,
          lng: b.centroid_lng ?? lng,
        })
      }
    } else if (band === 'sectors') {
      const sectorIds = new Set(blockList.map((b) => b.sector_id))
      for (const id of sectorIds) {
        const pos = sectorPositions.get(id) ?? { lat, lng }
        entities.push({
          kind: 'sector',
          id,
          name: names.sectors[id] ?? id,
          lat: pos.lat,
          lng: pos.lng,
        })
      }
    } else {
      const schoolIds = new Set(blockList.map((b) => b.school_id))
      for (const id of schoolIds) {
        const pos = schoolPositions.get(id) ?? { lat, lng }
        entities.push({
          kind: 'school',
          id,
          name: names.schools[id] ?? id,
          lat: pos.lat,
          lng: pos.lng,
        })
      }
    }

    cells.push({ h3, lat, lng, entities })
  }

  return cells
}

export function cellsToGeoJSON(cells: MapCell[]): FeatureCollection {
  const features = cells.map((cell) => {
    const boundary = cellToBoundary(cell.h3) as [number, number][]
    const coordinates = boundary.map(([lat, lng]) => [lng, lat])
    coordinates.push(coordinates[0])

    const kind = cell.entities[0]?.kind ?? 'block'
    const label =
      cell.entities.length === 1
        ? cell.entities[0].name
        : `${cell.entities.length} ${kind === 'block' ? 'blocks' : kind === 'sector' ? 'sectors' : 'schools'}`

    return {
      type: 'Feature' as const,
      properties: { h3: cell.h3, label, kind },
      geometry: { type: 'Polygon' as const, coordinates: [coordinates] },
    }
  })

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