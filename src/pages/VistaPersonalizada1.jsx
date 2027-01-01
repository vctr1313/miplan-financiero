import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../App'
import CountUp from '../components/CountUp'
import AnimatedNumber from '../components/AnimatedNumber'
import DecodeText from '../components/DecodeText'
import HouseSummit from '../components/HouseSummit'
import { fmt, getCurrentCycle, calcCycleStats, calcHouseProgress, catBudget, getPartnerContribution } from '../lib/finance'
import { categoryRows, toneFor } from '../lib/vp1'

// "Vista personalizada 1" -- a redesign of the Resumen, presentation
// only: every figure comes from the same lib/finance functions the
// classic Dashboard uses. Picked in Ajustes → Apariencia → Vista del
// Resumen (see Home.jsx). Styles: src/styles/vp1.css.
//
// 1. Jerarquía: one hero figure (what's left to spend this cycle), three
//    secondary ones below, 28px between blocks, three text sizes only
//    (44 / 17 / 13).
// 2. Liquid Glass: fixed dark gradient behind translucent, blurred cards
//    with a specular top edge; white-on-dark text keeps AA contrast.
// 4. Gráficos animados: bars grow from 0 as they come on screen, every
//    amount counts up, nothing moves with prefers-reduced-motion.
// 5. Objetos que responden: tap a pot to open it (spent, limit, left,
//    with a fill that rises with what's been used); a new expense makes
//    its pot pulse and its figures roll to the new amount; everything
//    tappable presses in to 0.98.
// 6. Hazlo mío: the house first -- saved so far and what's missing --,
//    then the other pots in two columns, most used first; past 80 % of
//    their limit they turn amber, past 100 % a soft red.
// 7. La cima: the way to the house drawn as a climb (HouseSummit).

