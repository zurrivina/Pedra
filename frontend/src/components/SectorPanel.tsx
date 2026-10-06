import type { Sector, Block } from '../services/api'

export default function SectorPanel({ sector, blocks, onPickBlock }: { sector: Sector; blocks: Block[]; onPickBlock: (block: Block) => void }) {
  const sectorBlocks = blocks.filter((b) => b.sector_id === sector.id)

  return (
    <div className="detail-panel">
      <div className="detail-panel-header">
        <h3>{sector.name}</h3>
      </div>
      <div className="detail-panel-meta">School: {sector.school_name ?? sector.school_id}</div>
      <ul className="detail-panel-list">
        {sectorBlocks.map((block) => (
          <li key={block.id}>
            <button onClick={() => onPickBlock(block)}>{block.name}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
