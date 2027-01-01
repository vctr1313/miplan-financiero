import React, { useEffect, useRef, useState } from 'react'
import { actToast, expireToast } from '../lib/dialog'
import { haptic } from '../lib/ui'
import { reducedMotion, EASE_OUT, SPRING } from '../lib/transitions'
import CheckDraw from './CheckDraw'

// ── 6 · TOAST STACK ───────────────────────────────────────────
// With Vista personalizada 1 the toasts pile up like a deck instead of
// a column: the newest in front, the older ones peeking out behind it,
// a bit smaller and fainter (3 visible at most). Tapping the pile fans
// it out into a list (the whole front toast is the tap target, not
// just the sliver of the ones behind); it folds back when one is left. Any toast can be
// swiped sideways to dismiss it -- that counts as letting it run out,
// so a delete waiting behind "Deshacer" still goes through.
//
// The depth is pure CSS (vp1.css → TOAST STACK): each toast gets
// --depth and the stylesheet turns it into translate/scale/opacity with
// a transition, so when the front one leaves the rest step forward.

export default function ToastDeck({ toasts }) {
  const [expanded, setExpanded] = useState(false)
  const n = toasts.length
  useEffect(() => { if (n <= 1) setExpanded(false) }, [n])

  return (
    <div className={`toast-stack vx-deck ${expanded ? 'expanded' : ''}`} aria-live="polite">
      {toasts.map((t, i) => (
        <SwipeToast key={t.id} t={t} depth={n - 1 - i}
          onExpand={!expanded && n > 1 ? () => { haptic('light'); setExpanded(true) } : undefined} />
      ))}
    </div>
  )
}

function SwipeToast({ t, depth, onExpand }) {
  const ref = useRef(null)
  const g = useRef(null) // the gesture in progress
  const swiped = useRef(false) // a drag just ended: ignore its click

  // Finger down: remember where. Horizontal drags are ours; vertical
  // ones are left to the page (touch-action: pan-y in CSS).
  const down = (e) => {
    if (e.target.closest('.toast-action')) return
    g.current = { x: e.clientX, y: e.clientY, t: performance.now(), dir: null, dx: 0 }
  }
  const move = (e) => {
    const s = g.current
    if (!s) return
    const mx = e.clientX - s.x, my = e.clientY - s.y
    if (!s.dir) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return
      s.dir = Math.abs(mx) > Math.abs(my) ? 'h' : 'v'
      if (s.dir === 'h') ref.current.setPointerCapture?.(e.pointerId)
    }
    if (s.dir !== 'h') { g.current = null; return }
    s.dx = mx
    swiped.current = true
    const w = ref.current.offsetWidth
    // Follows the finger and fades as it goes.
    ref.current.style.transform = `translateX(${mx}px)`
    ref.current.style.opacity = String(Math.max(0.15, 1 - Math.abs(mx) / (w * 0.9)))
  }
  const up = () => {
    const s = g.current
    g.current = null
    const el = ref.current
    if (!s || s.dir !== 'h' || !el) return
    const w = el.offsetWidth
    const speed = Math.abs(s.dx) / Math.max(1, performance.now() - s.t)
    const from = { transform: `translateX(${s.dx}px)`, opacity: el.style.opacity || 1 }
    if (Math.abs(s.dx) > w * 0.35 || speed > 0.6) {
      // Far or fast enough: it flies off that side, then it's dismissed.
      haptic('light')
      const out = el.animate([from, { transform: `translateX(${Math.sign(s.dx) * w * 1.2}px)`, opacity: 0 }],
        { duration: reducedMotion() ? 0 : 200, easing: EASE_OUT, fill: 'forwards' })
      out.onfinish = () => expireToast(t.id)
    } else {
      // Not far enough: springs back.
      el.style.transform = ''
      el.style.opacity = ''
      if (!reducedMotion()) el.animate([from, { transform: 'translateX(0)', opacity: 1 }], { duration: 380, easing: SPRING })
    }
  }

  // Tapping the pile (front toast, or one peeking behind) opens it.
  const onClick = (e) => {
    if (swiped.current) { swiped.current = false; return }
    if (onExpand && !e.target.closest('.toast-action')) onExpand()
  }

  return (
    <div className="vx-deck-item" style={{ '--depth': Math.min(depth, 3) }} data-hidden={depth > 2 || undefined}>
      <div ref={ref} className={`toast toast-${t.tone}`} role="status"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={onClick}>
        {t.icon === 'check'
          ? <CheckDraw size={15} className="toast-icon" />
          : t.icon && <i className={`fa ${t.icon} toast-icon`} />}
        <span className="toast-text">{t.text}</span>
        {t.actionText && (
          <button type="button" className="toast-action" onClick={() => { haptic('light'); actToast(t.id) }}>
            {t.actionText}
          </button>
        )}
        <span className="toast-timer" style={{ animationDuration: `${t.duration}ms` }} />
      </div>
    </div>
  )
}

