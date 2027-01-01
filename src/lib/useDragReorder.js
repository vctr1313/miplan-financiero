import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { haptic } from './ui'
import { customMotion, reducedMotion, SPRING } from './transitions'

// ── 4 · DRAG LIFT ─────────────────────────────────────────────
// Reorder a grid of cards by holding one and dragging it.
//  * Lift: hold ~0.3 s on touch (or start dragging with a mouse). The
//    card scales to 1.03 and a shadow grows beneath it.
//  * Drag: the card follows the finger; the others slide out of the
//    way into the gap it would leave.
//  * Drop: the card springs into its new place, then the new order is
//    saved with `onReorder(ids)`.
//
// Scrolling is never blocked: until the card lifts, any movement is a
// normal scroll and cancels the hold; only once lifted are touchmove
// events held back (a non-passive listener, active only then).
// Only transform and opacity animate. The shadow is its own element
// (the cards clip their overflow), and only its opacity changes.
//
// Usage: const drag = useDragReorder({ enabled, onReorder })
//   <div ref={drag.containerRef}> {items.map(i => <Card {...drag.itemProps(i.id)} />)}
export default function useDragReorder({ enabled = true, onReorder, holdMs = 320 }) {
  const containerRef = useRef(null)
  const st = useRef(null)
  const swallowClick = useRef(false)

  // Hold back touch scrolling only while a card is lifted.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return undefined
    const block = (e) => { if (st.current?.lifted) e.preventDefault() }
    el.addEventListener('touchmove', block, { passive: false })
    return () => el.removeEventListener('touchmove', block)
  }, [])

  // Where each card would go if the lifted one were dropped at `to`.
  const order = (s) => {
    const rest = s.els.filter(e => e !== s.el)
    rest.splice(s.to, 0, s.el)
    return rest
  }

  // The other cards slide into their would-be places (CSS transition
  // on .vx-shift does the easing).
  const shiftOthers = (s) => {
    order(s).forEach((e, j) => {
      if (e === s.el) return
      const i = s.els.indexOf(e)
      const a = s.slots[i], b = s.slots[j]
      e.style.transform = i === j ? '' : `translate(${b.left - a.left}px, ${b.top - a.top}px)`
    })
  }

  const place = (s, x, y) => {
    const dx = x - s.x0, dy = y - s.y0
    const t = `translate(${dx}px, ${dy}px) scale(1.03)`
    s.el.style.transform = t
    s.shadow.style.transform = t
    // The nearest slot to the card's centre is where it would land.
    const r = s.slots[s.from]
    const cx = r.left + r.width / 2 + dx, cy = r.top + r.height / 2 + dy
    let best = s.to, bd = Infinity
    s.slots.forEach((sl, i) => {
      const d = Math.hypot(sl.left + sl.width / 2 - cx, sl.top + sl.height / 2 - cy)
      if (d < bd) { bd = d; best = i }
    })
    if (best !== s.to) { s.to = best; haptic('light'); shiftOthers(s) }
  }

  const lift = (s) => {
    const box = containerRef.current
    s.lifted = true
    s.els = [...box.querySelectorAll('[data-reorder-id]')]
    s.slots = s.els.map(e => e.getBoundingClientRect())
    s.from = s.to = s.els.indexOf(s.el)
    // The shadow: a blank card-shaped layer under the lifted card.
    const sh = document.createElement('div')
    sh.className = 'vx-lift-shadow'
    Object.assign(sh.style, {
      left: `${s.el.offsetLeft}px`, top: `${s.el.offsetTop}px`,
      width: `${s.el.offsetWidth}px`, height: `${s.el.offsetHeight}px`,
      borderRadius: getComputedStyle(s.el).borderRadius,
    })
    box.appendChild(sh)
    s.shadow = sh
    requestAnimationFrame(() => sh.classList.add('on'))
    s.el.classList.add('vx-lifted')
    s.els.forEach(e => { if (e !== s.el) e.classList.add('vx-shift') })
    try { s.el.setPointerCapture(s.pointerId) } catch {}
    haptic('select')
    place(s, s.x, s.y)
  }

  const drop = (s) => {
    const final = order(s)
    const a = s.slots[s.from], b = s.slots[s.to]
    const to = `translate(${b.left - a.left}px, ${b.top - a.top}px)`
    const finish = () => {
      // Save the order; React moves the nodes to their new places, so
      // the offsets (and the helper classes) go in the same frame.
      flushSync(() => onReorder(final.map(e => e.dataset.reorderId)))
      s.els.forEach(e => { e.classList.remove('vx-lifted', 'vx-shift'); e.style.transform = '' })
      s.shadow.remove()
    }
    if (reducedMotion()) { finish(); return }
    const from = s.el.style.transform
    s.shadow.classList.remove('on')
    s.el.style.transform = `${to} scale(1)`
    s.shadow.style.transform = `${to} scale(1)`
    const anim = s.el.animate([{ transform: from }, { transform: `${to} scale(1)` }], { duration: 420, easing: SPRING })
    s.shadow.animate([{ transform: from }, { transform: `${to} scale(1)` }], { duration: 420, easing: SPRING })
    anim.onfinish = finish
    anim.oncancel = finish
  }

  const itemProps = (id) => ({
    'data-reorder-id': id,
    onPointerDown: (e) => {
      if (!enabled || !customMotion() || e.button > 0) return
      const s = { el: e.currentTarget, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, lifted: false, mouse: e.pointerType === 'mouse' }
      st.current = s
      if (!s.mouse) s.timer = setTimeout(() => { if (st.current === s) lift(s) }, holdMs)
    },
    onPointerMove: (e) => {
      const s = st.current
      if (!s || s.pointerId !== e.pointerId) return
      s.x = e.clientX; s.y = e.clientY
      if (!s.lifted) {
        const far = Math.hypot(e.clientX - s.x0, e.clientY - s.y0) > 8
        if (!far) return
        // Moved before the hold: that's a scroll (touch) or a drag (mouse).
        if (s.mouse) lift(s)
        else { clearTimeout(s.timer); st.current = null }
        return
      }
      place(s, e.clientX, e.clientY)
    },
    onPointerUp: () => {
      const s = st.current
      st.current = null
      if (!s) return
      clearTimeout(s.timer)
      if (s.lifted) { swallowClick.current = true; drop(s) }
    },
    onPointerCancel: () => {
      const s = st.current
      st.current = null
      if (!s) return
      clearTimeout(s.timer)
      if (s.lifted) drop(s)
    },
    // The tap that ends a drag must not also open the card.
    onClickCapture: (e) => {
      if (swallowClick.current) { swallowClick.current = false; e.preventDefault(); e.stopPropagation() }
    },
    onContextMenu: (e) => { if (enabled && customMotion()) e.preventDefault() },
  })

  return { containerRef, itemProps }
}

// The saved order lives on this device (like the theme), as a list of
// ids; new items keep their usual place after the ordered ones.
export const loadOrder = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || [] } catch { return [] }
}
export const saveOrder = (key, ids) => {
  try { localStorage.setItem(key, JSON.stringify(ids)) } catch {}
}
export const applyOrder = (list, ids) => {
  const rank = new Map(ids.map((id, i) => [String(id), i]))
  return list
    .map((item, i) => ({ item, i, r: rank.has(String(item.id)) ? rank.get(String(item.id)) : Infinity }))
    .sort((a, b) => (a.r - b.r) || (a.i - b.i))
    .map(x => x.item)
}
