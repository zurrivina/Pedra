import { describe, it, expect } from 'vitest'
import { vertexCount, routeErrorMessage, toRouteInput } from '../components/BlockPanel'
import { ApiError, formatApiDetail } from '../services/api'

describe('route form helpers', () => {
  it('counts WKT vertices, 0 when none', () => {
    expect(vertexCount('LINESTRINGZ(1 2 3, 4 5 6)')).toBe(2)
    expect(vertexCount(null)).toBe(0)
  })

  it('maps 409 and passes other messages through', () => {
    expect(routeErrorMessage(new ApiError('dup', 409))).toMatch(/already exists in this block/)
    expect(routeErrorMessage(new ApiError('Admin privileges required', 403))).toBe('Admin privileges required')
  })

  it('formats string and FastAPI validation details', () => {
    expect(formatApiDetail('nope', 'x')).toBe('nope')
    expect(formatApiDetail([{ loc: ['body', 'length'], msg: 'bad number' }], 'x')).toBe('length: bad number')
    expect(formatApiDetail(undefined, 'Bad Request')).toBe('Bad Request')
  })

  it('converts form strings to a payload', () => {
    const v = { name: ' A ', grade: '', grade_ss: '6a', length: '3.5', height: '' }
    expect(toRouteInput(v)).toEqual({ name: 'A', grade: null, grade_ss: '6a', length: 3.5, height: null })
    expect(() => toRouteInput({ ...v, length: 'x' })).toThrow('Length must be a number')
  })
})
