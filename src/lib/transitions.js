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

// Shared curves (the same ones as --ease, --spring and --ease-out in CSS).
export const EASE = 'cubic-bezier(.32,.72,0,1)'
export const SPRING = 'cubic-bezier(.34,1.56,.64,1)'
export const EASE_OUT = 'cubic-bezier(.22,1,.36,1)'

// iOS-style elastic resistance: past a limit, every extra pixel of
// finger travel moves the thing less, and it never stops dead.
// `over` = pixels past the limit, `dim` = size that sets the stiffness.
export const rubber = (over, dim) => (1 - 1 / ((over * 0.55) / dim + 1)) * dim

// ── 10 · DELETE COLLAPSE ───────────────────────────────────────
// Removes items from a list with a 300 ms collapse instead of a cut.
// `els` are the DOM nodes about to go; `commit` removes them from the
// state (sync, or async like "delete, then refresh").
//
// Only transform and opacity move: a copy ("ghost") of each item sits
// where it was and fades and shrinks away, while the items after it
// slide up into the gap (FLIP: measure before, remove, measure after,
// animate the difference with `translate` so it composes with whatever
// transform they already have). No height animation, so no reflow per
// frame. The slide starts the instant React removes the nodes (a
// MutationObserver catches that before the next paint), so a slow
// network commit never shows a jump.
export function collapseRemove(els, commit) {
  const rows = (els || []).filter(el => el && el.isConnected)
  if (!customMotion() || reducedMotion() || !rows.length) return commit()

  const parents = [...new Set(rows.map(r => r.parentElement))]
  const others = parents.flatMap(p => [...p.children]).filter(c => !rows.includes(c) && !c.classList.contains('vx-ghost'))
  const before = new Map(others.map(o => [o, o.getBoundingClientRect()]))

  // The ghosts: same node, same place, inert, fading out.
  const ghosts = rows.map(r => {
    const g = r.cloneNode(true)
    g.classList.add('vx-ghost')
    g.setAttribute('aria-hidden', 'true')
    Object.assign(g.style, {
      position: 'absolute', left: `${r.offsetLeft}px`, top: `${r.offsetTop}px`,
      width: `${r.offsetWidth}px`, height: `${r.offsetHeight}px`, margin: '0',
    })
    r.parentElement.appendChild(g)
    r.style.visibility = 'hidden' // the real one hides until React takes it out
    const a = g.animate(
      [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }],
      { duration: 300, easing: EASE_OUT, fill: 'forwards' }
    )
    a.onfinish = () => g.remove()
    return g
  })

  // The rest slide from where they were to where they are now.
  const slide = () => {
    parents.forEach(p => [...p.children].forEach(c => {
      if (c.classList.contains('vx-ghost')) return
      const a = before.get(c)
      if (!a) { c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: EASE_OUT }); return }
      const b = c.getBoundingClientRect()
      const dx = a.left - b.left, dy = a.top - b.top
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return
      c.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { duration: 300, easing: EASE_OUT })
    }))
  }
  const mo = new MutationObserver(() => {
    if (rows.every(r => !r.isConnected)) { mo.disconnect(); clearTimeout(safety); slide() }
  })
  parents.forEach(p => mo.observe(p, { childList: true }))

  // If the removal never happens (an error, an undo), put things back.
  const undo = () => {
    mo.disconnect()
    ghosts.forEach(g => g.remove())
    rows.forEach(r => { r.style.visibility = '' })
  }
  const safety = setTimeout(undo, 10000)

  let result
  try { result = flushSync(commit) } catch (err) { clearTimeout(safety); undo(); throw err }
  if (result && typeof result.then === 'function') {
    return result.catch(err => { clearTimeout(safety); undo(); throw err })
  }
  return result
}
