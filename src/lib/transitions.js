import { flushSync } from 'react-dom'

// Motion helpers for "Vista personalizada 1". They only animate while
// that view is on (html[data-view="custom1"]); with the Clásica view
// everything behaves exactly as before. Presentation only: each helper
// takes the state change as a callback and never touches data.

export const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export const customMotion = () =>
  typeof document !== 'undefined' && document.documentElement.getAttribute('data-view') === 'custom1'

// ── 1 · DARKMODE WIPE ──────────────────────────────────────────
// Switches light/dark with the new theme spreading like ink from the
// point that was tapped. `apply` makes the change (sets data-theme and
// React state); `origin` is {x, y} in viewport pixels, defaulting to
// the centre of the screen (e.g. from the search's "Modo oscuro").
//
// How: the View Transitions API snapshots the page before and after
// `apply`, then we grow a circular clip-path on the "after" snapshot
// from the origin to the farthest corner -- one composited animation,
// no reflow. Without the API (older iOS), or with reduced motion, it
// falls back to a soft fade of the page's opacity.
export function themeWipe(apply, origin) {
  // Classic view: the switch works as it always did, instantly.
  if (!customMotion()) { apply(); return }

  const reduced = reducedMotion()
  if (!document.startViewTransition || reduced) { fadeSwap(apply, reduced); return }

  const x = origin?.x ?? window.innerWidth / 2
  const y = origin?.y ?? window.innerHeight / 2
  // Radius that reaches the farthest corner, so the circle covers the screen.
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))

  const root = document.documentElement
  root.classList.add('theme-wipe')
  // flushSync: React must commit inside the callback, because the API
  // snapshots the DOM as it is when the callback returns.
  const t = document.startViewTransition(() => flushSync(apply))
  t.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 550, easing: 'cubic-bezier(.32,.72,0,1)', pseudoElement: '::view-transition-new(root)' }
    )
  }).catch(() => {})
  t.finished.finally(() => root.classList.remove('theme-wipe'))
}

// Fallback: fade the app out a touch, swap, fade back in (opacity only).
function fadeSwap(apply, reduced) {
  const app = document.getElementById('root') || document.body
  const out = app.animate([{ opacity: 1 }, { opacity: reduced ? 0.6 : 0.35 }], { duration: reduced ? 80 : 120, easing: 'ease-in', fill: 'forwards' })
  out.finished.then(() => {
    flushSync(apply)
    app.animate([{ opacity: reduced ? 0.6 : 0.35 }, { opacity: 1 }], { duration: reduced ? 120 : 220, easing: 'ease-out' })
    out.cancel()
  }).catch(() => apply())
}

// The centre of an element, as a wipe origin (keyboard or search
// triggers have no pointer position).
export const centreOf = (el) => {
  if (!el) return undefined
  const b = el.getBoundingClientRect()
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
}