const shortDate = (d) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// A progress bar that grows from 0 to its value the first time it is
// on screen (ease-out, 700ms in vp1.css), then follows later changes.
function GrowBar({ pct, tone = '' }) {
  const ref = useRef(null)
  const [seen, setSeen] = useState(reducedMotion)
  useEffect(() => {
    if (seen || !ref.current || typeof IntersectionObserver === 'undefined') { setSeen(true); return undefined }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { threshold: 0.2 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [seen])
  return (
    <div ref={ref} className="vp1-bar" role="presentation">
      <div className={`vp1-bar-fill ${tone}`} style={{ width: `${seen ? Math.min(100, Math.max(0, pct)) : 0}%` }} />
    </div>
  )
}

// Which pots just got a new expense: their spent went up since the last
// render. Each stays "pulsing" for a moment.
function usePulses(rows) {
  const prev = useRef(null)
  const [pulsing, setPulsing] = useState({})
  const signature = rows.map(r => `${r.c.id}:${r.spent.toFixed(2)}`).join('|')
  useEffect(() => {
    const now = Object.fromEntries(rows.map(r => [r.c.id, r.spent]))
    if (prev.current) {
      const up = rows.filter(r => prev.current[r.c.id] !== undefined && r.spent > prev.current[r.c.id] + 0.004).map(r => r.c.id)
      if (up.length) {
        setPulsing(p => ({ ...p, ...Object.fromEntries(up.map(id => [id, true])) }))
        setTimeout(() => setPulsing(p => { const n = { ...p }; up.forEach(id => delete n[id]); return n }), 1200)
      }
    }
    prev.current = now
    // Re-run only when some pot's spent changes (signature), not on
    // every render of the rows array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])
  return pulsing
}

export default function VistaPersonalizada1() {
  const { profile, categories, transactions, fixedExpenses, houseGoal, cycles, pctHistory, partnerSummary } = useApp()
  const navigate = useNavigate()

  // The dark glass surface also recolours the header and tab bar while
  // this view is on screen (html[data-surface="dark"] in vp1.css).
  useEffect(() => {
    document.documentElement.setAttribute('data-surface', 'dark')
    return () => document.documentElement.removeAttribute('data-surface')
  }, [])

  const salary = profile?.salary || 0
  const cycle = getCurrentCycle(cycles)
  const stats = calcCycleStats({ transactions, cycle, categories, salary, fixedExpenses })
  const rows = categoryRows({ categories, stats, salary, cycles, transactions, pctHistory })
  const remaining = rows.reduce((s, r) => s + r.left, 0)
  const capacity = rows.reduce((s, r) => s + r.limit, 0)
  const spentInBudgets = rows.reduce((s, r) => s + r.spent, 0)
  const usedPct = capacity > 0 ? Math.round(spentInBudgets / capacity * 100) : 0

  const mySavingPerCycle = categories.filter(c => c.type === 'saving').reduce((s, c) => s + catBudget(c, salary), 0)
  const { savingPerCycle: partnerSavingPerCycle, saved: partnerSaved, isLive } = getPartnerContribution({ houseGoal, partnerSummary })
  const house = calcHouseProgress({ goal: houseGoal, mySavingPerCycle, partnerSavingPerCycle, partnerSaved: isLive ? partnerSaved : null })
  const houseSaved = house.totalSaved || 0
  const houseTarget = house.entryTarget || 0
  const houseLeft = Math.max(0, houseTarget - houseSaved)
  const housePct = houseTarget > 0 ? Math.min(100, houseSaved / houseTarget * 100) : 0
  const houseEta = house.yearsLeft != null
    ? [house.yearsLeft > 0 ? `${house.yearsLeft} ${house.yearsLeft === 1 ? 'año' : 'años'}` : null, house.mos > 0 ? `${house.mos} ${house.mos === 1 ? 'mes' : 'meses'}` : null].filter(Boolean).join(' y ')
    : null
  const sorted = [...rows].sort((a, b) => b.pct - a.pct)

  const [open, setOpen] = useState(null)
  const pulsing = usePulses(rows)

  return (
    <div className="vp1">
      <div className="vp1-bg" aria-hidden="true" />

      <section className="vp1-card vp1-hero" aria-labelledby="vp1-hero-label">
        <p className="vp1-label" id="vp1-hero-label">
          {/* 3 · The cycle's date decodes into the new one when a nómina starts a new cycle. */}
          {cycle ? <>Te queda para gastar este mes · desde el <DecodeText text={shortDate(cycle.start)} /></> : 'Aún no hay nómina este mes'}
        </p>
        {/* 2 · Odometer: only the digits that change roll (600 ms, vp1.css). */}
        <p className={`vp1-hero-num ${remaining < 0 ? 'neg' : ''}`}><AnimatedNumber value={remaining} format={fmt} /></p>
        <GrowBar pct={usedPct} />
        <dl className="vp1-secondary">
          <div><dt className="vp1-label">Gastado</dt><dd className="vp1-val"><CountUp value={stats.netExpenses} /></dd></div>
          <div><dt className="vp1-label">Ingresado</dt><dd className="vp1-val"><CountUp value={stats.income} /></dd></div>
          <div><dt className="vp1-label">Consumido</dt><dd className="vp1-val"><CountUp value={usedPct} suffix=" %" /></dd></div>
        </dl>
      </section>

      <button type="button" className="vp1-card vp1-house vp1-press" onClick={() => navigate('/house')}>
        <span className="vp1-pot-head">
          <span className="vp1-label">Ahorro casa</span>
          {houseTarget > 0 && <span className="vp1-label">{Math.round(housePct)} %</span>}
        </span>
        <span className="vp1-val"><CountUp value={houseSaved} /> acumulado</span>
        <span className="vp1-label">
          {houseTarget > 0
            ? (houseLeft > 0 ? `Faltan ${fmt(houseLeft)} para la entrada de ${fmt(houseTarget)}${houseEta ? ` · ≈ ${houseEta}` : ''}` : '¡Entrada conseguida!')
            : 'Configura tu objetivo en Mi Casa'}
        </span>
        <HouseSummit pct={housePct} />
      </button>

      <section aria-labelledby="vp1-pots-title">
        <h2 className="vp1-val vp1-section-title" id="vp1-pots-title">Tus botes</h2>
        <div className="vp1-grid">
          {sorted.map(r => {
            const isOpen = open === r.c.id
            const used = Math.round(r.pct)
            return (
              <button key={r.c.id} type="button" aria-expanded={isOpen}
                className={`vp1-card vp1-pot vp1-press ${toneFor(r.pct)} ${isOpen ? 'open' : ''} ${pulsing[r.c.id] ? 'pulse' : ''}`}
                onClick={() => setOpen(isOpen ? null : r.c.id)}>
                <span className="vp1-pot-head">
                  <span className="vp1-label">{r.c.icon} {r.c.name}</span>
                  <span className="vp1-label">{used} %</span>
                </span>
                <span className="vp1-val"><AnimatedNumber value={r.left} format={fmt} /></span>
                <GrowBar pct={r.pct} tone={toneFor(r.pct)} />
                {isOpen && (
                  <span className="vp1-pot-detail">
                    <span className="vp1-tank" aria-hidden="true">
                      <span className={`vp1-tank-fill ${toneFor(r.pct)}`} style={{ height: `${Math.min(100, Math.max(0, r.pct))}%` }} />
                    </span>
                    <span className="vp1-pot-figures">
                      <span><span className="vp1-label">Gastado</span><span className="vp1-val"><AnimatedNumber value={r.spent} format={fmt} /></span></span>
                      <span><span className="vp1-label">Límite</span><span className="vp1-val"><AnimatedNumber value={r.limit} format={fmt} /></span></span>
                      <span><span className="vp1-label">Restante</span><span className="vp1-val"><AnimatedNumber value={r.left} format={fmt} /></span></span>
                    </span>
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
