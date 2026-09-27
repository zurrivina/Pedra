import { useParams, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { fetchSchoolById, fetchBlocks, School, Block } from '../services/api'
import HexMap, { HexEntry } from '../components/HexMap'

export default function SchoolDetail() {
  const { schoolId } = useParams<{ schoolId: string }>()
  const [school, setSchool] = useState<School | null>(null)
  const [blocks, setBlocks] = useState<Block[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!schoolId) return
    const id = decodeURIComponent(schoolId)
    ;(async () => {
      try {
        const [schoolData, blocksData] = await Promise.all([
          fetchSchoolById(id),
          fetchBlocks(undefined, id),
        ])
        setSchool(schoolData)
        setBlocks(blocksData)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [schoolId])

  if (error) return <div className="error">{error}</div>
  if (!school) return <div>Loading school...</div>

  // Group the school's blocks by sector for clustered hexagon display
  const bySector = new Map<string, Block[]>()
  blocks.forEach(b => {
    const key = b.sector_name || b.sector_id
    if (!bySector.has(key)) bySector.set(key, [])
    bySector.get(key)!.push(b)
  })

  const entries: HexEntry[] = Array.from(bySector.entries()).map(([name, bs]) => ({
    id: name,
    name,
    h3Indices: bs.map(b => b.h3_index),
  }))

  return (
    <div>
      <h2>{school.name}</h2>
      <p>ID: {school.id}</p>
      <p>Created: {school.created_at ?? 'N/A'}</p>
      <HexMap entries={entries} />
      <Link to="/schools">← Back to schools</Link>
    </div>
  )
}
