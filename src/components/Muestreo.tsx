// src/components/Muestreo.tsx
'use client'

import ContentSkeleton from '@/components/ui/ContentSkeleton'
import SectionShortcuts from '@/components/ui/SectionShortcuts'
import { useState, useCallback, useMemo, useEffect } from 'react'
import { upsertMuestreo, deleteMuestreo } from '@/app/dashboard/muestreo-actions'
import { useRouter } from 'next/navigation'

// ── Types ─────────────────────────────────────────────────

type PesoUnidad = 'gramos' | 'kilogramos'

interface PezRow {
  numero: number
  peso: string
  op_izq: string
  op_der: string
}

interface EstanqueData {
  orden: number
  numero_estanque: string
  fecha: string
  grupo: string
  responsable: string
  observaciones: string
  peces: PezRow[]
}

interface MuestreoConfig {
  con_operculos: boolean
  peso_unidad: PesoUnidad
  cantidad_estanques: number
}

interface Props {
  moduleName: string
  moduleSlug: string
  date: string        // 'YYYY-MM-DD'
  userName: string
  onClose: () => void
}

// ── Helpers ───────────────────────────────────────────────

function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatDate(ds: string): string {
  if (!ds) return '—'
  const [y, m, dd] = ds.split('-')
  return `${dd}/${m}/${y}`
}

function makeEmptyPeces(n: number): PezRow[] {
  return Array.from({ length: n }, (_, i) => ({
    numero: i + 1,
    peso: '',
    op_izq: '',
    op_der: '',
  }))
}

function makeEmptyEstanque(orden: number, userName: string, date: string): EstanqueData {
  return {
    orden,
    numero_estanque: String(orden),
    fecha: date,
    grupo: '',
    responsable: userName,
    observaciones: '',
    peces: makeEmptyPeces(200),
  }
}

function parseNum(v: string): number | null {
  if (v === '') return null
  const n = parseFloat(v)
  return isNaN(n) ? null : n
}

// ── Rehidratar desde datos de BD → estado del componente ──
// Las filas de BD tienen numero_pez + peso numérico.
// Las necesitamos como strings vacíos o con valor para los inputs.

function rehidratarEstanques(
  dbEstanques: any[],
  config: MuestreoConfig,
  userName: string,
  date: string,
): EstanqueData[] {
  return dbEstanques.map((est: any) => {
    // Construir mapa numero_pez → fila para lookup rápido
    const filaMap: Record<number, any> = {}
    for (const f of est.peces ?? []) {
      filaMap[f.numero_pez] = f
    }

    // Generar array de 200 peces, rellenando con datos de BD si existen
    const totalPeces = Math.max(config.cantidad_estanques > 0 ? 200 : 200, Object.keys(filaMap).length)
    const peces: PezRow[] = Array.from({ length: 200 }, (_, i) => {
      const num = i + 1
      const fila = filaMap[num]
      return {
        numero: num,
        peso:   fila?.peso   != null ? String(fila.peso)   : '',
        op_izq: fila?.op_izq != null ? String(fila.op_izq) : '',
        op_der: fila?.op_der != null ? String(fila.op_der) : '',
      }
    })

    return {
      orden:           est.sort_order,
      numero_estanque: est.numero_estanque ?? String(est.sort_order),
      fecha:           est.fecha ?? date,
      grupo:           est.grupo ?? '',
      responsable:     est.responsable ?? userName,
      observaciones:   est.observaciones ?? '',
      peces,
    }
  })
}

// ── Stats calculation ─────────────────────────────────────

function calcStats(estanques: EstanqueData[], config: MuestreoConfig) {
  const perEstanque = estanques.map(est => {
    const peces = est.peces.filter(p => p.peso !== '')
    const pesos = peces.map(p => parseNum(p.peso) ?? 0)
    const promPeso = pesos.length > 0 ? pesos.reduce((a, b) => a + b, 0) / pesos.length : null
    const total = peces.length

    let opIzqCount = 0
    let opDerCount = 0
    if (config.con_operculos) {
      const primeros50 = est.peces.slice(0, 50).filter(p => p.peso !== '')
      opIzqCount = primeros50.filter(p => p.op_izq !== '').length
      opDerCount = primeros50.filter(p => p.op_der !== '').length
    }

    return { numero: est.numero_estanque, total, promPeso, opIzqCount, opDerCount }
  })

  const allPeces = estanques.flatMap(e => e.peces.filter(p => p.peso !== ''))
  const allPesos = allPeces.map(p => parseNum(p.peso) ?? 0)
  const totalGlobal = allPeces.length
  const promGlobal = allPesos.length > 0 ? allPesos.reduce((a, b) => a + b, 0) / allPesos.length : null

  let opIzqGlobal = 0
  let opDerGlobal = 0
  if (config.con_operculos) {
    estanques.forEach(e => {
      const p50 = e.peces.slice(0, 50).filter(p => p.peso !== '')
      opIzqGlobal += p50.filter(p => p.op_izq !== '').length
      opDerGlobal += p50.filter(p => p.op_der !== '').length
    })
  }

  return { perEstanque, totalGlobal, promGlobal, opIzqGlobal, opDerGlobal }
}

