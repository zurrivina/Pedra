import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchBlocks, Block } from '../services/api'

export default function BlockList() {
  const [blocks, setBlocks] = useState<Block[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    (async () => {
      try {
        const data = await fetchBlocks()
        setBlocks(data)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error')
      }
    })()
  }, [])

  if (error) return <div className="error">{error}</div>

  return (
    <div>
      <h1>Blocks</h1>
      <ul>
        {blocks.map(block => (
          <li key={block.id}>
            <Link to={`/blocks/${block.id}`}>{block.name}</Link> (Sector: {block.sector_id}, School: {block.school_id})
          </li>
        ))}
      </ul>
      <Link to="/schools">← Back to schools</Link>
    </div>
  )
}