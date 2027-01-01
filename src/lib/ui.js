import { useEffect, useState } from 'react'

// ── THEME ─────────────────────────────────────────────────────
// Stored in localStorage rather than the profile, because the theme
// has to be applied before React (and therefore before the profile
// request) has run at all -- see the inline script in index.html.
// 'light' | 'dark' | null, where null means "follow the system".
const THEME_KEY = 'fp_theme'

const systemPrefersDark = () =>
  window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false

export const getStoredTheme = () => {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch { return null }
}

export const isDarkActive = () =>
  document.documentElement.getAttribute('data-theme') === 'dark'

export const applyTheme = (theme) => {
  const dark = theme ? theme === 'dark' : systemPrefersDark()
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  // Keep the browser/OS chrome (status bar, tab strip) in step with
  // the app instead of leaving a light bar above a dark page.
  document.querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#000000' : '#f5f5f7')
  try {
    if (theme) localStorage.setItem(THEME_KEY, theme)
    else localStorage.removeItem(THEME_KEY)
  } catch { /* private mode: the theme just won't persist */ }
  return dark
}

// Follows the OS while the user hasn't made an explicit choice, so
// the app flips with the system's own light/dark schedule.
export function useSystemThemeSync(onChange) {
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return
    const handler = () => {
      if (getStoredTheme()) return
      document.documentElement.setAttribute('data-theme', mq.matches ? 'dark' : 'light')
      onChange?.(mq.matches)
    }
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [onChange])
}

// Only autofocus a field on pointer devices. On a phone, autofocus
// pops the on-screen keyboard the instant a dialog opens, which
// covers a bottom-anchored sheet before the user has even read it --
// and on iOS the keyboard doesn't shrink the layout viewport, so the
// sheet ends up behind it.
export const autoFocusOnPointer = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(hover: hover) and (pointer: fine)').matches

// Publishes the height of the on-screen keyboard as `--kb` on <html>,
// so CSS can lift dialogs above it and cap their height.
//
// Needed because iOS Safari doesn't resize the layout viewport when
// the keyboard opens -- it only shrinks the VISUAL viewport, so a
// `position: fixed` sheet stays pinned to the (now hidden) bottom of
// the page. Android Chrome does resize the layout viewport, in which
// case window.innerHeight shrinks along with it and this correctly
// measures ~0, leaving the layout untouched.
export function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return

    const root = document.documentElement
    const update = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      // Ignore a couple of stray pixels from rounding/toolbars so the
      // layout doesn't twitch when no keyboard is actually open.
      root.style.setProperty('--kb', inset > 24 ? `${Math.round(inset)}px` : '0px')
    }

    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      root.style.removeProperty('--kb')
    }
  }, [])
}

// ── HAPTICS ───────────────────────────────────────────────────
// Short vibrations on Android (the Vibration API). iPhone doesn't
// expose it to web apps, so there this is silently a no-op.
const HAPTICS = {
  light: 8,
  select: 12,
  success: [12, 60, 18],
  warning: [22, 70, 22],
  error: [30, 50, 30, 50, 30],
}
export function haptic(kind = 'light') {
  try { navigator.vibrate?.(HAPTICS[kind] ?? HAPTICS.light) } catch { /* not allowed here */ }
}

// ── TEXT SIZE ─────────────────────────────────────────────────
// 'm' (default) | 'l' | 'xl'. Applied as data-textsize on <html>, which
// scales the whole interface (see global.css), and set before first
// paint by the inline script in index.html -- same as the theme.
const TEXT_KEY = 'fp_textsize'
export const TEXT_SIZES = [
  { id: 'm', label: 'Normal' },
  { id: 'l', label: 'Grande' },
  { id: 'xl', label: 'Muy grande' },
]
export const getTextSize = () => {
  try { return localStorage.getItem(TEXT_KEY) || 'm' } catch { return 'm' }
}
export const applyTextSize = (size) => {
  document.documentElement.setAttribute('data-textsize', size)
  try {
    if (size === 'm') localStorage.removeItem(TEXT_KEY)
    else localStorage.setItem(TEXT_KEY, size)
  } catch { /* private mode */ }
}

