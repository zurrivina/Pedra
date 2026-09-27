import { describe, it, expect } from 'vitest'
import { parseLineStringZ, gradeToColor } from '../services/wkt'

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
  it('returns white for null grade', () => {
    expect(gradeToColor(null)).toBe(0xffffff)
  })

  it('returns green for grades <= 5', () => {
    expect(gradeToColor('5')).toBe(0x22c55e)
    expect(gradeToColor('4a')).toBe(0x22c55e)
  })

  it('returns yellow for grades <= 6', () => {
    expect(gradeToColor('6a')).toBe(0xeab308)
  })

  it('returns orange for grades <= 7', () => {
    expect(gradeToColor('7c')).toBe(0xf97316)
  })

  it('returns red for grades > 7', () => {
    expect(gradeToColor('8a')).toBe(0xef4444)
  })
})
