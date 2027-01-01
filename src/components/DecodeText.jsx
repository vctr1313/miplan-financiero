import React, { useEffect, useMemo, useRef, useState } from 'react'
import { customMotion, reducedMotion } from '../lib/transitions'

// ── 3 · TEXT DECODE ───────────────────────────────────────────
// A title that "decodes" into its new text when it changes (the month
// or cycle title when you move to another cycle): for a moment each
// letter shows random characters, then they settle left to right.
// Whole effect under 500 ms. Nothing happens on first render, with the
// Clásica view, or with reduced motion (the text just changes).
//
// How, without reflow: every letter is a clipped box, as wide as its
// real letter, holding a vertical strip [real letter, 3 random
// glyphs above it]. The strip jumps down one glyph at a time
// (translateY with steps(3)), so only transform animates. When it's
// done the title goes back to plain text.

const POOL = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  digit: '0123456789',
  other: '#%&*+=?/',
}
const poolFor = (ch) => (/[0-9]/.test(ch) ? POOL.digit : /[a-zñáéíóú]/.test(ch) ? POOL.lower : /[A-ZÑ]/.test(ch) ? POOL.upper : POOL.other)
const pick = (s) => s[Math.floor(Math.random() * s.length)]

const STEP_MS = 240 // how long each letter scrambles
const TOTAL_MS = 480 // the last letter settles by then

export default function DecodeText({ text = '', className = '' }) {
  const prev = useRef(text)
  const [run, setRun] = useState(0) // 0 = plain text; >0 = decoding run n

  useEffect(() => {
    if (prev.current === text) return undefined
    prev.current = text
    if (!customMotion() || reducedMotion()) return undefined
    setRun(r => r + 1)
    const t = setTimeout(() => setRun(0), TOTAL_MS + 40)
    return () => clearTimeout(t)
  }, [text])

  // Random glyphs chosen once per run (not per frame).
  const letters = useMemo(() => text.split('').map(ch => (
    ch.trim() ? [pick(poolFor(ch)), pick(poolFor(ch)), pick(poolFor(ch))] : null
  )), [text, run]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!run) return <span className={`vx-decode ${className}`}>{text}</span>

  const stagger = Math.min(18, (TOTAL_MS - STEP_MS) / Math.max(1, text.length - 1))
  return (
    <span className={`vx-decode ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.split('').map((ch, i) => (letters[i]
          ? (
            <span key={`${run}-${i}`} className="vx-dc" style={{ '--d': `${Math.round(i * stagger)}ms` }}>
              <span className="vx-dc-strip">
                <span className="vx-dc-g" style={{ top: '-3.6em' }}>{letters[i][0]}</span>
                <span className="vx-dc-g" style={{ top: '-2.4em' }}>{letters[i][1]}</span>
                <span className="vx-dc-g" style={{ top: '-1.2em' }}>{letters[i][2]}</span>
                {ch}
              </span>
            </span>
          )
          : <span key={`${run}-${i}`}>{ch}</span>))}
      </span>
    </span>
  )
}
