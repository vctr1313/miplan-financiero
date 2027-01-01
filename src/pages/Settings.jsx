import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../App'
import { updateProfile, addFixedExpense, deleteFixedExpense, linkPartner, unlinkPartner } from '../lib/supabase'
import { fmt, fixedTotal, fixedPct } from '../lib/finance'
import PushSettingsCard from '../components/PushSettingsCard'
import IconPicker from '../components/IconPicker'
import { buildBackup, downloadBackup } from '../lib/backup'
import { confirmDialog } from '../lib/dialog'
import { haptic, TEXT_SIZES, getTextSize, applyTextSize, ACCENTS, getAccent, applyAccent, getOled, applyOled, SKINS, getSkin, applySkin, VIEWS, getView, applyView } from '../lib/ui'

export default function Settings() {
  const { profile, setProfile, categories, fixedExpenses, partnerSummary, refresh, transactions, houseGoal, savingGoals, pctHistory, shared } = useApp()
  const [backupDone, setBackupDone] = useState(false)
  const navigate = useNavigate()

  const handleBackup = () => {
    downloadBackup(buildBackup({ profile, categories, transactions, fixedExpenses, houseGoal, savingGoals, pctHistory, shared }))
    setBackupDone(true)
    setTimeout(() => setBackupDone(false), 2500)
  }
  const [salary, setSalary] = useState(profile?.salary || '')
  const [name, setName] = useState(profile?.name || '')
  const [birthYear, setBirthYear] = useState(profile?.birth_year || '')
  const [saved, setSaved] = useState(false)
  const [textSize, setTextSize] = useState(getTextSize)
  const pickTextSize = (id) => { haptic('select'); applyTextSize(id); setTextSize(id) }
  const [accent, setAccent] = useState(getAccent)
  const pickAccent = (id) => { haptic('select'); applyAccent(id); setAccent(id) }
  const [oled, setOled] = useState(getOled)
  const [skin, setSkin] = useState(getSkin)
  const pickSkin = (id) => { haptic('select'); applySkin(id); setSkin(id) }
  const [view, setView] = useState(getView)
  const pickView = (id) => { haptic('select'); applyView(id); setView(id) }
  const toggleOled = () => { haptic('select'); applyOled(!oled); setOled(!oled) }
  const [savingProfile, setSavingProfile] = useState(false)

  // Fixed expense form
  const [fxName, setFxName] = useState('')
  const [fxAmount, setFxAmount] = useState('')
  const [fxIcon, setFxIcon] = useState('')
  const [fxCat, setFxCat] = useState('')

  // API key
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('fp_apikey') || '')
  const [showKey, setShowKey] = useState(false)

  // Link partner (read-only summary, no shared data)
  const [joinCode, setJoinCode] = useState('')
  const [joinError, setJoinError] = useState('')
  const [joinLoading, setJoinLoading] = useState(false)
  const [showJoinForm, setShowJoinForm] = useState(false)
  const [unlinking, setUnlinking] = useState(false)

  const handleLinkPartner = async (e) => {
    e.preventDefault()
    setJoinError('')
    if (!joinCode.trim()) return
    setJoinLoading(true)
    try {
      await linkPartner(joinCode)
      await refresh()
      setJoinCode('')
      setShowJoinForm(false)
    } catch (err) {
      setJoinError(err.message)
    } finally {
      setJoinLoading(false)
    }
  }

  const handleUnlinkPartner = async () => {
    const ok = await confirmDialog({
      icon: 'fa-link-slash', destructive: true, confirmText: 'Desvincular',
      title: '¿Desvincular a tu pareja?',
      message: 'Dejaréis de ver el resumen del otro y los gastos compartidos.',
    })
    if (!ok) return
    setUnlinking(true)
    try {
      await unlinkPartner()
      await refresh()
    } finally {
      setUnlinking(false)
    }
  }

  const handleSaveProfile = async () => {
    setSavingProfile(true)
    try {
      const updated = await updateProfile(profile.id, {
        salary: parseFloat(salary) || 0,
        name: name.trim(),
        birth_year: parseInt(birthYear) || null
      })
      setProfile(updated)
      haptic('success')
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } finally {
      setSavingProfile(false)
    }
  }

  const handleApiKeyChange = (val) => {
    setApiKey(val)
    if (val.trim()) localStorage.setItem('fp_apikey', val.trim())
    else localStorage.removeItem('fp_apikey')
  }

  const handleAddFixed = async (e) => {
    e.preventDefault()
    if (!fxName.trim() || !fxAmount) return
    await addFixedExpense({
      name: fxName.trim(),
      amount: parseFloat(fxAmount),
      icon: fxIcon.trim() || '📌',
      category_id: fxCat || null
    })
    await refresh()
    setFxName(''); setFxAmount(''); setFxIcon(''); setFxCat('')
  }

  const handleDeleteFixed = async (id) => {
    const fx = fixedExpenses.find(f => f.id === id)
    const ok = await confirmDialog({
      icon: 'fa-trash', destructive: true, confirmText: 'Eliminar',
      title: `¿Eliminar${fx ? ` "${fx.name}"` : ' este gasto fijo'}?`,
      message: 'Dejará de contar en tus gastos fijos mensuales.',
    })
    if (!ok) return
    await deleteFixedExpense(id)
    refresh()
  }

  const fxTotal = fixedTotal(fixedExpenses)
  const fxPct = fixedPct(fixedExpenses, profile?.salary || 0)

  return (
    <div>
      <div className="page-header"><h2>Ajustes</h2><p>Tu información, pareja vinculada y configuración</p></div>

      <div className="grid-2 mb-4">
        <div className="card">
          <div className="section-header"><h3>Tu información</h3></div>
          <div className="form-group">
            <label>Sueldo neto mensual (€)</label>
            <input className="form-control" type="number" value={salary} onChange={e => setSalary(e.target.value)} placeholder="1800" />
            <div className="form-hint">Privado — solo tu pareja vinculada puede ver tu sueldo, dentro de su resumen.</div>
          </div>
          <div className="form-group">
            <label>Nombre</label>
            <input className="form-control" value={name} onChange={e => setName(e.target.value)} placeholder="María" />
          </div>
          <div className="form-group">
            <label>Año de nacimiento</label>
            <input className="form-control" type="number" value={birthYear} onChange={e => setBirthYear(e.target.value)} placeholder="2000" />
          </div>
          <button className={`btn btn-primary w-full ${savingProfile ? 'is-busy' : saved ? 'is-done' : ''}`} onClick={handleSaveProfile}>
            <i className={`fa ${saved ? 'fa-check' : 'fa-floppy-disk'}`} /> {saved ? 'Guardado' : 'Guardar'}
          </button>
        </div>

        <div className="card">
          <div className="section-header"><h3>👫 Pareja vinculada</h3></div>
          <p className="text-xs text-muted mb-3">
            Vincula tu cuenta con la de tu pareja para ver un resumen de su estado (sueldo, % de presupuesto gastado, total ahorrado). Cada uno sigue gestionando sus propios movimientos y categorías por separado.
          </p>

          {profile?.partner_id ? (
            <>
              <div className="flex items-center justify-between mb-2" style={{ padding: '8px 0' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{partnerSummary?.partner_name || 'Tu pareja'}</div>
                  <div className="text-xs text-muted">Vinculada · resumen de solo lectura</div>
                </div>
                <span className="text-muted">{partnerSummary?.partner_salary ? fmt(partnerSummary.partner_salary) : '—'}</span>
              </div>
              {partnerSummary && (
                <div className="grid-2 mb-3" style={{ gap: 8 }}>
                  <div className="stat-card" style={{ padding: '9px 12px' }}>
                    <div className="label">% presupuesto gastado</div>
                    <div className="value" style={{ fontSize: 16 }}>
                      {partnerSummary.budget_total > 0 ? Math.round(partnerSummary.cycle_expenses / partnerSummary.budget_total * 100) + '%' : '—'}
                    </div>
                  </div>
                  <div className="stat-card" style={{ padding: '9px 12px' }}>
                    <div className="label">Total ahorrado</div>
                    <div className="value" style={{ fontSize: 16 }}>
                      {fmt((partnerSummary.house_saved || 0) + (partnerSummary.saving_goals_total || 0))}
                    </div>
                  </div>
                </div>
              )}
              <button className="btn btn-ghost btn-sm" onClick={handleUnlinkPartner} disabled={unlinking}>
                <i className="fa fa-link-slash" /> {unlinking ? 'Desvinculando…' : 'Desvincular'}
              </button>
            </>
          ) : (
            <>
              <div className="form-group">
                <label>Tu código de invitación</label>
                <div className="flex gap-2">
                  <input
                    className="form-control" readOnly value={profile?.households?.invite_code || ''}
                    style={{ fontFamily: 'monospace', fontWeight: 600 }}
                  />
                  <button
                    className="btn btn-ghost btn-icon"
                    onClick={() => navigator.clipboard?.writeText(profile?.households?.invite_code || '')}
                  >
                    <i className="fa fa-copy" />
                  </button>
                </div>
              </div>
              <div className="form-hint mb-2">Comparte este código con tu pareja para que lo pegue desde su cuenta.</div>
              <hr className="divider" />
              {!showJoinForm ? (
                <button className="btn btn-ghost btn-sm" onClick={() => setShowJoinForm(true)}>
                  <i className="fa fa-user-group" /> Vincular pareja
                </button>
              ) : (
                <form onSubmit={handleLinkPartner}>
                  <div className="alert alert-info">
                    <i className="fa fa-circle-info" />
                    <div>Esto vincula tu cuenta con la de tu pareja. Cada uno sigue gestionando sus propios datos; solo podréis ver un resumen del otro.</div>
                  </div>
                  <div className="form-group">
                    <label>Código de invitación</label>
                    <input className="form-control" value={joinCode} onChange={e => setJoinCode(e.target.value)} placeholder="ej: a1b2c3d4" style={{ fontFamily: 'monospace' }} />
                  </div>
                  {joinError && <div className="alert alert-danger">{joinError}</div>}
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setShowJoinForm(false); setJoinError('') }}>Cancelar</button>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={joinLoading}>
                      <i className="fa fa-check" /> {joinLoading ? 'Vinculando…' : 'Vincular'}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>

      <div className="card mb-4">
        <div className="section-header"><h3>🤖 API Key de IA</h3></div>
        <p className="text-xs text-muted mb-3">
          Necesaria para respuestas instantáneas del consejero IA. Se guarda solo en este navegador, no en la base de datos.
        </p>
        <div className="form-group">
          <label>API Key de Anthropic</label>
          <div className="flex gap-2">
            <input
              className="form-control" type={showKey ? 'text' : 'password'}
              value={apiKey} onChange={e => handleApiKeyChange(e.target.value)}
              placeholder="sk-ant-api03-…" style={{ fontFamily: 'monospace', fontSize: 12 }}
            />
            <button className="btn btn-ghost btn-icon" onClick={() => setShowKey(s => !s)}>
              <i className={`fa ${showKey ? 'fa-eye-slash' : 'fa-eye'}`} />
            </button>
          </div>
          <div className="text-xs mt-1" style={{ color: apiKey?.startsWith('sk-ant') ? 'var(--e5)' : 'var(--muted)' }}>
            {apiKey?.startsWith('sk-ant') ? '✓ API key configurada' : 'Sin API key — modo gratuito (copiar/pegar)'}
          </div>
        </div>
        <div className="alert alert-info" style={{ marginBottom: 0 }}>
          <i className="fa fa-circle-info" />
          <div>
            Consigue tu clave en{' '}
            <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--i6)', fontWeight: 500 }}>
              console.anthropic.com/settings/keys
            </a>
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <div className="section-header"><h3><i className="fa fa-box-archive" style={{ color: 'var(--i5)', marginRight: 8 }} />Copia de seguridad</h3></div>
        <p className="text-xs text-muted mb-3">
          Descarga en un archivo todo lo que tienes en la app: movimientos, categorías y su historial de porcentajes,
          gastos fijos, botes, metas y la meta de la casa. Guárdalo donde quieras; es tuyo.
        </p>
        <div className="flex items-center gap-3" style={{ flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={handleBackup}>
            <i className={`fa ${backupDone ? 'fa-check' : 'fa-download'}`} /> {backupDone ? 'Descargada' : 'Descargar copia (.json)'}
          </button>
          <span className="text-xs text-muted">{transactions.length} movimientos · {categories.length} categorías</span>
        </div>
      </div>

      <div className="card mb-4">
        <div className="section-header"><h3><i className="fa fa-font" style={{ color: 'var(--i5)', marginRight: 8 }} />Apariencia</h3></div>
        <label className="text-sm font-medium" id="skin-label">Estilo</label>
        <div className="skin-row mt-2" role="radiogroup" aria-labelledby="skin-label">
          {SKINS.map(k => (
            <button key={k.id} type="button" role="radio" aria-checked={skin === k.id}
              className={`skin-option ${skin === k.id ? 'on' : ''}`} onClick={() => pickSkin(k.id)}>
              <span className={`skin-preview skin-preview-${k.id}`} aria-hidden="true"><i /><i /><i /></span>
              <span className="skin-name">{k.label}</span>
              {skin === k.id && <i className="fa fa-circle-check skin-check" aria-hidden="true" />}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted mt-2 mb-3">Cambia el aspecto de toda la app. Solo en este dispositivo.</p>

        <label className="text-sm font-medium" style={{ display: 'block' }} id="view-label">Vista del Resumen</label>
        <div className="skin-row mt-2" role="radiogroup" aria-labelledby="view-label">
          {VIEWS.map(v => (
            <button key={v.id} type="button" role="radio" aria-checked={view === v.id}
              className={`skin-option ${view === v.id ? 'on' : ''}`} onClick={() => pickView(v.id)}>
              <span className={`skin-preview view-preview-${v.id}`} aria-hidden="true"><i /><i /><i /></span>
              <span className="skin-name">{v.label}</span>
              {view === v.id && <i className="fa fa-circle-check skin-check" aria-hidden="true" />}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted mt-2 mb-3">La vista personalizada cambia el Resumen y la barra inferior. Tus datos son los mismos.</p>

        <label className="text-sm font-medium" style={{ display: 'block' }} id="textsize-label">Tamaño del texto</label>
        <div className="tabs mt-2" role="radiogroup" aria-labelledby="textsize-label">
          {TEXT_SIZES.map(t => (
            <button key={t.id} type="button" role="radio" aria-checked={textSize === t.id}
              className={`tab ${textSize === t.id ? 'active' : ''}`} onClick={() => pickTextSize(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted mt-2">Agranda toda la app, botones incluidos. Solo en este dispositivo.</p>

        <label className="text-sm font-medium mt-3" style={{ display: 'block' }} id="accent-label">Color de acento</label>
        <div className="accent-row mt-2" role="radiogroup" aria-labelledby="accent-label">
          {/* With Claymorphism the default accent is lavender, not blue. */}
          {ACCENTS.map(acc => (skin === 'clay' && acc.id === 'blue' ? { ...acc, label: 'Lavanda', color: '#7c5cf0' } : acc)).map(a => (
            <button key={a.id} type="button" role="radio" aria-checked={accent === a.id} aria-label={a.label} title={a.label}
              className={`accent-swatch ${accent === a.id ? 'on' : ''}`} style={{ '--sw': a.color }} onClick={() => pickAccent(a.id)}>
              {accent === a.id && <i className="fa fa-check" />}
            </button>
          ))}
        </div>

        <div className="sb-row share-toggle push-toggle mt-3" onClick={toggleOled} role="switch" aria-checked={oled} tabIndex={0}
          onKeyDown={e => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), toggleOled())}>
          <span className="sb-label"><i className="fa fa-circle-half-stroke" /> Negro puro (OLED) en modo oscuro</span>
          <div className={`switch ${oled ? 'on' : ''}`}><div className="switch-knob" /></div>
        </div>
        <p className="text-xs text-muted mt-2">Fondo totalmente negro: gasta menos batería en pantallas OLED.</p>
      </div>

      <PushSettingsCard />

      <button type="button" className="card mb-4 tappable sc-link" onClick={() => navigate('/shortcuts')}>
        <span className="sc-guide-icon"><i className="fa fa-wand-magic-sparkles" /></span>
        <span className="sc-guide-text">
          <strong>Atajos de iPhone</strong>
          <small>Apunta gastos al pagar con Apple Pay, con toque trasero o con Siri</small>
        </span>
        <i className="fa fa-chevron-right text-muted" />
      </button>

      <div className="grid-2 mb-4">
        <div className="card">
          <div className="section-header"><h3>Añadir gasto fijo</h3></div>
          <form onSubmit={handleAddFixed}>
            <div className="form-group">
              <label>Nombre</label>
              <input className="form-control" value={fxName} onChange={e => setFxName(e.target.value)} placeholder="Ej: Seguro coche, Spotify…" />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Importe mensual (€)</label>
                <input className="form-control" type="number" step="0.01" value={fxAmount} onChange={e => setFxAmount(e.target.value)} placeholder="0.00" />
              </div>
              <div className="form-group">
                <label>Icono</label>
                <IconPicker value={fxIcon} onChange={setFxIcon} />
              </div>
            </div>
            <div className="form-group">
              <label>Categoría</label>
              <select className="form-control" value={fxCat} onChange={e => setFxCat(e.target.value)}>
                <option value="">Sin categoría</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
              </select>
            </div>
            <button type="submit" className="btn btn-primary w-full"><i className="fa fa-plus" /> Añadir</button>
          </form>
        </div>

        <div className="card">
          <div className="section-header"><h3>Resumen de gastos fijos</h3></div>
          <div className="grid-3 mb-3" style={{ gap: 9 }}>
            <div className="stat-card red"><div className="label">Total/mes</div><div className="value text-red" style={{ fontSize: 19 }}>{fmt(fxTotal)}</div></div>
            <div className="stat-card amber"><div className="label">% sueldo</div><div className="value" style={{ fontSize: 19, color: fxPct > 40 ? 'var(--r5)' : fxPct > 25 ? 'var(--a5)' : 'var(--e5)' }}>{fxPct.toFixed(1)}%</div></div>
            <div className="stat-card indigo"><div className="label">Margen libre</div><div className="value" style={{ fontSize: 19 }}>{profile?.salary ? fmt(profile.salary - fxTotal) : '—'}</div></div>
          </div>
          {fixedExpenses.length === 0 ? (
            <div className="text-sm text-muted text-center" style={{ padding: 14 }}>Sin gastos fijos aún.</div>
          ) : fixedExpenses.map(f => (
            <div key={f.id} className="flex items-center gap-2" style={{ padding: '8px 0', borderBottom: '.5px solid var(--sep)' }}>
              <span style={{ fontSize: 17 }}>{f.icon}</span>
              <span style={{ flex: 1, fontSize: 13 }}>{f.name}</span>
              <span className="text-xs text-muted">{f.categories?.name}</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--r5)' }}>{fmt(f.amount)}/mes</span>
              <button onClick={() => handleDeleteFixed(f.id)} style={{ background: 'none', border: 'none', color: 'var(--g300)', cursor: 'pointer' }}>
                <i className="fa fa-xmark" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="section-header"><h3>% recomendados <span className="badge badge-indigo">Solo lectura</span></h3></div>
        <p className="text-xs text-muted mb-2">Referencia (regla 50/30/20 adaptada). Para cambiar tu distribución ve a Presupuesto.</p>
        {DEFAULT_REFERENCE.map(c => (
          <div key={c.id} className="flex items-center gap-2" style={{ padding: '7px 0', borderBottom: '.5px solid var(--sep)' }}>
            <span>{c.icon}</span>
            <span style={{ flex: 1, fontSize: 13 }}>{c.name}</span>
            <span className={`badge ${c.type === 'saving' ? 'badge-green' : c.type === 'pot' ? 'badge-amber' : 'badge-gray'}`}>{c.defPct}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const DEFAULT_REFERENCE = [
  { id: 'transport', name: 'Transporte', icon: '⛽', defPct: 8, type: 'normal' },
  { id: 'subscriptions', name: 'Suscripciones', icon: '📱', defPct: 4, type: 'normal' },
  { id: 'gym', name: 'Gimnasio', icon: '💪', defPct: 3, type: 'normal' },
  { id: 'food', name: 'Comida diaria', icon: '🛒', defPct: 12, type: 'normal' },
  { id: 'leisure', name: 'Ocio', icon: '🎉', defPct: 8, type: 'normal' },
  { id: 'clothes', name: 'Ropa', icon: '👗', defPct: 5, type: 'pot' },
  { id: 'gifts', name: 'Regalos', icon: '🎁', defPct: 4, type: 'pot' },
  { id: 'travel', name: 'Viajes', icon: '✈️', defPct: 6, type: 'pot' },
  { id: 'emergency', name: 'Imprevistos', icon: '🛡️', defPct: 5, type: 'pot' },
  { id: 'savings', name: 'Ahorro casa', icon: '🏠', defPct: 10, type: 'saving' },
  { id: 'investment', name: 'Inversión', icon: '📈', defPct: 10, type: 'saving' },
]
