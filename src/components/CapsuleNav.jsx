import React, { useRef, useState } from 'react'
import { haptic } from '../lib/ui'

// Punto 3 of "Vista personalizada 1": the tab bar as a floating Liquid
// Glass capsule -- Resumen, Movimientos, [+], Presupuesto, Botes. The
// middle slot is left free for the quick-actions "+" (QuickActions),
// which vp1.css moves into it while this view is on.
//
// The highlight slides to the active tab with a spring, and follows the
// pointer: hovering with a mouse, or dragging a finger along the bar
// (release over a tab to open it, like the iOS tab bar).
const ITEMS = [
  { path: '/', icon: 'fa-chart-pie', label: 'Resumen' },
  { path: '/transactions', icon: 'fa-list', label: 'Movimientos' },
  null,
  { path: '/budget', icon: 'fa-sliders', label: 'Presupuesto' },
  { path: '/savings', icon: 'fa-piggy-bank', label: 'Botes' },
]

export default function CapsuleNav({ pathname, onGo }) {
  const ref = useRef(null)
  const [hover, setHover] = useState(null)
  const touch = useRef(null) // slot where a finger went down

  const active = ITEMS.findIndex(i => i && i.path === pathname)
  const slotAt = (clientX) => {
    const r = ref.current.getBoundingClientRect()
    return Math.max(0, Math.min(ITEMS.length - 1, Math.floor((clientX - r.left) / (r.width / ITEMS.length))))
  }
  const follow = (e) => {
    if (e.pointerType === 'touch' && touch.current === null) return
    const i = slotAt(e.clientX)
    if (ITEMS[i] && i !== hover) setHover(i)
  }
  const go = (item) => { if (item.path !== pathname) haptic('light'); onGo(item.path) }

  const shown = hover ?? active
  return (
    <nav ref={ref} className="capsule-nav" aria-label="Secciones"
      onPointerMove={follow}
      onPointerLeave={() => { if (touch.current === null) setHover(null) }}
      onPointerDown={(e) => { if (e.pointerType === 'touch') { touch.current = slotAt(e.clientX); follow(e) } }}
      onPointerUp={(e) => {
        if (e.pointerType !== 'touch') return
        const start = touch.current
        touch.current = null
        setHover(null)
        // A drag that ended on another tab opens it; a plain tap is
        // handled by that button's own click.
        const end = slotAt(e.clientX)
        if (start !== null && end !== start && ITEMS[end]) go(ITEMS[end])
      }}
      onPointerCancel={() => { touch.current = null; setHover(null) }}
      style={{ '--i': shown < 0 ? 0 : shown }}>
      <span className={`capsule-indicator ${shown < 0 ? 'off' : ''}`} aria-hidden="true" />
      {ITEMS.map((item, i) => item ? (
        <button key={item.path} type="button"
          className={`capsule-item ${i === active ? 'active' : ''} ${i === shown ? 'lit' : ''}`}
          aria-current={i === active ? 'page' : undefined}
          onClick={() => go(item)}>
          <i className={`fa ${item.icon}`} aria-hidden="true" />
          <span>{item.label}</span>
        </button>
      ) : <span key="plus-slot" className="capsule-slot" aria-hidden="true" />)}
    </nav>
  )
}
