import type { School, Sector } from '../services/api'

export default function SchoolPanel({ school, sectors, onPickSector }: { school: School; sectors: Sector[]; onPickSector: (sector: Sector) => void }) {
  const schoolSectors = sectors.filter((s) => s.school_id === school.id)

  return (
    <div className="detail-panel">
      <div className="detail-panel-header">
        <h3>{school.name}</h3>
      </div>
      {school.created_at && (
        <div className="detail-panel-meta">Created: {new Date(school.created_at).toLocaleDateString()}</div>
      )}
      <ul className="detail-panel-list">
        {schoolSectors.map((sector) => (
          <li key={sector.id}>
            <button onClick={() => onPickSector(sector)}>{sector.name}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
