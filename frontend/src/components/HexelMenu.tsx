import type { MenuModel, EntityRef } from '../map/mapData'
import type { Block } from '../services/api'

type HexelMenuProps = {
  menu: MenuModel
  x: number
  y: number
  onZoomTo: (e: EntityRef) => void
  onLoadModel: (block: Block) => void
  onDetail: (block: Block) => void
  onClose: () => void
}

export default function HexelMenu({ menu, x, y, onZoomTo, onLoadModel, onDetail, onClose }: HexelMenuProps) {
  return (
    <div className="hexel-menu" style={{ position: 'fixed', left: x, top: y, zIndex: 1200 }}>
      <button className="hexel-menu-close" onClick={onClose} aria-label="Cerrar">✕</button>
      {menu.kind === 'actions' && (
        <>
          <button onClick={() => onLoadModel(menu.block)}>Cargar modelo 3D</button>
          <button onClick={() => onDetail(menu.block)}>Ver detalle</button>
        </>
      )}
      {menu.kind === 'list' && (
        <>
          {menu.entities.map((entity: EntityRef) => (
            <button key={entity.id} onClick={() => onZoomTo(entity)}>
              {entity.name}
            </button>
          ))}
        </>
      )}
    </div>
  )
}