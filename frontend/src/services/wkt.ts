// WKT helpers shared by 3D viewer route rendering.

export function parseLineStringZ(wkt: string): [number, number, number][] {
  const match = wkt.match(/LINESTRINGZ\((.+)\)/)
  if (!match) return []
  return match[1].split(',').map(p => {
    const [lon, lat, alt] = p.trim().split(' ').map(Number)
    return [lon, lat, alt] as [number, number, number]
  })
}

export function gradeToColor(grade: string | null | undefined): number {
  if (!grade) return 0xffffff
  const num = parseInt(grade.replace(/\D/g, ''), 10)
  if (num <= 5) return 0x22c55e
  if (num <= 6) return 0xeab308
  if (num <= 7) return 0xf97316
  return 0xef4444
}
