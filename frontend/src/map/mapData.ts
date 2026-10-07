import type { StyleSpecification } from 'maplibre-gl'
import type { Block } from '../services/api'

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