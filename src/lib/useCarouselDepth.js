import { useEffect, useRef } from 'react'

// ── 9 · CAROUSEL DEPTH ────────────────────────────────────────
// In a horizontal carousel the centred card is sharp and full size;
// the ones to the sides shrink to 92 %, fade and blur, in step with the
// scroll (not on a timer). Each card gets --t: 0 when centred, 1 one
// card away or more; vp1.css → CAROUSEL DEPTH turns it into
//   transform: scale(1 - .08·t)   opacity: 1 - .45·t
// and fades in a blur veil (a backdrop-filter layer whose opacity is
// --t, so the blur itself never animates). Updates are batched into
// one requestAnimationFrame per frame from a passive scroll listener.
// Does nothing while the row isn't scrollable (e.g. on a wide screen,
// where the cards sit in a normal grid).
export default function useCarouselDepth(enabled) {
  const ref = useRef(null)

  useEffect(() => {
    const box = ref.current
    if (!enabled || !box) return undefined
    let raf = 0
    const update = () => {
      raf = 0
      const cards = [...box.children].filter(c => !c.classList.contains('vx-ghost'))
      if (box.scrollWidth <= box.clientWidth + 1) { cards.forEach(c => c.style.removeProperty('--t')); return }
      const mid = box.getBoundingClientRect().left + box.clientWidth / 2
      cards.forEach(c => {
        const r = c.getBoundingClientRect()
        const t = Math.min(1, Math.abs(r.left + r.width / 2 - mid) / (r.width || 1))
        c.style.setProperty('--t', t.toFixed(3))
      })
    }
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    box.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    // New or removed cards (a goal added or deleted) re-measure too.
    const mo = new MutationObserver(schedule)
    mo.observe(box, { childList: true })
    return () => {
      box.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      mo.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [enabled])

  return ref
}