// Live boolean for a CSS media query, e.g. useMediaQuery('(min-width: 1100px)').
export function useMediaQuery(query) {
  const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches
  const [matches, setMatches] = useState(get)
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq) return
    const onChange = () => setMatches(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [query])
  return matches
}

// Width of an element, kept current as it resizes -- for charts drawn
// at their real pixel size, so their text never gets scaled down.
export function useElementWidth() {
  const [el, setEl] = useState(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    if (!('ResizeObserver' in window)) return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [setEl, width]
}

// ── ACCENT COLOUR & OLED BLACK ────────────────────────────────
// Per-device looks, set as data-accent / data-oled on <html> (before
// first paint, by index.html) -- global.css re-derives every accent
// token from the chosen colour.
export const ACCENTS = [
  { id: 'blue', label: 'Azul', color: '#007aff' },
  { id: 'indigo', label: 'Índigo', color: '#5856d6' },
  { id: 'purple', label: 'Morado', color: '#af52de' },
  { id: 'pink', label: 'Rosa', color: '#ff2d55' },
  { id: 'orange', label: 'Naranja', color: '#ff9500' },
  { id: 'green', label: 'Verde', color: '#34c759' },
  { id: 'teal', label: 'Turquesa', color: '#30b0c7' },
  { id: 'graphite', label: 'Grafito', color: '#8e8e93' },
]
const pref = (key, fallback) => { try { return localStorage.getItem(key) || fallback } catch { return fallback } }
const setPref = (key, value, isDefault) => {
  try { if (isDefault) localStorage.removeItem(key); else localStorage.setItem(key, value) } catch { /* private mode */ }
}
export const getAccent = () => pref('fp_accent', 'blue')
export const applyAccent = (id) => {
  if (id === 'blue') document.documentElement.removeAttribute('data-accent')
  else document.documentElement.setAttribute('data-accent', id)
  setPref('fp_accent', id, id === 'blue')
}
// ── STYLE (SKIN) ──────────────────────────────────────────────
// "Clásico" is the default look (no attribute); Claymorphism sets
// data-skin="clay" and src/styles/clay.css takes over. Its rounded
// font, Nunito, is only fetched when the skin is on.
export const SKINS = [
  { id: 'classic', label: 'Clásico' },
  { id: 'clay', label: 'Claymorphism' },
]
export const getSkin = () => (pref('fp_skin', 'classic') === 'clay' ? 'clay' : 'classic')
export const loadClayFont = () => {
  if (document.getElementById('clay-font')) return
  const link = document.createElement('link')
  link.id = 'clay-font'
  link.rel = 'stylesheet'
  link.href = 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap'
  document.head.appendChild(link)
}
export const applySkin = (id) => {
  if (id === 'clay') {
    loadClayFont()
    document.documentElement.setAttribute('data-skin', 'clay')
  } else {
    document.documentElement.removeAttribute('data-skin')
  }
  setPref('fp_skin', 'clay', id !== 'clay')
}

// ── HOME VIEW ─────────────────────────────────────────────────
// Which Resumen to show: the classic one, or "Vista personalizada 1"
// (src/pages/VistaPersonalizada1.jsx: one big figure, Liquid Glass,
// capsule tab bar). Presentation only -- both read the same data.
// data-view on <html> lets CSS and the layout follow it; components
// that switch on it subscribe with useView().
export const VIEWS = [
  { id: 'classic', label: 'Clásica' },
  { id: 'custom1', label: 'Vista personalizada 1' },
]
export const getView = () => (pref('fp_view', 'classic') === 'custom1' ? 'custom1' : 'classic')
export const applyView = (id) => {
  if (id === 'custom1') document.documentElement.setAttribute('data-view', 'custom1')
  else document.documentElement.removeAttribute('data-view')
  setPref('fp_view', 'custom1', id !== 'custom1')
  window.dispatchEvent(new Event('fp-view'))
}
export const useView = () => {
  const [view, setView] = useState(getView)
  useEffect(() => {
    const on = () => setView(getView())
    window.addEventListener('fp-view', on)
    return () => window.removeEventListener('fp-view', on)
  }, [])
  return view
}

export const getOled = () => pref('fp_oled', '') === '1'
export const applyOled = (on) => {
  if (on) document.documentElement.setAttribute('data-oled', '')
  else document.documentElement.removeAttribute('data-oled')
  setPref('fp_oled', '1', !on)
}
