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