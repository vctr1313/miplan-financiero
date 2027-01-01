import React, { useState } from 'react'
import { useApp } from '../App'
import { upsertSavingGoal, deleteSavingGoal } from '../lib/supabase'
import { fmt, fmtShort } from '../lib/finance'
import { burstConfetti } from '../lib/confetti'
import EmptyState from '../components/EmptyState'
import ColorSwatches from '../components/ColorSwatches'
import { confirmDialog, alertDialog } from '../lib/dialog'
import IconPicker from '../components/IconPicker'
import CheckDraw from '../components/CheckDraw'
import { useView } from '../lib/ui'
import { collapseRemove } from '../lib/transitions'
import useCarouselDepth from '../lib/useCarouselDepth'


export default function SavingGoals() {
  const { savingGoals, refresh } = useApp()
  const [showModal, setShowModal] = useState(false)
  const [editingGoal, setEditingGoal] = useState(null)
  // 9 · On a phone with Vista personalizada 1 the goals become a
  // carousel with depth (vp1.css → CAROUSEL DEPTH).
  const custom = useView() === 'custom1'
  const carouselRef = useCarouselDepth(custom && savingGoals.length > 1)

  const handleDelete = async (id) => {
    const goal = savingGoals.find(g => g.id === id)
    const ok = await confirmDialog({
      icon: 'fa-trash', destructive: true, confirmText: 'Eliminar',
      title: `¿Eliminar la meta${goal ? ` "${goal.name}"` : ''}?`,
      message: 'Se perderá el progreso registrado en ella.',
    })
    if (!ok) return
    // 10 · The card collapses out while it's deleted; the rest close the gap.
    await collapseRemove([document.querySelector(`[data-goal-id="${id}"]`)], async () => {
      await deleteSavingGoal(id)
      await refresh()
    })
  }

  return (
    <div>
      <div className="page-header">
        <div className="flex items-center justify-between">
          <div><h2>Mis metas de ahorro</h2><p>Más allá de la casa: viajes, coche, fondo de emergencia…</p></div>
          <button className="btn btn-primary" onClick={() => { setEditingGoal(null); setShowModal(true) }}>
            <i className="fa fa-plus" /> Nueva meta
          </button>
        </div>
      </div>

      {savingGoals.length === 0 ? (
        <div className="card">
          <EmptyState
            art="target"
            title="Aún no tienes metas"
            text="Un viaje, el coche, un colchón para imprevistos… ponle cifra y fecha y verás cuánto te falta."
            action={<button className="btn btn-primary" onClick={() => setShowModal(true)}><i className="fa fa-plus" /> Crear tu primera meta</button>}
          />
        </div>
      ) : (
        <div ref={carouselRef} className={`grid-2 ${custom && savingGoals.length > 1 ? 'vx-carousel' : ''}`}>
          {savingGoals.map(g => (
            <GoalCard key={g.id} goal={g} onEdit={() => { setEditingGoal(g); setShowModal(true) }} onDelete={() => handleDelete(g.id)} />
          ))}
        </div>
      )}

      {showModal && (
        <GoalModal goal={editingGoal} onClose={() => setShowModal(false)} />
      )}
    </div>
  )
}

