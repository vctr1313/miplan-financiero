import React from 'react'

// ── 8 · CHECKMARK DRAW ────────────────────────────────────────
// A tick that draws itself in 500 ms: the short stroke first (180 ms),
// then the long one (320 ms). Each stroke is a rotated bar whose inner
// fill grows with scaleX from its start point, so only transform
// animates (no stroke-dashoffset, no SVG repaint per frame). It plays
// every time it mounts; give it a new `key` to play it again.
// Colour = currentColor. With reduced motion it just fades in.
export default function CheckDraw({ size = 18, className = '' }) {
  return (
    <span className={`vx-check ${className}`} style={{ '--s': `${size}px` }} aria-hidden="true">
      <span className="vx-check-a" />
      <span className="vx-check-b" />
    </span>
  )
}
