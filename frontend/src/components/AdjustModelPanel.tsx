import { useState } from 'react'
import type { BlockTransform } from '../services/api'

const IDENTITY: BlockTransform = { translate: [0, 0, 0], rotate: [0, 0, 0], scale: 1 }
const ROWS = [
  ['translate', 'Position (m)', ['East', 'Up', 'North']],
  ['rotate', 'Rotation (deg)', ['X', 'Y', 'Z']],
] as const

type Props = {
  initial: BlockTransform | null
  onChange: (t: BlockTransform) => void
  onSave: (t: BlockTransform) => Promise<void>
  onCancel: () => void
}

// Numeric model adjustment with live preview (no gizmo: raycasting through
// MapLibre's custom-layer camera is not practical).
export default function AdjustModelPanel({ initial, onChange, onSave, onCancel }: Props) {
  const [t, setT] = useState<BlockTransform>(initial ?? IDENTITY)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const update = (next: BlockTransform) => {
    setT(next)
    onChange(next)
  }
  const setVec = (key: 'translate' | 'rotate', i: number, v: number) => {
    const vec = [...t[key]] as [number, number, number]
    vec[i] = v
    update({ ...t, [key]: vec })
  }
  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      await onSave(t)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save transform')
      setSaving(false)
    }
  }
  // Empty or partial input ("-", "") counts as 0 so typing never yields NaN.
  const num = (s: string) => Number(s) || 0

  return (
    <div className="adjust-panel">
      <strong>Adjust model</strong>
      {ROWS.map(([key, title, labels]) => (
        <div key={key} className="adjust-row">
          <span>{title}</span>
          {labels.map((label, i) => (
            <label key={label}>
              {label}
              <input type="number" step="any" value={t[key][i]} onChange={(e) => setVec(key, i, num(e.target.value))} />
            </label>
          ))}
        </div>
      ))}
      <div className="adjust-row">
        <label>
          Scale
          <input
            type="number"
            step="any"
            min="0.001"
            value={t.scale}
            onChange={(e) => update({ ...t, scale: Math.max(0.001, num(e.target.value)) })}
          />
        </label>
      </div>
      {error && <div className="adjust-error">{error}</div>}
      <div className="adjust-actions">
        <button onClick={save} disabled={saving}>Save</button>
        <button onClick={() => update(IDENTITY)} disabled={saving}>Reset</button>
        <button onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </div>
  )
}
