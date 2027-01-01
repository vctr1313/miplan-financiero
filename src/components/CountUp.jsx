import React, { useEffect, useRef, useState } from 'react'

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Fixed decimals for the whole animation, so the text never flickers
// between "12 €" and "12,37 €" (and, with tabular figures, digits
// don't shift sideways as they change).
const money = (v, decimals) =>
  v.toLocaleString('es-ES', { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: true }) + ' €'

// Punto 4 of "Vista personalizada 1": an amount that counts from 0 to
// its figure on first render, and from its old figure to the new one
// when it changes (a new expense), easing out over ~700ms. Off with
// prefers-reduced-motion. Screen readers get the final figure only.
export default function CountUp({ value = 0, duration = 700, className, suffix = '' }) {
  const target = Number(value) || 0
  const decimals = Number.isInteger(Math.round(target * 100) / 100) ? 0 : 2
  const reduced = prefersReducedMotion()
  const [shown, setShown] = useState(reduced ? target : 0)
  const current = useRef(reduced ? target : 0)

  useEffect(() => {
    if (reduced) { current.current = target; setShown(target); return undefined }
    const from = current.current
    if (from === target) return undefined
    const start = performance.now()
    let raf
    const tick = (now) => {
      const k = Math.min(1, (now - start) / duration)
      const v = from + (target - from) * (1 - Math.pow(1 - k, 3))
      current.current = v
      setShown(v)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration, reduced])

  const text = suffix ? `${Math.round(shown)}${suffix}` : money(shown, decimals)
  const final = suffix ? `${Math.round(target)}${suffix}` : money(target, decimals)
  return (
    <span className={className}>
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{final}</span>
    </span>
  )
}
