import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { toLocalPoint, transformToMatrix } from '../map/modelLayer'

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

describe('transformToMatrix', () => {
  const apply = (t: Parameters<typeof transformToMatrix>[0], v: [number, number, number]) =>
    new THREE.Vector3(...v).applyMatrix4(transformToMatrix(t))
  const T = (translate: [number, number, number], rotate: [number, number, number], scale: number) =>
    ({ translate, rotate, scale })

  it('is the identity for null and for the neutral transform', () => {
    expect(transformToMatrix(null).equals(new THREE.Matrix4())).toBe(true)
    expect(transformToMatrix(T([0, 0, 0], [0, 0, 0], 1)).equals(new THREE.Matrix4())).toBe(true)
  })

  it('translates (east, up, north) with north on -z', () => {
    const p = apply(T([2, 3, 5], [0, 0, 0], 1), [0, 0, 0])
    expect([p.x, p.y, p.z]).toEqual([2, 3, -5])
  })

  it('yaws 90 degrees about up: east turns to north (-z)', () => {
    const p = apply(T([0, 0, 0], [0, 90, 0], 1), [1, 0, 0])
    expect(p.x).toBeCloseTo(0, 9)
    expect(p.z).toBeCloseTo(-1, 9)
  })

  it('scales uniformly, before translating', () => {
    const p = apply(T([10, 0, 0], [0, 0, 0], 2), [1, 1, 1])
    expect([p.x, p.y, p.z]).toEqual([12, 2, 2])
  })
})
