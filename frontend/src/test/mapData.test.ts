import { describe, it, expect } from 'vitest'
import { layerForZoom, derivePositions, ZOOM_BANDS } from '../map/mapData'
import type { Block } from '../services/api'

const block = (over: Partial<Block>): Block => ({
  id: 'b', sector_id: 's1', school_id: 'sc1', name: 'B', ...over,
})

describe('layerForZoom', () => {
  it('returns schools at and below the schools band', () => {
    expect(layerForZoom(3)).toBe('schools')
    expect(layerForZoom(ZOOM_BANDS.schoolsMax)).toBe('schools')
  })
  it('returns sectors in the middle band', () => {
    expect(layerForZoom(9.5)).toBe('sectors')
    expect(layerForZoom(ZOOM_BANDS.sectorsMax)).toBe('sectors')
  })
  it('returns blocks above the sectors band', () => {
    expect(layerForZoom(12.5)).toBe('blocks')
  })
})

describe('derivePositions', () => {
  it('derives sector and school positions as the mean of their positioned blocks', () => {
    const p = derivePositions([
      block({ centroid_lat: 40, centroid_lng: -4 }),
      block({ centroid_lat: 42, centroid_lng: -2, sector_id: 's1' }),
    ])
    expect(p.sectors.get('s1')).toEqual({ lat: 41, lng: -3 })
    expect(p.schools.get('sc1')).toEqual({ lat: 41, lng: -3 })
  })
  it('ignores blocks without centroid', () => {
    const p = derivePositions([block({ centroid_lat: null, centroid_lng: null })])
    expect(p.sectors.size).toBe(0)
    expect(p.schools.size).toBe(0)
  })
  it('returns empty maps for empty input', () => {
    const p = derivePositions([])
    expect(p.schools.size).toBe(0)
    expect(p.sectors.size).toBe(0)
  })
})