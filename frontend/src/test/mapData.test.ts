import { describe, it, expect } from 'vitest'
import {
  TARGET_CELL_PX,
  metersPerPixel,
  cellWidthPx,
  resForZoom,
  resBand,
} from '../map/mapData'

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
    expect(resForZoom(20, LAT)).toBe(15)
    expect(resForZoom(19, LAT)).toBe(14)
    expect(resForZoom(18, LAT)).toBe(14)
    expect(resForZoom(17, LAT)).toBe(13)
    expect(resForZoom(16, LAT)).toBe(12)
    expect(resForZoom(15, LAT)).toBe(12)
    expect(resForZoom(14, LAT)).toBe(11)
    expect(resForZoom(13, LAT)).toBe(10)
    expect(resForZoom(12, LAT)).toBe(9)
  })
  it('takes latitude into account', () => {
    expect(resForZoom(18, 0)).toBe(13)
    expect(resForZoom(18, LAT)).toBe(14)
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