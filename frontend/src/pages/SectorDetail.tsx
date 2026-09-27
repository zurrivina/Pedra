import { useParams, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { fetchSectorById, fetchBlocks, Sector, Block } from '../services/api'
import HexMap, { HexEntry } from '../components/HexMap'

export default function SectorDetail() {
  const { sectorId } = useParams<{ sectorId: string }>()
  const [sector, setSector] = useState<Sector | null>(null)
  const [blocks, setBlocks] = useState<Block[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!sectorId) return
    const id = decodeURIComponent(sectorId)
    ;(async () => {
      try {
        const [sectorData, blocksData] = await Promise.all([
          fetchSectorById(id),
          fetchBlocks(id),
        ])
        setSector(sectorData)
        setBlocks(blocksData)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [sectorId])

  if (error) return <div className="error">{error}</div>
  if (!sector) return <div>Loading sector...</div>

  const entries: HexEntry[] = blocks.map(b => ({
    id: b.id,
    name: b.name,
    h3Indices: [b.h3_index],
  }))

  return (
    <div>
      <h2>{sector.name}</h2>
      <p>ID: {sector.id}</p>
      <p>School ID: {sector.school_id}</p>
      <p>Created: {sector.created_at ?? 'N/A'}</p>
      <HexMap entries={entries} />
      <Link to="/sectors">← Back to sectors</Link>
    </div>
  )
}
