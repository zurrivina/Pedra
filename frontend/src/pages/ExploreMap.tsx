import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchSchools, fetchBlocks, School, Block } from '../services/api'
import HexMap, { HexEntry } from '../components/HexMap'

export default function ExploreMap() {
  const navigate = useNavigate()
  const [schools, setSchools] = useState<School[]>([])
  const [blocks, setBlocks] = useState<Block[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    (async () => {
      try {
        const [schoolsData, blocksData] = await Promise.all([fetchSchools(), fetchBlocks()])
        setSchools(schoolsData)
        setBlocks(blocksData)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [])

  const entries = useMemo<HexEntry[]>(() => {
    const bySchool = new Map<string, Block[]>()
    blocks.forEach(b => {
      const key = b.school_id
      if (!bySchool.has(key)) bySchool.set(key, [])
      bySchool.get(key)!.push(b)
    })
    return Array.from(bySchool.entries()).map(([id, bs]) => ({
      id,
      name: bs[0]?.school_name || schools.find(s => s.id === id)?.name || id,
      h3Indices: bs.map(b => b.h3_index),
    }))
  }, [blocks, schools])

  if (error) return <div className="error">{error}</div>

  return (
    <div>
      <h2>Explore Map</h2>
      <HexMap entries={entries} onSelect={id => navigate(`/schools/${encodeURIComponent(id)}`)} />
    </div>
  )
}