function GoalCard({ goal, onEdit, onDelete }) {
  const custom = useView() === 'custom1'
  const pct = goal.target > 0 ? Math.min(100, goal.saved / goal.target * 100) : 0
  const remaining = goal.target - goal.saved
  let daysLeft = null
  if (goal.target_date) {
    daysLeft = Math.ceil((new Date(goal.target_date) - new Date()) / 86400000)
  }

  const done = pct >= 100
  return (
    <div className={`card goal-card ${done ? 'done' : ''}`} style={{ '--c': goal.color }} data-goal-id={goal.id}>
      {/* 8 · With Vista personalizada 1 the tick draws itself. */}
      {done && <span className="goal-done-badge">{custom ? <CheckDraw size={11} /> : <i className="fa fa-check" />} Conseguida</span>}
      {/* 9 · Blur veil for the carousel's side cards (only its opacity moves). */}
      <span className="vx-veil" aria-hidden="true" />
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="goal-icon">{goal.icon}</span>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{goal.name}</div>
            {goal.target_date && (
              <div className="text-xs text-muted">
                {daysLeft > 0 ? `${daysLeft} días restantes` : daysLeft === 0 ? 'Hoy es el día' : `Venció hace ${Math.abs(daysLeft)} días`}
              </div>
            )}
          </div>
        </div>
        <div className="flex gap-1">
          <button className="btn btn-icon btn-ghost btn-sm" onClick={onEdit}><i className="fa fa-pencil" /></button>
          <button className="btn btn-icon btn-ghost btn-sm" onClick={onDelete}><i className="fa fa-trash" /></button>
        </div>
      </div>
      <div style={{ fontSize: 22, fontWeight: 700, color: goal.color }}>{fmtShort(goal.saved)}</div>
      <div className="text-xs text-muted mb-2">de {fmtShort(goal.target)} objetivo</div>
      <div className="progress-bar" style={{ height: 7 }}>
        <div className="progress-fill" style={{ width: pct + '%', background: goal.color }} />
      </div>
      <div className="flex items-center justify-between mt-1">
        <span className="text-xs text-muted">{Math.round(pct)}% completado</span>
        {remaining > 0 && <span className="text-xs text-muted">Faltan {fmt(remaining)}</span>}
      </div>
    </div>
  )
}

function GoalModal({ goal, onClose }) {
  const { profile, refresh } = useApp()
  const [name, setName] = useState(goal?.name || '')
  const [icon, setIcon] = useState(goal?.icon || '🎯')
  const [target, setTarget] = useState(goal?.target || '')
  const [saved, setSaved] = useState(goal?.saved || 0)
  const [targetDate, setTargetDate] = useState(goal?.target_date || '')
  const [color, setColor] = useState(goal?.color || '#007aff')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!name.trim() || !target) { alertDialog({ title: 'Faltan datos', message: 'La meta necesita un nombre y un objetivo.' }); return }
    setSaving(true)
    try {
      const newSaved = parseFloat(saved) || 0
      const newTarget = parseFloat(target)
      const wasDone = goal && goal.target > 0 && goal.saved >= goal.target
      await upsertSavingGoal({
        id: goal?.id,
        household_id: profile.household_id,
        name: name.trim(), icon, color,
        target: newTarget, saved: newSaved,
        target_date: targetDate || null,
      })
      await refresh()
      onClose()
      // Only on the save that actually crosses the line, not every
      // later edit of an already-finished goal.
      if (!wasDone && newTarget > 0 && newSaved >= newTarget) burstConfetti()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 420 }}>
        <h3 className="modal-title">{goal ? 'Editar meta' : 'Nueva meta de ahorro'}</h3>

        <div className="form-group">
          <label>Icono</label>
          <IconPicker value={icon} onChange={setIcon} />
        </div>

        <div className="form-group">
          <label>Nombre *</label>
          <input className="form-control" value={name} onChange={e => setName(e.target.value)} placeholder="Ej: Viaje a Japón" />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label>Objetivo (€) *</label>
            <input className="form-control" type="number" min="0" value={target} onChange={e => setTarget(e.target.value)} placeholder="3000" />
          </div>
          <div className="form-group">
            <label>Ya ahorrado (€)</label>
            <input className="form-control" type="number" min="0" value={saved} onChange={e => setSaved(e.target.value)} placeholder="0" />
          </div>
        </div>

        <div className="form-group">
          <label>Fecha objetivo (opcional)</label>
          <input className="form-control" type="date" value={targetDate} onChange={e => setTargetDate(e.target.value)} />
        </div>

        <div className="form-group">
          <label>Color</label>
          <ColorSwatches value={color} onChange={setColor} />
        </div>

        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            <i className="fa fa-check" /> Guardar
          </button>
        </div>
      </div>
    </div>
  )
}
