import { describe, it, expect } from 'vitest'
import { toLocalPoint } from '../map/modelLayer'

// Block centroid used by 3dmodels/test_glb_viz.html (mens/faro/elefante).
const ORIGIN: [number, number] = [-8.909217174226114, 43.320357931962235]
const MIN_ALT = 87

describe('toLocalPoint', () => {
  it('anchors the origin itself at (0, 0, 0)', () => {
    const p = toLocalPoint([ORIGIN[0], ORIGIN[1], MIN_ALT], ORIGIN, MIN_ALT)
    expect(p.x).toBeCloseTo(0, 9)
    expect(p.y).toBeCloseTo(0, 9)
    expect(p.z).toBeCloseTo(0, 9)
  })

  it('maps a vertex north of the origin to -z (glTF convention)', () => {
    const p = toLocalPoint([ORIGIN[0], ORIGIN[1] + 0.001, MIN_ALT], ORIGIN, MIN_ALT)
    // 0.001° of latitude is ~111 m; north must be -z like the GLB exporter's
    // (e, u, -n), or routes and models end up mirrored.
    expect(p.z).toBeLessThan(-100)
    expect(Math.abs(p.x)).toBeLessThan(1e-6)
  })

  it('maps a vertex east of the origin to +x', () => {
    const p = toLocalPoint([ORIGIN[0] + 0.001, ORIGIN[1], MIN_ALT], ORIGIN, MIN_ALT)
    // 0.001° of longitude at 43°N is ~81 m.
    expect(p.x).toBeGreaterThan(50)
    expect(Math.abs(p.z)).toBeLessThan(1e-6)
  })

  it('maps altitude above the lowest route vertex to +y', () => {
    const p = toLocalPoint([ORIGIN[0], ORIGIN[1], MIN_ALT + 12.5], ORIGIN, MIN_ALT)
    expect(p.y).toBeCloseTo(12.5, 6)
  })
})
