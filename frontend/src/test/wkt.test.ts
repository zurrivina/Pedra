import { describe, it, expect } from 'vitest'
import { parseLineStringZ, gradeToColor } from '../map/modelLayer'

describe('parseLineStringZ', () => {
  it('parses a valid LINESTRINGZ with several points', () => {
    const wkt = 'LINESTRINGZ(-3.70 40.41 1000, -3.71 40.42 1010, -3.72 40.43 1020)'
    expect(parseLineStringZ(wkt)).toEqual([
      [-3.70, 40.41, 1000],
      [-3.71, 40.42, 1010],
      [-3.72, 40.43, 1020],
    ])
  })

  it('returns empty array for empty string', () => {
    expect(parseLineStringZ('')).toEqual([])
  })

  it('returns empty array when there is no LINESTRINGZ match', () => {
    expect(parseLineStringZ('POINT (30 10)')).toEqual([])
  })
})

describe('gradeToColor', () => {
  it.each([
    [null, 0xffffff],
    ['4a', 0x22c55e],
    ['5', 0x22c55e],
    ['6a', 0xeab308],
    ['7c', 0xf97316],
    ['8a', 0xef4444],
  ])('maps %s to %i', (grade, color) => {
    expect(gradeToColor(grade)).toBe(color)
  })
})