// ── Sub-components ────────────────────────────────────────

function Toggle({ checked, onToggle, disabled }: { checked: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onToggle} disabled={disabled}
      className={`relative inline-flex h-7 w-12 flex-shrink-0 rounded-full border-2 border-transparent
        transition-colors duration-200 focus:outline-none disabled:opacity-40
        ${checked ? 'bg-aq-action' : 'bg-aq-line'}`}>
      <span className={`pointer-events-none inline-block h-6 w-6 transform rounded-full
        bg-aq-surface shadow ring-0 transition duration-200
        ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  )
}

function ConfigRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-aq-line last:border-0">
      <span className="text-[13px] text-aq-secondary font-medium">{label}</span>
      <div className="flex items-center gap-2 flex-shrink-0">{children}</div>
    </div>
  )
}

function StatBadge({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-aq-surface rounded-2xl px-4 py-3 text-center" style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
      <div className="text-[11px] text-aq-muted font-medium mb-0.5">{label}</div>
      <div className="text-[18px] font-bold text-aq-ink tabular-nums">{value}</div>
      {sub && <div className="text-[10px] text-aq-blue font-semibold mt-0.5">{sub}</div>}
    </div>
  )
}

// ── Main Component ────────────────────────────────────────

export default function Muestreo({ moduleName, moduleSlug, date, userName, onClose }: Props) {

  const [config, setConfig] = useState<MuestreoConfig>({
    con_operculos: false,
    peso_unidad: 'gramos',
    cantidad_estanques: 1,
  })
  const [configLocked, setConfigLocked] = useState(false)
  const [estanques, setEstanques] = useState<EstanqueData[]>([
    makeEmptyEstanque(1, userName, date),
  ])
  const [activeEstanque, setActiveEstanque] = useState(0)
  const [showStats,  setShowStats]  = useState(false)
  const [saving,     setSaving]     = useState(false)
  const [saveOk,     setSaveOk]     = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [sessionId,  setSessionId]  = useState<string | null>(null)
  const [loading,    setLoading]    = useState(true)
  const [showDelete, setShowDelete] = useState(false)
  const [deleteInput,setDeleteInput]= useState('')
  const [deleting,   setDeleting]   = useState(false)

  const router = useRouter()

  // ── Cargar datos existentes al montar ─────────────────

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      try {
        const res = await fetch(
          `/api/muestreo?module=${encodeURIComponent(moduleSlug)}&date=${encodeURIComponent(date)}`
        )

        if (!res.ok) {
          // Error de red o auth — arrancar con formulario vacío sin bloquear
          setLoading(false)
          return
        }

        const existing = await res.json()
        if (cancelled) return

        if (!existing) {
          // No hay sesión previa → formulario vacío
          setLoading(false)
          return
        }

        // Rehidratar configuración
        const loadedConfig: MuestreoConfig = {
          con_operculos:      existing.session.con_operculos ?? false,
          peso_unidad:        (existing.session.peso_unit as PesoUnidad) ?? 'gramos',
          cantidad_estanques: existing.session.cantidad_estanques ?? 1,
        }
        setConfig(loadedConfig)
        setConfigLocked(true)
        setSessionId(existing.session.id)

        // Rehidratar estanques con datos de BD
        if (existing.estanques && existing.estanques.length > 0) {
          const rehidratados = rehidratarEstanques(
            existing.estanques,
            loadedConfig,
            userName,
            date,
          )
          setEstanques(rehidratados)
        }
      } catch (e) {
        console.error('Error cargando muestreo:', e)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [moduleSlug, date])

  // ── Config handlers ───────────────────────────────────

  function applyConfig(newConfig: MuestreoConfig) {
    setConfig(newConfig)
    const cur = estanques.length
    const next = newConfig.cantidad_estanques
    if (next > cur) {
      const extras = Array.from({ length: next - cur }, (_, i) =>
        makeEmptyEstanque(cur + i + 1, userName, date)
      )
      setEstanques(prev => [...prev, ...extras])
    } else if (next < cur) {
      setEstanques(prev => prev.slice(0, next))
      if (activeEstanque >= next) setActiveEstanque(next - 1)
    }
  }

  function handleCantidadChange(v: string) {
    const n = Math.min(20, Math.max(1, parseInt(v) || 1))
    applyConfig({ ...config, cantidad_estanques: n })
  }

  // ── Estanque meta handlers ────────────────────────────

  function setMeta(field: keyof Omit<EstanqueData, 'peces' | 'orden'>, value: string) {
    setEstanques(prev => prev.map((e, i) =>
      i === activeEstanque ? { ...e, [field]: value } : e
    ))
  }

  // ── Pez handlers ──────────────────────────────────────

  const setPezField = useCallback((pezIdx: number, field: keyof PezRow, value: string) => {
    setEstanques(prev => prev.map((e, ei) => {
      if (ei !== activeEstanque) return e
      const peces = e.peces.map((p, pi) => pi === pezIdx ? { ...p, [field]: value } : p)
      return { ...e, peces }
    }))
  }, [activeEstanque])

  function addPez() {
    setEstanques(prev => prev.map((e, i) => {
      if (i !== activeEstanque) return e
      const next = e.peces.length + 1
      return { ...e, peces: [...e.peces, { numero: next, peso: '', op_izq: '', op_der: '' }] }
    }))
  }

  function removePez() {
    setEstanques(prev => prev.map((e, i) => {
      if (i !== activeEstanque || e.peces.length <= 1) return e
      return { ...e, peces: e.peces.slice(0, -1) }
    }))
  }

  const stats = useMemo(() => calcStats(estanques, config), [estanques, config])

  // ── Delete ────────────────────────────────────────────

  async function handleDelete() {
    if (!sessionId) return
    setDeleting(true)
    const res = await deleteMuestreo(sessionId)
    setDeleting(false)
    if (res.error) { setError(res.error); setShowDelete(false); return }
    onClose()                                                          
    router.push(`/dashboard?module=${moduleSlug}`)        
  }

  // ── Save ──────────────────────────────────────────────

  async function handleSave() {
    setSaving(true)
    setError(null)

    const res = await upsertMuestreo({
      moduleSlug,
      sessionDate: date,
      config,
      estanques,
      sessionId,
    })

    setSaving(false)

    if (res.error) { setError(res.error); return }
    if (res.sessionId) setSessionId(res.sessionId)
    setSaveOk(true)
    setTimeout(() => setSaveOk(false), 2500)
  }

  const est = estanques[activeEstanque]

  // ── Loading skeleton ──────────────────────────────────

  if (loading) {
    return (
      <div className="flex flex-col h-full bg-aq-canvas">
        <div className="flex items-center justify-between px-4 py-3 border-b border-aq-line bg-aq-surface">
          <button onClick={onClose}
            className="flex items-center gap-1 text-aq-blue text-[14px] font-medium active:opacity-60">
            <svg width="8" height="13" viewBox="0 0 8 13" fill="none">
              <path d="M7 1L1 6.5L7 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Volver
          </button>
          <div className="flex flex-col items-center leading-tight">
            <span className="text-[13px] font-semibold text-aq-ink">Muestreo</span>
            <span className="text-[10px] text-aq-muted font-medium">{moduleName} · {formatDate(date)}</span>
          </div>
          <div className="w-16" />
        </div>
        <div className="aq-wide overflow-y-auto">
          <ContentSkeleton label="Cargando muestreo…" />
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════════
  // RENDER — STATS VIEW
  // ══════════════════════════════════════════════════════
  if (showStats) {
    return (
      <div className="flex flex-col h-full bg-aq-canvas">
        <div className="flex items-center justify-between px-4 py-3 border-b border-aq-line bg-aq-surface sticky top-0 z-10">
          <button onClick={() => setShowStats(false)}
            className="flex items-center gap-1 text-aq-blue text-[14px] font-medium active:opacity-60">
            <svg width="8" height="13" viewBox="0 0 8 13" fill="none">
              <path d="M7 1L1 6.5L7 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Volver
          </button>
          <span className="text-[13px] font-bold text-aq-ink">Resultados del Muestreo</span>
          <div className="w-16" />
        </div>

        <div className="aq-wide flex-1 overflow-y-auto space-y-4">
          <div className="bg-aq-surface rounded-2xl overflow-hidden" style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
            <div className="px-4 py-3 border-b border-aq-line flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-aq-blue-soft text-aq-blue text-[11px] font-bold flex items-center justify-center">G</span>
              <span className="text-[14px] font-semibold text-aq-ink">Global — todos los estanques</span>
            </div>
            <div className="p-4 grid grid-cols-2 gap-3">
              <StatBadge label="Total peces" value={String(stats.totalGlobal)} />
              <StatBadge
                label={`Peso prom. (${config.peso_unidad === 'gramos' ? 'g' : 'kg'})`}
                value={stats.promGlobal !== null ? stats.promGlobal.toFixed(2) : '—'}
              />
              {config.con_operculos && (
                <>
                  <StatBadge
                    label="Opérculo Izq."
                    value={stats.totalGlobal > 0 ? `${((stats.opIzqGlobal / stats.totalGlobal) * 100).toFixed(1)}%` : '—'}
                    sub={`${stats.opIzqGlobal} peces`}
                  />
                  <StatBadge
                    label="Opérculo Der."
                    value={stats.totalGlobal > 0 ? `${((stats.opDerGlobal / stats.totalGlobal) * 100).toFixed(1)}%` : '—'}
                    sub={`${stats.opDerGlobal} peces`}
                  />
                </>
              )}
            </div>
          </div>

          <div className="bg-aq-surface rounded-2xl overflow-hidden" style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
            <div className="px-4 py-3 border-b border-aq-line flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-aq-green-soft text-aq-green text-[11px] font-bold flex items-center justify-center">E</span>
              <span className="text-[14px] font-semibold text-aq-ink">Por estanque</span>
            </div>
            <div className="divide-y divide-aq-line">
              {stats.perEstanque.map((s, i) => (
                <div key={i} className="px-4 py-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[13px] font-bold text-aq-blue">Estanque {s.numero}</span>
                    <span className="text-[11px] text-aq-muted">{s.total} peces</span>
                  </div>
                  <div className={`grid gap-2 ${config.con_operculos ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    <div className="bg-aq-raised rounded-xl px-3 py-2 text-center">
                      <div className="text-[9px] text-aq-muted font-semibold uppercase tracking-wide">
                        Peso prom. ({config.peso_unidad === 'gramos' ? 'g' : 'kg'})
                      </div>
                      <div className="text-[14px] font-bold text-aq-ink tabular-nums mt-0.5">
                        {s.promPeso !== null ? s.promPeso.toFixed(2) : '—'}
                      </div>
                    </div>
                    {config.con_operculos && (
                      <>
                        <div className="bg-aq-amber-soft rounded-xl px-3 py-2 text-center">
                          <div className="text-[9px] text-aq-amber font-semibold uppercase tracking-wide">OP Izq.</div>
                          <div className="text-[14px] font-bold text-aq-amber tabular-nums mt-0.5">
                            {s.total > 0 ? `${((s.opIzqCount / s.total) * 100).toFixed(0)}%` : '—'}
                          </div>
                          <div className="text-[9px] text-aq-amber">{s.opIzqCount}</div>
                        </div>
                        <div className="bg-aq-amber-soft rounded-xl px-3 py-2 text-center">
                          <div className="text-[9px] text-aq-amber font-semibold uppercase tracking-wide">OP Der.</div>
                          <div className="text-[14px] font-bold text-aq-amber tabular-nums mt-0.5">
                            {s.total > 0 ? `${((s.opDerCount / s.total) * 100).toFixed(0)}%` : '—'}
                          </div>
                          <div className="text-[9px] text-aq-amber">{s.opDerCount}</div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="h-4" />
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════════
  // RENDER — MAIN VIEW
  // ══════════════════════════════════════════════════════
  return (
    <div className="flex flex-col h-full bg-aq-canvas">

      {/* ── Top bar ── */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-aq-line bg-aq-surface sticky top-0 z-10">
        <button onClick={onClose}
          className="flex items-center gap-1 text-aq-blue text-[14px] font-medium active:opacity-60">
          <svg width="8" height="13" viewBox="0 0 8 13" fill="none">
            <path d="M7 1L1 6.5L7 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Volver
        </button>
        <div className="flex flex-col items-center leading-tight">
          <span className="text-[13px] font-semibold text-aq-ink">Muestreo</span>
          <span className="text-[10px] text-aq-muted font-medium">{moduleName} · {formatDate(date)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {saveOk && <span className="text-[12px] text-aq-green font-semibold">✓</span>}
          {/* Botón eliminar — solo visible si hay sesión guardada */}
          {sessionId && (
            <button onClick={() => setShowDelete(true)}
              className="w-8 h-8 flex items-center justify-center rounded-xl bg-aq-red-soft text-aq-red active:opacity-60">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6l-1 14H6L5 6"/>
                <path d="M10 11v6"/><path d="M14 11v6"/>
                <path d="M9 6V4h6v2"/>
              </svg>
            </button>
          )}
          <button onClick={() => setShowStats(true)}
            className="w-8 h-8 flex items-center justify-center rounded-xl bg-aq-violet-soft text-aq-violet active:opacity-60">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
            </svg>
          </button>
          <button onClick={handleSave} disabled={saving}
            className="bg-aq-action text-white text-[13px] font-semibold px-3.5 py-1.5 rounded-full shadow-sm active:bg-aq-action-hover disabled:opacity-50">
            {saving ? '…' : 'Guardar'}
          </button>
        </div>
      </div>

      {/* ── Error banner ── */}
      {error && (
        <div className="mx-4 mt-3 px-3 py-2 bg-aq-red-soft border border-red-200 rounded-xl text-[12px] text-aq-red flex items-start gap-2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="flex-shrink-0 mt-0.5">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          {error}
        </div>
      )}

      {/* ── Indicador de datos cargados ── */}
      {sessionId && !saveOk && (
        <div className="mx-4 mt-3 px-3 py-2 bg-aq-green-soft border border-emerald-100 rounded-xl text-[11px] text-aq-green flex items-center gap-1.5">
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
            <polyline points="3,8 6,11 13,4" stroke="#16a34a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Muestreo guardado — editando registro existente
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
      <div className="aq-wide aq-form-shell aq-sampling">
        <SectionShortcuts sections={[
          { id: 'sample-config', label: 'Configuración' },
          { id: 'sample-tanks', label: 'Estanques' },
          { id: 'sample-fish', label: 'Mediciones' },
        ]} />
        <div className="aq-form-content aq-sampling-grid">

        {/* ── 1. Configuración ── */}
        <div id="sample-config" tabIndex={-1} className="aq-anchor bg-aq-surface rounded-2xl overflow-hidden" style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
          <div className="px-4 py-3 border-b border-aq-line flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-aq-blue-soft text-aq-blue text-[11px] font-bold flex items-center justify-center">1</span>
            <span className="text-[14px] font-semibold text-aq-ink">Configuración</span>
            {configLocked ? (
              <button onClick={() => setConfigLocked(false)}
                className="ml-auto text-[11px] text-aq-blue font-semibold active:opacity-60">Editar</button>
            ) : (
              <button onClick={() => setConfigLocked(true)}
                className="ml-auto text-[11px] text-aq-blue font-semibold active:opacity-60">Confirmar</button>
            )}
          </div>
          <div className="px-4 py-1">
            <ConfigRow label="Opérculos">
              <span className={`text-[11px] font-semibold ${!config.con_operculos ? 'text-aq-blue' : 'text-aq-muted'}`}>No</span>
              <Toggle
                checked={config.con_operculos}
                onToggle={() => !configLocked && applyConfig({ ...config, con_operculos: !config.con_operculos })}
                disabled={configLocked}
              />
              <span className={`text-[11px] font-semibold ${config.con_operculos ? 'text-aq-blue' : 'text-aq-muted'}`}>Sí</span>
            </ConfigRow>

            <ConfigRow label="Tipo de peso">
              {(['gramos', 'kilogramos'] as PesoUnidad[]).map(v => (
                <button key={v} type="button" disabled={configLocked}
                  onClick={() => applyConfig({ ...config, peso_unidad: v })}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-colors disabled:opacity-50
                    ${config.peso_unidad === v ? 'bg-aq-action text-white' : 'bg-aq-raised text-aq-secondary active:bg-aq-line'}`}>
                  {v === 'gramos' ? 'Gramos (g)' : 'Kilos (kg)'}
                </button>
              ))}
            </ConfigRow>

            <ConfigRow label="Cantidad de estanques">
              <div className="flex items-center gap-2">
                <button disabled={configLocked || config.cantidad_estanques <= 1}
                  onClick={() => handleCantidadChange(String(config.cantidad_estanques - 1))}
                  className="w-8 h-8 rounded-full bg-aq-raised flex items-center justify-center active:bg-aq-line disabled:opacity-40">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
                </button>
                <span className="text-[17px] font-bold text-aq-ink tabular-nums w-6 text-center">{config.cantidad_estanques}</span>
                <button disabled={configLocked || config.cantidad_estanques >= 20}
                  onClick={() => handleCantidadChange(String(config.cantidad_estanques + 1))}
                  className="w-8 h-8 rounded-full bg-aq-raised flex items-center justify-center active:bg-aq-line disabled:opacity-40">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                </button>
              </div>
            </ConfigRow>
          </div>
        </div>

        <div id="sample-tanks" tabIndex={-1} className="aq-anchor space-y-3">
        {/* ── 2. Navegación de estanques ── */}
        {config.cantidad_estanques > 1 && (
          <div className="flex gap-2 overflow-x-auto scrollbar-none pb-0.5">
            {estanques.map((e, i) => (
              <button key={i} onClick={() => setActiveEstanque(i)}
                className={`flex-shrink-0 px-4 py-2 rounded-2xl text-[12px] font-bold transition-all active:scale-95
                  ${activeEstanque === i ? 'bg-aq-action text-white shadow-sm' : 'bg-aq-surface text-aq-secondary'}`}
                style={activeEstanque !== i ? { boxShadow: '0 1px 4px rgba(0,0,0,0.07)' } : {}}>
                TK {e.numero_estanque}
              </button>
            ))}
          </div>
        )}

        {/* ── 3. Metadata del estanque activo ── */}
        <div className="bg-aq-surface rounded-2xl overflow-hidden" style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
          <div className="px-4 py-3 border-b border-aq-line flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-aq-green-soft text-aq-green text-[11px] font-bold flex items-center justify-center">2</span>
              <span className="text-[14px] font-semibold text-aq-ink">Muestreo — Estanque {est.numero_estanque}</span>
            </div>
            <span className="text-[11px] font-bold bg-aq-green-soft text-aq-green px-2 py-0.5 rounded-full">
              {activeEstanque + 1}/{config.cantidad_estanques}
            </span>
          </div>

          <div className="px-4 pt-3 pb-4 grid grid-cols-2 gap-3">
            <div>
              <p className="text-[10px] font-bold text-aq-muted uppercase tracking-wider mb-1">Fecha</p>
              <div className="flex gap-1.5">
                <input type="date" value={est.fecha} onChange={e => setMeta('fecha', e.target.value)}
                  className="flex-1 min-w-0 px-2 py-2 rounded-xl text-[12px] border border-aq-line outline-none focus:border-blue-400 bg-aq-surface" />
                <button onClick={() => setMeta('fecha', todayStr())}
                  className="px-2 py-2 rounded-xl bg-aq-blue-soft text-aq-blue text-[10px] font-bold active:bg-aq-blue-soft flex-shrink-0">
                  Hoy
                </button>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold text-aq-muted uppercase tracking-wider mb-1">N° Estanque</p>
              <input type="text" value={est.numero_estanque} onChange={e => setMeta('numero_estanque', e.target.value)}
                placeholder="ej. 101"
                className="w-full px-3 py-2.5 rounded-xl text-[13px] border border-aq-line outline-none focus:border-blue-400 bg-aq-surface" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-aq-muted uppercase tracking-wider mb-1">Grupo / BACH</p>
              <input type="text" value={est.grupo} onChange={e => setMeta('grupo', e.target.value)}
                placeholder="ej. BACH2025-1"
                className="w-full px-3 py-2.5 rounded-xl text-[13px] border border-aq-line outline-none focus:border-blue-400 bg-aq-surface" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-aq-muted uppercase tracking-wider mb-1">Responsable</p>
              <input type="text" value={est.responsable} onChange={e => setMeta('responsable', e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl text-[13px] border border-aq-line outline-none focus:border-blue-400 bg-aq-surface" />
            </div>
          </div>
        </div>

        </div>

        {/* ── 4. Tabla de peces ── */}
        <div id="sample-fish" tabIndex={-1} className="aq-anchor bg-aq-surface rounded-2xl overflow-hidden" style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
          <div className="px-4 py-3 border-b border-aq-line flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-aq-blue-soft text-aq-blue text-[11px] font-bold flex items-center justify-center">3</span>
            <span className="text-[14px] font-semibold text-aq-ink">Datos de peces</span>
            <span className="ml-auto text-[10px] text-aq-muted font-mono">
              {est.peces.filter(p => p.peso !== '').length}/{est.peces.length} ingresados
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="border-collapse w-full" style={{ minWidth: config.con_operculos ? '360px' : '220px' }}>
              <thead>
                <tr className="border-b border-aq-line bg-aq-raised">
                  <th className="sticky left-0 bg-aq-raised z-10 px-3 py-2 text-[10px] font-bold text-aq-muted uppercase tracking-wider text-center w-10">N°</th>
                  <th className="px-2 py-2 text-[10px] font-bold text-aq-muted uppercase tracking-wider text-center">
                    Peso ({config.peso_unidad === 'gramos' ? 'g' : 'kg'})
                  </th>
                  {config.con_operculos && (
                    <>
                      <th className="px-2 py-2 text-[10px] font-bold text-aq-amber uppercase tracking-wider text-center border-l border-aq-line">
                        OP Izq.<span className="block text-[8px] text-aq-amber font-normal normal-case">1–50</span>
                      </th>
                      <th className="px-2 py-2 text-[10px] font-bold text-aq-amber uppercase tracking-wider text-center">
                        OP Der.<span className="block text-[8px] text-aq-amber font-normal normal-case">1–50</span>
                      </th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {est.peces.map((pez, pi) => {
                  const conOpEstaFila = config.con_operculos && pi < 50
                  return (
                    <tr key={pi} className={`border-b border-aq-line ${pi % 2 === 1 ? 'bg-gray-50/30' : ''}`}>
                      <td className={`sticky left-0 z-10 px-3 py-1 text-[12px] font-bold text-center tabular-nums
                        ${pi < 50 && config.con_operculos ? 'text-aq-blue' : 'text-aq-muted'}
                        ${pi % 2 === 1 ? 'bg-aq-raised' : 'bg-aq-surface'}`}>
                        {pez.numero}
                      </td>
                      <td className="px-1 py-1">
                        <input type="number" step="0.001" min="0"
                          value={pez.peso}
                          onChange={e => setPezField(pi, 'peso', e.target.value)}
                          placeholder="—"
                          className="w-full text-center text-[12px] tabular-nums rounded-lg px-1 py-1.5 border border-transparent outline-none focus:border-blue-300 focus:ring-1 focus:ring-blue-100 bg-transparent focus:bg-aq-surface transition-all"
                        />
                      </td>
                      {config.con_operculos && (
                        <>
                          <td className="px-1 py-1 border-l border-aq-line">
                            {conOpEstaFila ? (
                              <input type="number" min="1" max="9" step="1"
                                value={pez.op_izq}
                                onChange={e => setPezField(pi, 'op_izq', e.target.value)}
                                placeholder="—"
                                className="w-full text-center text-[12px] tabular-nums rounded-lg px-1 py-1.5 border border-transparent outline-none focus:border-amber-300 focus:ring-1 focus:ring-amber-100 bg-transparent focus:bg-aq-surface transition-all"
                              />
                            ) : <span className="block text-center text-[11px] text-gray-200">—</span>}
                          </td>
                          <td className="px-1 py-1">
                            {conOpEstaFila ? (
                              <input type="number" min="1" max="9" step="1"
                                value={pez.op_der}
                                onChange={e => setPezField(pi, 'op_der', e.target.value)}
                                placeholder="—"
                                className="w-full text-center text-[12px] tabular-nums rounded-lg px-1 py-1.5 border border-transparent outline-none focus:border-orange-300 focus:ring-1 focus:ring-orange-100 bg-transparent focus:bg-aq-surface transition-all"
                              />
                            ) : <span className="block text-center text-[11px] text-gray-200">—</span>}
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-aq-line flex items-center gap-2">
            <button onClick={removePez} disabled={est.peces.length <= 1}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-aq-raised text-aq-secondary text-[12px] font-semibold active:bg-aq-line disabled:opacity-40 transition-colors">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Quitar
            </button>
            <button onClick={addPez} disabled={est.peces.length >= 200}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-aq-blue-soft text-aq-blue text-[12px] font-semibold active:bg-aq-blue-soft disabled:opacity-40 transition-colors">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Agregar pez
            </button>
          </div>

          {config.con_operculos && (
            <div className="px-4 pb-3 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
              <span className="text-[10px] text-aq-muted">Opérculos registrados en peces 1–50 únicamente</span>
            </div>
          )}

          <div className="px-4 pb-4 border-t border-aq-line pt-3">
            <p className="text-[10px] font-bold text-aq-muted uppercase tracking-wider mb-1.5">
              Observaciones del estanque
            </p>
            <textarea
              value={est.observaciones}
              onChange={e => setMeta('observaciones', e.target.value)}
              placeholder="Notas, incidencias o comentarios del estanque…"
              rows={3}
              className="w-full px-3 py-2.5 rounded-xl text-[13px] border border-aq-line outline-none
                focus:border-blue-400 focus:ring-1 focus:ring-blue-100 bg-aq-surface resize-none
                placeholder:text-aq-muted text-aq-ink"
            />
          </div>
        </div>

        {/* ── Navegación inferior entre estanques ── */}
        {config.cantidad_estanques > 1 && (
          <div className="flex items-center gap-3">
            <button onClick={() => setActiveEstanque(i => Math.max(0, i - 1))}
              disabled={activeEstanque === 0}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-aq-surface text-aq-ink text-[14px] font-semibold active:bg-aq-raised disabled:opacity-30 transition-all"
              style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
              <svg width="8" height="13" viewBox="0 0 8 13" fill="none"><path d="M7 1L1 6.5L7 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
              Anterior
            </button>
            <div className="text-[12px] font-bold text-aq-muted flex-shrink-0 tabular-nums">
              {activeEstanque + 1} / {config.cantidad_estanques}
            </div>
            <button onClick={() => setActiveEstanque(i => Math.min(config.cantidad_estanques - 1, i + 1))}
              disabled={activeEstanque === config.cantidad_estanques - 1}
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl bg-aq-surface text-aq-ink text-[14px] font-semibold active:bg-aq-raised disabled:opacity-30 transition-all"
              style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
              Siguiente
              <svg width="8" height="13" viewBox="0 0 8 13" fill="none"><path d="M1 1L7 6.5L1 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
          </div>
        )}

        <button onClick={handleSave} disabled={saving}
          className="w-full py-3.5 bg-aq-action text-white text-[15px] font-semibold rounded-full shadow-sm active:bg-aq-action-hover disabled:opacity-50 transition-colors">
          {saving ? 'Guardando…' : 'Guardar muestreo'}
        </button>

        <div className="h-4" />
        </div>
      </div>
      </div>

      {/* ══ DELETE SHEET ══ */}
      {showDelete && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40">
          <div className="bg-aq-surface rounded-t-3xl w-full max-w-lg mx-auto px-5 pt-4 pb-safe space-y-4"
            style={{ animation: 'slideUp 0.25s ease-out' }}>
            <div className="w-10 h-1 bg-aq-line rounded-full mx-auto" />
            <div className="w-14 h-14 rounded-2xl bg-aq-red-soft flex items-center justify-center mx-auto">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6l-1 14H6L5 6"/>
                <path d="M10 11v6"/><path d="M14 11v6"/>
                <path d="M9 6V4h6v2"/>
              </svg>
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-[18px] font-bold text-aq-ink">Eliminar muestreo</h3>
              <p className="text-[13px] text-aq-secondary leading-relaxed">
                Se eliminarán todos los datos del muestreo de{' '}
                <span className="font-semibold">{moduleName}</span> del{' '}
                <span className="font-semibold">{formatDate(date)}</span>.{' '}
                Esta acción no puede deshacerse.
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-bold text-aq-secondary uppercase tracking-wider px-0.5">
                Escribe <span className="text-aq-red font-mono">ELIMINAR</span> para confirmar
              </label>
              <input
                type="text"
                value={deleteInput}
                onChange={e => setDeleteInput(e.target.value)}
                placeholder="ELIMINAR"
                autoCapitalize="characters"
                className="w-full px-4 py-3.5 bg-aq-raised rounded-2xl text-[15px] font-mono border border-aq-line outline-none focus:border-red-400 focus:ring-2 focus:ring-red-50 transition-all"
              />
            </div>
            <div className="flex gap-3 pb-2">
              <button
                onClick={() => { setShowDelete(false); setDeleteInput('') }}
                className="flex-1 py-3.5 rounded-2xl bg-aq-raised text-aq-ink font-semibold text-[15px] active:bg-aq-line transition-colors">
                Cancelar
              </button>
              <button
                onClick={handleDelete}
                disabled={deleteInput !== 'ELIMINAR' || deleting}
                className="flex-1 py-3.5 rounded-2xl bg-red-500 text-white font-semibold text-[15px] active:bg-red-600 transition-colors disabled:opacity-35">
                {deleting ? 'Eliminando…' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}