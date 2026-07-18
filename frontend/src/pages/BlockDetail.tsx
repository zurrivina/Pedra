import { useParams, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { fetchBlockById, fetchBlockMetadata, Block } from '../services/api'
// ponytail: leaflet removed, map placeholder until three.js/maplibre integration

export default function BlockDetail() {
  const { blockId } = useParams<{ blockId: string }>()
  const [block, setBlock] = useState<Block | null>(null)
  const [metadata, setMetadata] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!blockId) return

    ;(async () => {
      try {
        const blockData = await fetchBlockById(decodeURIComponent(blockId))
        setBlock(blockData)
        try {
          const meta = await fetchBlockMetadata(decodeURIComponent(blockId))
          setMetadata(meta)
        } catch (metaErr) {
          // Metadata not available, that's ok
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [blockId])

  if (error) return <div className="error">{error}</div>

  if (!block) return <div>Loading block...</div>

  return (
    <div>
      <h2>{block.name}</h2>
      <p>ID: {block.id}</p>
      <p>Sector ID: {block.sector_id}</p>
      <p>School ID: {block.school_id}</p>
      <p>Model Path: {block.model_path ?? 'N/A'}</p>
      <p>Created: {block.created_at ?? 'N/A'}</p>
      {metadata && (
        <div>
          <h3>Metadata</h3>
          <pre>{JSON.stringify(metadata, null, 2)}</pre>
        </div>
      )}
      <div style={{ height: '400px', width: '100%', background: '#eee', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        Map placeholder — 3D viewer coming soon
      </div>
      <Link to="/blocks">← Back to blocks</Link>
    </div>
  )
}