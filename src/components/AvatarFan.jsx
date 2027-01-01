import React, { useEffect, useRef, useState } from 'react'

// ── 5 · AVATAR FAN-OUT ────────────────────────────────────────
// For a shared expense: the two people's avatars sit stacked (who paid
// on top). Tapping the stack fans them out and, beside it, one chip per
// person with their part of the expense flies out of the stack, one
// after the other. Tap again, or anywhere else, to fold it back.
//
// `people`: [{ key, label, tone: 'me' | 'them', text }] -- `label` goes
// in the avatar (Tú / an initial), `text` in its chip ("Tu parte 12 €").
// Only transform and opacity animate (vp1.css → AVATAR FAN-OUT); the
// tap target is 44 × 44.
export default function AvatarFan({ people, label }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  // Fold back when the next tap lands outside.
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  return (
    <span ref={ref} className={`vx-fan ${open ? 'open' : ''}`}>
      <button type="button" className="vx-fan-stack" aria-expanded={open} aria-label={label}
        onClick={() => setOpen(o => !o)}>
        {people.map((p, i) => (
          <span key={p.key} className={`vx-av ${p.tone}`} style={{ '--i': i, zIndex: people.length - i }}>{p.label}</span>
        ))}
      </button>
      <span className="vx-fan-out" aria-hidden={!open}>
        {people.map((p, i) => (
          <span key={p.key} className="vx-fan-chip" style={{ '--i': i }}>
            <span className={`vx-av sm ${p.tone}`}>{p.label}</span>{p.text}
          </span>
        ))}
      </span>
    </span>
  )
}
