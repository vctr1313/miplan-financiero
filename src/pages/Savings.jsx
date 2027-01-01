import React, { useState } from 'react'
import { useApp } from '../App'
import { addTransaction } from '../lib/supabase'
import { fmt, calcPotBalance, toLocalISODate, catBudget } from '../lib/finance'
import AnimatedNumber from '../components/AnimatedNumber'
import CategoryDetailModal from '../components/CategoryDetailModal'
import { useView } from '../lib/ui'
import useDragReorder, { loadOrder, saveOrder, applyOrder } from '../lib/useDragReorder'

// Order of the pots on this device (Vista personalizada 1 only).
const POT_ORDER_KEY = 'fp_pot_order'

function MovePotModal({ pots, salary, cycles, transactions, pctHistory, refresh, onClose }) {
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const fromBal = fromId ? calcPotBalance({ category: pots.find(p => p.id === fromId), salary, cycles, transactions, pctHistory }) : null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const amt = parseFloat(amount)
    if (!fromId || !toId || !amt || amt <= 0) { setError('Rellena todos los campos'); return }
    if (fromId === toId) { setError('El bote origen y destino deben ser distintos'); return }
    if (fromBal !== null && amt > fromBal) {
      setError(`Saldo insuficiente en origen. Disponible: ${fmt(fromBal)}`)
      return
    }
    setSaving(true)
    try {
      const today = toLocalISODate(new Date())
      const fromCat = pots.find(p => p.id === fromId)
      const toCat = pots.find(p => p.id === toId)
      const label = desc.trim() || `Traspaso ${fromCat.name} → ${toCat.name}`
      await addTransaction({ type: 'pot-withdrawal', category_id: fromId, amount: amt, date: today, description: label })
      await addTransaction({ type: 'pot-deposit', category_id: toId, amount: amt, date: today, description: label })
      await refresh()
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 440 }}>
        <h3 className="modal-title">Mover dinero entre botes</h3>
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>Desde</label>
              <select className="form-control" value={fromId} onChange={e => setFromId(e.target.value)}>
                <option value="">Selecciona bote…</option>
                {pots.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.icon} {p.name} ({fmt(calcPotBalance({ category: p, salary, cycles, transactions, pctHistory }))})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Hacia</label>
              <select className="form-control" value={toId} onChange={e => setToId(e.target.value)}>
                <option value="">Selecciona bote…</option>
                {pots.filter(p => p.id !== fromId).map(p => (
                  <option key={p.id} value={p.id}>{p.icon} {p.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Cantidad (€) *</label>
              <input className="form-control" type="number" min="0.01" step="0.01" value={amount}
                onChange={e => setAmount(e.target.value)} placeholder="0.00" />
              {fromBal !== null && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>Disponible: {fmt(fromBal)}</div>}
            </div>
            <div className="form-group">
              <label>Descripción (opcional)</label>
              <input className="form-control" value={desc} onChange={e => setDesc(e.target.value)} placeholder="Ej: Refuerzo viajes" />
            </div>
          </div>
          {error && <div className="alert alert-danger">{error}</div>}
          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <i className="fa fa-arrow-right-arrow-left" /> {saving ? 'Moviendo…' : 'Mover dinero'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Two identical wave periods side by side, so sliding the strip by
// half its width loops seamlessly.
const WAVE = 'M0 10 Q50 0 100 10 T200 10 T300 10 T400 10 V20 H0 Z'

export default function Savings() {
  const { profile, categories, transactions, cycles, pctHistory, refresh } = useApp()
  // 4 · Drag lift: with Vista personalizada 1 the pots can be reordered
  // by holding one and dragging it; the order is kept on this device.
  const custom = useView() === 'custom1'
  const [potOrder, setPotOrder] = useState(() => loadOrder(POT_ORDER_KEY))
  const drag = useDragReorder({ enabled: custom, onReorder: (ids) => { setPotOrder(ids); saveOrder(POT_ORDER_KEY, ids) } })
  const salary = profile?.salary || 0
  const [potId, setPotId] = useState('')
  const [amount, setAmount] = useState('')
  const [desc, setDesc] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showMove, setShowMove] = useState(false)
  const [detailCat, setDetailCat] = useState(null)

  const pots = categories.filter(c => c.type === 'pot')
  const savingCats = categories.filter(c => c.type === 'saving')

  const handleWithdraw = async (e) => {
    e.preventDefault()
    setError('')
    if (!potId || !amount || parseFloat(amount) <= 0) {
      setError('Rellena todos los campos')
      return
    }
    const cat = categories.find(c => c.id === potId)
    const balance = calcPotBalance({ category: cat, salary, cycles, transactions, pctHistory })
    if (parseFloat(amount) > balance) {
      setError(`No tienes suficiente. Disponible: ${fmt(balance)}`)
      return
    }
    setSaving(true)
    try {
      await addTransaction({
        type: 'pot-withdrawal',
        category_id: potId,
        amount: parseFloat(amount),
        date: toLocalISODate(new Date()),
        description: desc.trim() || 'Retirada de bote',
      })
      await refresh()
      setAmount(''); setDesc(''); setPotId('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="page-header">
        <div className="flex items-center justify-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2>Botes de ahorro</h2>
            <p>Se acumulan mes a mes desde tu primera nómina registrada</p>
          </div>
          {pots.length >= 2 && (
            <button className="btn btn-outline" onClick={() => setShowMove(true)}>
              <i className="fa fa-arrow-right-arrow-left" /> Mover dinero
            </button>
          )}
        </div>
      </div>

      <div className="alert alert-success mb-4">
        <i className="fa fa-circle-info" />
        <div>
          <strong>¿Cómo funciona?</strong> Tras registrar tu primera nómina, cada ciclo se añade la cantidad asignada.
          Si no gastas el bote de viajes un mes, el siguiente tendrás el doble. Antes de la primera nómina todos los botes están en 0 €.
        </div>
      </div>

      <div className="pot-grid mb-4" ref={drag.containerRef}>
        {(custom ? applyOrder([...pots, ...savingCats], potOrder) : [...pots, ...savingCats]).map(c => {
          const isPot = c.type === 'pot'
          const bal = isPot ? calcPotBalance({ category: c, salary, cycles, transactions, pctHistory }) : null
          const isNegative = isPot && bal < 0
          const monthly = catBudget(c, salary)
          const bucket = c.saving_bucket || (c.name.toLowerCase().includes('casa') ? 'house' : 'invest')
          // How full the pot looks: three cycles' worth of its allocation
          // fills it to the brim; an empty or negative pot is dry.
          const level = isPot && monthly > 0 ? Math.max(0, Math.min(1, bal / (monthly * 3))) : 0
          return (
            <button
              key={c.id}
              type="button"
              className={`pot-card ${isNegative ? 'negative' : ''}`}
              style={{ '--c': isNegative ? '#ff3b30' : (c.color || '#007aff') }}
              onClick={() => setDetailCat(c)}
              {...drag.itemProps(c.id)}
            >
              {isPot && (
                <div className="pot-liquid" style={{ '--level': level }} aria-hidden="true">
                  <svg className="wave back" viewBox="0 0 400 20" preserveAspectRatio="none"><path d={WAVE} /></svg>
                  <svg className="wave front" viewBox="0 0 400 20" preserveAspectRatio="none"><path d={WAVE} /></svg>
                </div>
              )}
              <div className="pot-card-top">
                <span className="pot-card-icon">{c.icon}</span>
                <span className="pot-card-kind">{isPot ? 'Bote' : 'Ahorro'}</span>
              </div>
              <div>
                <div className="pot-card-name">{c.name}</div>
                <div className="pot-card-value">
                  {isPot ? <AnimatedNumber value={bal} format={fmt} /> : <>{fmt(monthly)}<small>/mes</small></>}
                </div>
                <div className="pot-card-sub">
                  {isPot
                    ? (isNegative ? `En negativo · se recupera con +${fmt(monthly)}/ciclo` : `+${fmt(monthly)} cada ciclo`)
                    : bucket === 'house' ? 'Suma a la meta de la casa' : 'Suma al total invertido'}
                </div>
              </div>
            </button>
          )
        })}
      </div>

      {custom && pots.length + savingCats.length > 1 && (
        <p className="vx-hint"><i className="fa fa-hand-pointer" /> Mantén pulsado un bote y arrástralo para cambiar el orden.</p>
      )}

      <div className="card">
        <div className="section-header"><h3>Retirar de un bote</h3></div>
        <form onSubmit={handleWithdraw}>
          <div className="form-row">
            <div className="form-group">
              <label>Bote</label>
              <select className="form-control" value={potId} onChange={e => setPotId(e.target.value)}>
                <option value="">Selecciona bote…</option>
                {pots.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name} ({fmt(calcPotBalance({ category: c, salary, cycles, transactions, pctHistory }))})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Cantidad (€)</label>
              <input className="form-control" type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" />
            </div>
            <div className="form-group">
              <label>Descripción</label>
              <input className="form-control" value={desc} onChange={e => setDesc(e.target.value)} placeholder="Ej: Vuelo verano" />
            </div>
            <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button type="submit" className="btn btn-primary w-full" disabled={saving}>
                <i className="fa fa-arrow-right-from-bracket" /> Retirar
              </button>
            </div>
          </div>
          {error && <div className="alert alert-danger">{error}</div>}
        </form>
      </div>

      {detailCat && <CategoryDetailModal category={detailCat} onClose={() => setDetailCat(null)} />}

      {showMove && (
        <MovePotModal
          pots={pots}
          salary={salary}
          cycles={cycles}
          transactions={transactions}
          pctHistory={pctHistory}
          refresh={refresh}
          onClose={() => setShowMove(false)}
        />
      )}
    </div>
  )
}
