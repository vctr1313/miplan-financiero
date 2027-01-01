import React, { useEffect, useRef, useState } from 'react'

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Punto 7 of "Vista personalizada 1": the way to the house as a climb.
// A trail winds up a mountain to a house at the summit; the walked part
// of the trail and the climber are drawn at the share of the down
// payment already saved, with flags at 25/50/75 %. The climb animates
// from the base the first time it's on screen (off with reduced motion).
const TRAIL = 'M16 146 C 52 142, 70 128, 92 124 S 118 112, 128 100 S 140 80, 150 70 S 160 56, 164 46 S 170 36, 172 30'

export default function HouseSummit({ pct = 0 }) {
  const target = Math.max(0, Math.min(1, pct / 100))
  const svgRef = useRef(null)
  const pathRef = useRef(null)
  const [len, setLen] = useState(0)
  const [p, setP] = useState(reducedMotion() ? target : 0)

  useEffect(() => {
    try { setLen(pathRef.current.getTotalLength()) } catch { setLen(0) }
  }, [])

  // Climb from wherever the climber is to the target, once visible.
  useEffect(() => {
    if (reducedMotion()) { setP(target); return undefined }
    let raf
    let io
    const run = () => {
      const from = p
      const start = performance.now()
      const tick = (now) => {
        const k = Math.min(1, (now - start) / 1200)
        setP(from + (target - from) * (1 - Math.pow(1 - k, 3)))
        if (k < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    }
    if (typeof IntersectionObserver === 'undefined' || !svgRef.current) run()
    else {
      io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); run() } }, { threshold: 0.3 })
      io.observe(svgRef.current)
    }
    return () => { cancelAnimationFrame(raf); io?.disconnect() }
    // The climb restarts only when the saved share changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  // getPointAtLength returns a DOMPoint, whose x/y are getters (not own
  // properties), so copy them out instead of spreading.
  const at = (share) => {
    try {
      const pt = pathRef.current.getPointAtLength(len * share)
      return { x: pt.x, y: pt.y }
    } catch { return { x: 16, y: 146 } }
  }
  const climber = len ? at(p) : { x: 16, y: 146 }
  const flags = len ? [0.25, 0.5, 0.75].map(s => ({ s, ...at(s) })) : []

  return (
    <svg ref={svgRef} className="vp1-summit" viewBox="0 0 320 156" role="img"
      aria-label={`Camino a la casa: llevas el ${Math.round(target * 100)} % de la entrada`}>
      <path d="M0 156 L62 98 L96 118 L172 26 L226 88 L258 70 L320 156 Z" fill="rgba(255,255,255,.07)" stroke="rgba(255,255,255,.18)" strokeWidth="1" />
      <path d="M172 26 L156 46 L166 42 L174 50 L182 42 L190 46 Z" fill="rgba(255,255,255,.35)" />
      <path ref={pathRef} d={TRAIL} fill="none" stroke="rgba(255,255,255,.28)" strokeWidth="2.5" strokeDasharray="4 6" strokeLinecap="round" />
      {len > 0 && (
        <path d={TRAIL} fill="none" stroke="#ffd27a" strokeWidth="3" strokeLinecap="round"
          strokeDasharray={`${len} ${len}`} strokeDashoffset={len * (1 - p)} />
      )}
      {flags.map(f => (
        <g key={f.s} opacity={p >= f.s ? 1 : 0.45}>
          <line x1={f.x} y1={f.y} x2={f.x} y2={f.y - 12} stroke="rgba(255,255,255,.7)" strokeWidth="1.5" />
          <path d={`M${f.x} ${f.y - 12} l9 3 l-9 3 Z`} fill={p >= f.s ? '#ffd27a' : 'rgba(255,255,255,.6)'} />
        </g>
      ))}
      <g transform="translate(160 4)">
        <path d="M2 12 L12 3 L22 12 V22 H2 Z" fill="#ffd27a" stroke="#0a0c19" strokeWidth="1.2" strokeLinejoin="round" />
        <rect x="9.5" y="15" width="5" height="7" fill="#0a0c19" />
      </g>
      <circle cx={climber.x} cy={climber.y} r="6.5" fill="#ffffff" stroke="#ffd27a" strokeWidth="3" />
    </svg>
  )
}
