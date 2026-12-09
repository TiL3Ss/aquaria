'use client'

import SectionShortcuts from '@/components/ui/SectionShortcuts'
import { useState, useCallback } from 'react'
import type {
  FfFeedingPlanFull, SobranteVariant, DietaVariant, FfTkId, PlanRowCell,
} from '@/types/index'
import { FF_TK_IDS } from '@/types/index'
import { upsertFeedingPlan } from '@/app/dashboard/alimentacion-actions'
import { generateAlimentacionPdf } from '@/lib/generateAlimentacionPdf'

// ── Helpers ───────────────────────────────────────────────

function toN(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : parseFloat(String(v))
  return isNaN(n) ? null : n
}

function r3(n: number): number { return Math.round(n * 1000) / 1000 }

function disp(v: number | null, fallback = '—'): string {
  if (v === null) return fallback
  return v % 1 === 0 ? String(v) : v.toFixed(3).replace(/\.?0+$/, '')
}

function majorCalIdx(c1: string | null, c2: string | null): 1 | 2 {
  const p1 = toN(c1) ?? 0
  const p2 = toN(c2) ?? 0
  return p1 >= p2 ? 1 : 2
}

// computeReal — mismo ajuste que en actions:
function computeReal(
  cell: PlanRowCell,
  sobVar: SobranteVariant,
  dietVar: DietaVariant,
  cal1Pct: string,
  cal2Pct: string,
) {
  const dTolva  = toN(cell.dieta_tolva_kg)
  const dTolva2 = (dietVar === '2_calibres_tolva' || dietVar === '2_calibres_ambos')
    ? toN(cell.dieta_tolva_cal2_kg) : null

  const dBal1   = toN(cell.dieta_balde_cal1_kg)
  const dBal2   = toN(cell.dieta_balde_cal2_kg)
  const sBalde  = toN(cell.sobrante_balde_kg) ?? 0
  const sTolva  = sobVar === 'balde_tolva' ? (toN(cell.sobrante_tolva_kg) ?? 0) : 0

  const realTolva  = dTolva  !== null ? r3(dTolva  - sTolva) : null
  const realTolva2 = dTolva2 !== null ? dTolva2 : null

  let realBal1: number | null = null
  let realBal2: number | null = null

  if (dietVar === '1_calibre' || dietVar === '2_calibres_tolva') {
    realBal1 = dBal1 !== null ? r3(dBal1 - sBalde) : null
  } else {
    // 2_calibres y 2_calibres_ambos: sobrante balde al calibre de mayor %
    const maj = majorCalIdx(cal1Pct, cal2Pct)
    if (maj === 1) {
      realBal1 = dBal1 !== null ? r3(dBal1 - sBalde) : null
      realBal2 = dBal2
    } else {
      realBal1 = dBal1
      realBal2 = dBal2 !== null ? r3(dBal2 - sBalde) : null
    }
  }

  const parts = [realTolva, realTolva2, realBal1, realBal2].filter(v => v !== null) as number[]
  const realTotal = parts.length > 0 ? r3(parts.reduce((a, b) => a + b, 0)) : null

  return { realTolva, realTolva2, realBal1, realBal2, realTotal }
}

// dietaTotal — suma tolva2 si aplica:
function dietaTotal(cell: PlanRowCell, dietVar: DietaVariant): number | null {
  const tolva  = toN(cell.dieta_tolva_kg)
  const tolva2 = (dietVar === '2_calibres_tolva' || dietVar === '2_calibres_ambos')
    ? toN(cell.dieta_tolva_cal2_kg) : null
  const bal1   = toN(cell.dieta_balde_cal1_kg)
  const bal2   = (dietVar === '2_calibres' || dietVar === '2_calibres_ambos')
    ? toN(cell.dieta_balde_cal2_kg) : null
  const parts  = [tolva, tolva2, bal1, bal2].filter(v => v !== null) as number[]
  return parts.length > 0 ? r3(parts.reduce((a, b) => a + b, 0)) : null
}

// Sobrante total — orden: Tolva + Balde
function sobranteTotal(cell: PlanRowCell, sobVar: SobranteVariant): number | null {
  const t = toN(cell.sobrante_tolva_kg)
  const b = toN(cell.sobrante_balde_kg)
  if (sobVar === 'balde') return b
  if (b === null && t === null) return null
  return r3((t ?? 0) + (b ?? 0))
}

// Total Tolva + Balde del calibre de mayor % (solo en 2_calibres / 2_calibres_ambos)
function dietaTotalMajor(cell: PlanRowCell, majorIdx: 1 | 2): number | null {
  const tolva  = toN(cell.dieta_tolva_kg)
  const balMaj = majorIdx === 1
    ? toN(cell.dieta_balde_cal1_kg)
    : toN(cell.dieta_balde_cal2_kg)
  if (tolva === null && balMaj === null) return null
  return r3((tolva ?? 0) + (balMaj ?? 0))
}

// ── Sub-components ────────────────────────────────────────

function CellInput({
  value, onChange, editing, placeholder = '0.000',
}: {
  value: number | undefined
  onChange: (v: string) => void
  editing: boolean
  placeholder?: string
}) {
  return (
    <input
      type="number"
      step="0.001"
      min="0"
      value={value ?? ''}
      onChange={e => onChange(e.target.value)}
      readOnly={!editing}
      placeholder={editing ? placeholder : '—'}
      className={`w-full text-center text-[12px] tabular-nums rounded-lg px-1 py-1.5 border outline-none transition-all
        ${editing
          ? 'bg-aq-surface border-aq-line focus:border-blue-400 focus:ring-1 focus:ring-blue-100 text-aq-ink'
          : 'bg-transparent border-transparent text-aq-secondary cursor-default'}`}
    />
  )
}

function CalcCell({ value, positive = false }: { value: number | null; positive?: boolean }) {
  if (value === null) return <span className="block text-center text-[12px] text-aq-muted">—</span>
  const neg = value < 0
  return (
    <span className={`block text-center text-[12px] font-semibold tabular-nums
      ${neg ? 'text-aq-red' : positive ? 'text-aq-green' : 'text-aq-blue'}`}>
      {disp(value)}
    </span>
  )
}

function Toggle({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`relative inline-flex h-7 w-12 flex-shrink-0 rounded-full border-2 border-transparent
        transition-colors duration-200 focus:outline-none
        ${checked ? 'bg-aq-action' : 'bg-aq-line'}`}
      role="switch"
      aria-checked={checked}
    >
      <span className={`pointer-events-none inline-block h-6 w-6 transform rounded-full
        bg-aq-surface shadow ring-0 transition duration-200
        ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  )
}

function ConfigRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="aq-feeding-config-row">
      <span className="text-[13px] text-aq-secondary font-medium">{label}</span>
      <div className="aq-feeding-options">{children}</div>
    </div>
  )
}

function SubTh({ label, border = false, muted = false, accent = false }: {
  label: string; border?: boolean; muted?: boolean; accent?: boolean
}) {
  return (
    <th className={`px-1 py-1.5 text-center min-w-[64px] ${border ? 'border-l border-aq-line' : ''}`}>
      <span className={`text-[9px] font-bold uppercase tracking-wide whitespace-pre-line leading-tight
        ${muted ? 'text-aq-muted' : accent ? 'text-aq-violet' : 'text-aq-muted'}`}>
        {label}
      </span>
    </th>
  )
}

// ── Props ─────────────────────────────────────────────────

interface Props {
  logId:       string
  date:        string
  initialData: FfFeedingPlanFull | null
  onClose:     () => void
  onDateChange?: (date: string) => void
  dateLoading?: boolean
  dateError?: string | null
}

// ══════════════════════════════════════════════════════════
// MAIN COMPONENT
// ══════════════════════════════════════════════════════════

export default function AlimentacionFF({ logId, date, initialData, onClose, onDateChange, dateLoading, dateError }: Props) {
  const existing = initialData?.plan
  const [requestedDate, setRequestedDate] = useState(date)

  // ── Variantes ─────────────────────────────────────────
  const [sobVar,  setSobVar]  = useState<SobranteVariant>(existing?.sobrante_variant ?? 'balde')
  const [dietVar, setDietVar] = useState<DietaVariant>(existing?.dieta_variant ?? '1_calibre')

  // ── Calibres ──────────────────────────────────────────
  const [cal1,    setCal1]    = useState(existing?.calibre_1 ?? '')
  const [cal2,    setCal2]    = useState(existing?.calibre_2 ?? '')
  const [cal1Pct, setCal1Pct] = useState(
    existing?.calibre_1_pct !== null && existing?.calibre_1_pct !== undefined
      ? String(existing.calibre_1_pct) : ''
  )
  const [cal2Pct, setCal2Pct] = useState(
    existing?.calibre_2_pct !== null && existing?.calibre_2_pct !== undefined
      ? String(existing.calibre_2_pct) : ''
  )

  // ── Rows state ─────────────────────────────────────────
  const [rows, setRows] = useState<Record<FfTkId, PlanRowCell>>(() => {
    const map = {} as Record<FfTkId, PlanRowCell>
    FF_TK_IDS.forEach(tk => {
      const r = initialData?.rows.find(x => x.tk_id === tk)
      map[tk] = r ? {
        sobrante_balde_kg:   toN(r.sobrante_balde_kg)    ?? undefined,
        sobrante_tolva_kg:   toN(r.sobrante_tolva_kg)    ?? undefined,
        dieta_tolva_kg:      toN(r.dieta_tolva_kg)       ?? undefined,
        dieta_tolva_cal2_kg: toN(r.dieta_tolva_cal2_kg)  ?? undefined,
        dieta_balde_cal1_kg: toN(r.dieta_balde_cal1_kg)  ?? undefined,
        dieta_balde_cal2_kg: toN(r.dieta_balde_cal2_kg)  ?? undefined,
      } : {}
    })
    return map
  })

  // ── UI state ──────────────────────────────────────────
  const [mobileTank, setMobileTank] = useState<FfTkId>(FF_TK_IDS[0])
  const [editing, setEditing] = useState(!existing)
  const [saving,  setSaving]  = useState(false)
  const [saveOk,  setSaveOk]  = useState(false)
  const [error,   setError]   = useState<string | null>(null)

  const snapshot = JSON.stringify({ sobVar, dietVar, cal1, cal2, cal1Pct, cal2Pct, rows })
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot)

  // ── Derived ───────────────────────────────────────────
  const is2Cal      = dietVar === '2_calibres'      || dietVar === '2_calibres_ambos'
  const is2CalTolva = dietVar === '2_calibres_tolva' || dietVar === '2_calibres_ambos'

  const majorIdx      = (is2Cal || is2CalTolva) ? majorCalIdx(cal1Pct, cal2Pct) : 1
  const calMajorLabel = (is2Cal || is2CalTolva)
    ? (majorIdx === 1 ? (cal1 || 'Cal.1') : (cal2 || 'Cal.2'))
    : (cal1 || 'Cal.1')
  const calMinorLabel = (is2Cal || is2CalTolva)
    ? (majorIdx === 1 ? (cal2 || 'Cal.2') : (cal1 || 'Cal.1'))
    : ''
  const calMajorPct = majorIdx === 1 ? cal1Pct : cal2Pct

  // colSpans dinámicos
  const sobCols  = sobVar === 'balde' ? 1 : 3
  const dietCols = dietVar === '1_calibre'        ? 3
                 : dietVar === '2_calibres_tolva'  ? 4
                 : dietVar === '2_calibres_ambos'  ? 6
                 : 5
  const realCols = dietVar === '1_calibre'       ? 3
                 : dietVar === '2_calibres_ambos' ? 5
                 : 4

  // ── Helpers ───────────────────────────────────────────
  const setCell = useCallback((tk: FfTkId, field: keyof PlanRowCell, raw: string) => {
    const v = raw === '' ? undefined : parseFloat(raw)
    setRows(prev => ({ ...prev, [tk]: { ...prev[tk], [field]: v } }))
  }, [])

  // ── Save ─────────────────────────────────────────────
  async function handleSave() {
    setSaving(true)
    setError(null)
    const res = await upsertFeedingPlan({
      logId,
      sobranteVariant: sobVar,
      dietaVariant:    dietVar,
      calibre1:        cal1,
      calibre2:        cal2,
      calibre1Pct:     cal1Pct,
      calibre2Pct:     cal2Pct,
      rows,
    })
    setSaving(false)
    if (res.error) { setError(res.error); return }
    setSavedSnapshot(snapshot)
    setEditing(false)
    setSaveOk(true)
    setTimeout(() => setSaveOk(false), 2500)
  }

  // ── PDF ──────────────────────────────────────────────
  function handlePdf() {
    generateAlimentacionPdf({
      date,
      sobVar, dietVar,
      cal1, cal2, cal1Pct, cal2Pct,
      majorIdx, calMajorLabel, calMinorLabel, calMajorPct,
      rows,
    })
  }

  // ── % vinculados ─────────────────────────────────────
  function handleCal1Pct(v: string) {
    setCal1Pct(v)
    const n = toN(v)
    if (n !== null) setCal2Pct(String(r3(100 - n)))
  }
  function handleCal2Pct(v: string) {
    setCal2Pct(v)
    const n = toN(v)
    if (n !== null) setCal1Pct(String(r3(100 - n)))
  }

  const mobileCell = rows[mobileTank] ?? {}
  const mobilePlanned = dietaTotal(mobileCell, dietVar)
  const mobileRemaining = sobranteTotal(mobileCell, sobVar)
  const mobileReal = computeReal(mobileCell, sobVar, dietVar, cal1Pct, cal2Pct)

  function mobileInput(label: string, field: keyof PlanRowCell) {
    return (
      <label className="aq-feeding-field">
        <span>{label}</span>
        <CellInput value={mobileCell[field]} onChange={value => setCell(mobileTank, field, value)} editing={editing} />
      </label>
    )
  }

  function mobileResult(label: string, value: number | null) {
    return (
      <div className="aq-feeding-field">
        <span>{label}</span>
        <CalcCell value={value} />
      </div>
    )
  }

  function sumTanks(getValue: (cell: PlanRowCell) => number | null) {
    const values = FF_TK_IDS.map(tank => getValue(rows[tank] ?? {})).filter(value => value !== null)
    return values.length ? r3(values.reduce((total, value) => total + value, 0)) : null
  }

  const mobileTankIndex = FF_TK_IDS.indexOf(mobileTank)

  // ══════════════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════════════
  return (
    <div className="flex flex-col h-full">

      {/* ── Top bar ── */}
      <div className="aq-feeding-header border-b border-aq-line sticky top-0 bg-aq-surface z-10">
        <button onClick={onClose}
          className="aq-feeding-back flex items-center gap-1 text-aq-blue text-[14px] font-medium active:opacity-60">
          <svg width="8" height="13" viewBox="0 0 8 13" fill="none">
            <path d="M7 1L1 6.5L7 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Volver
        </button>

        <div className="aq-feeding-title">
          <h2 className="font-semibold text-aq-ink">Plan de Alimentación</h2>
          <span className="text-[10px] font-bold bg-aq-green-soft text-aq-green px-2 py-0.5 rounded-full">FF · Noche</span>
        </div>

        <div className="aq-feeding-actions flex items-center gap-1.5">
          {saveOk && <span className="text-[12px] text-aq-green font-semibold">✓</span>}

          {!editing && existing && (
            <button
              onClick={handlePdf}
              className="w-8 h-8 flex items-center justify-center rounded-xl bg-aq-green-soft text-aq-green active:opacity-60 transition-opacity"
              aria-label="Descargar PDF">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
            </button>
          )}

          {!editing ? (
            <button type="button" aria-label="Editar plan" onClick={() => setEditing(true)}
              className="w-8 h-8 flex items-center justify-center rounded-xl bg-aq-blue-soft text-aq-blue active:opacity-60">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
          ) : (
            <>
              {existing && (
                <button type="button" aria-label="Cancelar edición" onClick={() => setEditing(false)}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-aq-raised text-aq-secondary active:opacity-60">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              )}
              <button onClick={handleSave} disabled={saving}
                className="bg-aq-action text-white text-[13px] font-semibold px-3.5 py-1.5 rounded-full shadow-sm active:bg-aq-action-hover disabled:opacity-50">
                {saving ? '…' : 'Guardar'}
              </button>
            </>
          )}
        </div>
      </div>

      {onDateChange && (
        <div className="flex flex-wrap items-end gap-2 border-b border-aq-line bg-aq-surface px-4 py-2">
          <label className="grid min-w-0 gap-1 text-sm">
            Fecha del plan
            <input type="date" className="aq-control min-w-0" value={requestedDate} disabled={dateLoading}
              onInput={event => setRequestedDate(event.currentTarget.value)} />
          </label>
          <button type="button" className="aq-control" disabled={saving || dateLoading || !requestedDate || requestedDate === date}
            onClick={() => {
              if (snapshot !== savedSnapshot && !window.confirm('¿Cambiar de fecha y descartar los cambios del plan actual?')) return
              onDateChange(requestedDate)
            }}>
            {dateLoading ? 'Cargando…' : 'Abrir fecha'}
          </button>
          {dateError && <p role="alert" className="w-full text-sm text-aq-red">{dateError}</p>}
        </div>
      )}

      {/* ── Error ── */}
      {error && (
        <div className="mx-4 mt-3 px-3 py-2 bg-aq-red-soft border border-red-200 rounded-xl text-[12px] text-aq-red">
          {error}
        </div>
      )}

      {/* ── Scroll content ── */}
      <div className="flex-1 overflow-y-auto">
        <div className="aq-wide aq-form-shell aq-sampling">
          <SectionShortcuts sections={[
            { id: 'feeding-config', label: 'Configuración' },
            { id: 'feeding-table', label: 'Datos por tanque' },
          ]} />
          <div className="aq-form-content space-y-4">

        {/* ── 1. Configuración ── */}
        <div id="feeding-config" tabIndex={-1} className="aq-anchor bg-aq-surface rounded-2xl overflow-hidden" style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
          <div className="px-4 py-3 border-b border-aq-line flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-aq-blue-soft text-aq-blue text-[11px] font-bold flex items-center justify-center">1</span>
            <span className="text-[14px] font-semibold text-aq-ink">Configuración</span>
            {!editing && <span className="ml-auto text-[11px] text-aq-muted">Solo lectura</span>}
          </div>
          <div className="px-4 py-3 space-y-0">
            <ConfigRow label="Sobrante">
              <span className={`text-[11px] font-semibold transition-colors ${sobVar === 'balde' ? 'text-aq-blue' : 'text-aq-muted'}`}>Balde</span>
              <Toggle
                checked={sobVar === 'balde_tolva'}
                onToggle={() => editing && setSobVar(s => s === 'balde' ? 'balde_tolva' : 'balde')}
              />
              <span className={`text-[11px] font-semibold transition-colors ${sobVar === 'balde_tolva' ? 'text-aq-blue' : 'text-aq-muted'}`}>Balde y Tolva</span>
            </ConfigRow>
            <ConfigRow label="Dieta">
              {(['1_calibre', '2_calibres', '2_calibres_tolva', '2_calibres_ambos'] as DietaVariant[]).map((v) => {
                const labels: Record<DietaVariant, string> = {
                  '1_calibre':        '1 Calibre',
                  '2_calibres':       '2 Cal. Balde',
                  '2_calibres_tolva': '2 Cal. Tolva',
                  '2_calibres_ambos': '2 Cal. Ambos',
                }
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => editing && setDietVar(v)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold transition-colors
                      ${dietVar === v
                        ? 'bg-aq-action text-white'
                        : 'bg-aq-raised text-aq-secondary active:bg-aq-line'}`}
                  >
                    {labels[v]}
                  </button>
                )
              })}
            </ConfigRow>
          </div>

          {/* Inputs de calibre */}
          <div className="px-4 pb-4">
            {dietVar === '1_calibre' ? (
              <div>
                <p className="text-[11px] font-bold text-aq-muted uppercase tracking-wider mb-1.5">Calibre</p>
                <input
                  type="text" value={cal1} onChange={e => editing && setCal1(e.target.value)}
                  readOnly={!editing} placeholder="ej. 0.5"
                  className={`w-full px-3 py-2.5 rounded-xl text-[14px] border outline-none transition-all
                    ${editing ? 'bg-aq-surface border-aq-line focus:border-blue-400 focus:ring-1 focus:ring-blue-100' : 'bg-aq-raised border-transparent text-aq-ink cursor-default'}`}
                />
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[11px] font-bold text-aq-muted uppercase tracking-wider">Calibres y porcentajes</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[10px] text-aq-muted mb-1">Calibre 1</p>
                    <input type="text" value={cal1} onChange={e => editing && setCal1(e.target.value)}
                      readOnly={!editing} placeholder="ej. 0.5"
                      className={`w-full px-3 py-2 rounded-xl text-[13px] border outline-none transition-all
                        ${editing ? 'bg-aq-surface border-aq-line focus:border-blue-400' : 'bg-aq-raised border-transparent cursor-default'}`}
                    />
                  </div>
                  <div>
                    <p className="text-[10px] text-aq-muted mb-1">Calibre 2</p>
                    <input type="text" value={cal2} onChange={e => editing && setCal2(e.target.value)}
                      readOnly={!editing} placeholder="ej. 0.7"
                      className={`w-full px-3 py-2 rounded-xl text-[13px] border outline-none transition-all
                        ${editing ? 'bg-aq-surface border-aq-line focus:border-blue-400' : 'bg-aq-raised border-transparent cursor-default'}`}
                    />
                  </div>
                  <div>
                    <p className="text-[10px] text-aq-muted mb-1">% Calibre 1</p>
                    <div className="relative">
                      <input type="number" min="0" max="100" step="0.1"
                        value={cal1Pct} onChange={e => editing && handleCal1Pct(e.target.value)}
                        readOnly={!editing} placeholder="ej. 75"
                        className={`w-full px-3 py-2 pr-7 rounded-xl text-[13px] border outline-none transition-all
                          ${editing ? 'bg-aq-surface border-aq-line focus:border-blue-400' : 'bg-aq-raised border-transparent cursor-default'}`}
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-aq-muted">%</span>
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] text-aq-muted mb-1">% Calibre 2</p>
                    <div className="relative">
                      <input type="number" min="0" max="100" step="0.1"
                        value={cal2Pct} onChange={e => editing && handleCal2Pct(e.target.value)}
                        readOnly={!editing} placeholder="ej. 25"
                        className={`w-full px-3 py-2 pr-7 rounded-xl text-[13px] border outline-none transition-all
                          ${editing ? 'bg-aq-surface border-aq-line focus:border-blue-400' : 'bg-aq-raised border-transparent cursor-default'}`}
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-aq-muted">%</span>
                    </div>
                  </div>
                </div>
                {(cal1Pct || cal2Pct) && (
                  <div className="flex items-center gap-2 px-3 py-2 bg-aq-blue-soft rounded-xl">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round">
                      <circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01"/>
                    </svg>
                    <span className="text-[11px] text-aq-blue font-medium">
                      Tolva ← <span className="font-bold">
                        {majorIdx === 1 ? (cal1 || 'Cal.1') : (cal2 || 'Cal.2')}
                      </span> ({majorIdx === 1 ? cal1Pct : cal2Pct}%)
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── 2. Tabla ── */}
        <div id="feeding-table" tabIndex={-1} className="aq-anchor bg-aq-surface rounded-2xl overflow-hidden" style={{ boxShadow: '0 1px 4px rgba(0,0,0,0.07)' }}>
          <div className="px-4 py-3 border-b border-aq-line flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-aq-blue-soft text-aq-blue text-[11px] font-bold flex items-center justify-center">2</span>
            <span className="text-[14px] font-semibold text-aq-ink">Datos por tanque</span>
            <span className="ml-auto text-[10px] text-aq-muted font-mono">kg</span>
          </div>

          <div className="aq-feeding-mobile">
            <div className="aq-feeding-tank-picker">
              <button className="aq-control" type="button" aria-label="Tanque anterior" disabled={mobileTankIndex === 0}
                onClick={() => setMobileTank(FF_TK_IDS[mobileTankIndex - 1])}>‹</button>
              <label>
                <span className="sr-only">Tanque</span>
                <select value={mobileTank} onChange={event => {
                  const tank = FF_TK_IDS.find(id => id === event.target.value)
                  if (tank) setMobileTank(tank)
                }}>
                  {FF_TK_IDS.map(tank => <option key={tank} value={tank}>Tanque {tank}</option>)}
                </select>
              </label>
              <button className="aq-control" type="button" aria-label="Tanque siguiente" disabled={mobileTankIndex === FF_TK_IDS.length - 1}
                onClick={() => setMobileTank(FF_TK_IDS[mobileTankIndex + 1])}>›</button>
            </div>

            <fieldset className="aq-feeding-group">
              <legend className="text-aq-blue">Resumen del tanque</legend>
              {mobileResult('Dieta planificada', mobilePlanned)}
              {mobileResult('Real calculado', mobileRemaining === null ? null : mobileReal.realTotal)}
              {mobileResult('Diferencia', mobilePlanned === null || mobileRemaining === null || mobileReal.realTotal === null
                ? null : r3(mobilePlanned - mobileReal.realTotal))}
            </fieldset>

            <fieldset className="aq-feeding-group">
              <legend className="text-aq-amber">Sobrante</legend>
              {sobVar === 'balde_tolva' && mobileInput('Tolva', 'sobrante_tolva_kg')}
              {mobileInput('Balde', 'sobrante_balde_kg')}
              {sobVar === 'balde_tolva' && mobileResult('Total', sobranteTotal(mobileCell, sobVar))}
            </fieldset>

            <fieldset className="aq-feeding-group">
              <legend className="text-aq-blue">Dieta</legend>
              {mobileInput(`Tolva ${calMajorLabel}`, 'dieta_tolva_kg')}
              {is2CalTolva && mobileInput(`Tolva ${calMinorLabel}`, 'dieta_tolva_cal2_kg')}
              {mobileInput(`Balde ${calMajorLabel}`, 'dieta_balde_cal1_kg')}
              {is2Cal && mobileInput(`Balde ${calMinorLabel}`, 'dieta_balde_cal2_kg')}
              {is2Cal && mobileResult(`Total ${calMajorLabel}`, dietaTotalMajor(mobileCell, majorIdx))}
              {mobileResult('Total', dietaTotal(mobileCell, dietVar))}
            </fieldset>

            <fieldset className="aq-feeding-group">
              <legend className="text-aq-green">Real</legend>
              {mobileResult(`Tolva ${calMajorLabel}`, mobileReal.realTolva)}
              {is2CalTolva && mobileResult(`Tolva ${calMinorLabel}`, mobileReal.realTolva2)}
              {mobileResult(`Balde ${calMajorLabel}`, mobileReal.realBal1)}
              {is2Cal && mobileResult(`Balde ${calMinorLabel}`, mobileReal.realBal2)}
              {mobileResult('Total', mobileReal.realTotal)}
            </fieldset>
            <details className="aq-feeding-group aq-feeding-totals">
              <summary>Totales de todos los tanques</summary>
              {mobileResult('Sobrante', sumTanks(cell => sobranteTotal(cell, sobVar)))}
              {mobileResult('Dieta', sumTanks(cell => dietaTotal(cell, dietVar)))}
              {mobileResult('Real', sumTanks(cell => computeReal(cell, sobVar, dietVar, cal1Pct, cal2Pct).realTotal))}
            </details>
          </div>

          <div className="aq-feeding-table-wrap overflow-x-auto">
            <table className="border-collapse w-full" style={{ minWidth: tableMinWidth(sobVar, dietVar) }}>
              <thead>
                {/* Fila 1: grupos de categoría */}
                <tr className="border-b border-aq-line">
                  <th className="sticky left-0 bg-aq-surface z-10 text-left px-3 py-2 text-[11px] font-bold text-aq-muted uppercase tracking-wider w-12">TK</th>

                  <th colSpan={sobCols} className="text-center py-2 px-1 border-l border-aq-line">
                    <span className="text-[10px] font-bold text-aq-amber uppercase tracking-wider bg-aq-amber-soft px-2 py-0.5 rounded-full">Sobrante</span>
                  </th>
                  <th colSpan={dietCols} className="text-center py-2 px-1 border-l border-aq-line">
                    <span className="text-[10px] font-bold text-aq-blue uppercase tracking-wider bg-aq-blue-soft px-2 py-0.5 rounded-full">Dieta</span>
                  </th>
                  <th colSpan={realCols} className="text-center py-2 px-1 border-l border-aq-line">
                    <span className="text-[10px] font-bold text-aq-green uppercase tracking-wider bg-aq-green-soft px-2 py-0.5 rounded-full">Real</span>
                  </th>
                </tr>

                {/* Fila 2: sub-columnas */}
                <tr className="border-b border-aq-line bg-aq-raised">
                  <th className="sticky left-0 bg-aq-raised z-10 px-3 py-1.5 w-12" />

                  {/* SOBRANTE */}
                  {sobVar === 'balde' ? (
                    <SubTh label="Balde" border />
                  ) : (
                    <>
                      <SubTh label="Tolva" border />
                      <SubTh label="Balde" />
                      <SubTh label="Total" muted />
                    </>
                  )}

                  {/* DIETA */}
                  <SubTh label={`Tolva\n${calMajorLabel}`} border />
                  {is2CalTolva && (
                    <SubTh label={`Tolva\n${calMinorLabel}`} accent />
                  )}
                  <SubTh label={`Balde\n${calMajorLabel}`} />
                  {is2Cal && (
                    <>
                      <SubTh label={`Balde\n${calMinorLabel}`} />
                      <SubTh label={`Total\n${calMajorLabel}`} accent />
                    </>
                  )}
                  <SubTh label="Total" muted />

                  {/* REAL */}
                  <SubTh label={`Tolva\n${calMajorLabel}`} border />
                  {is2CalTolva && (
                    <SubTh label={`Tolva\n${calMinorLabel}`} />
                  )}
                  <SubTh label={`Balde\n${calMajorLabel}`} />
                  {is2Cal && (
                    <SubTh label={`Balde\n${calMinorLabel}`} />
                  )}
                  <SubTh label="Total" muted />
                </tr>
              </thead>

              <tbody>
                {FF_TK_IDS.map((tk, idx) => {
                  const cell       = rows[tk] ?? {}
                  const sobTot     = sobranteTotal(cell, sobVar)
                  const dietTot    = dietaTotal(cell, dietVar)
                  const dietMajTot = is2Cal ? dietaTotalMajor(cell, majorIdx) : null
                  const { realTolva, realTolva2, realBal1, realBal2, realTotal } =
                    computeReal(cell, sobVar, dietVar, cal1Pct, cal2Pct)

                  return (
                    <tr key={tk} className={`border-b border-aq-line ${idx % 2 === 1 ? 'bg-aq-raised' : 'bg-aq-surface'}`}>
                      <td className="sticky left-0 z-10 px-3 py-1.5 font-bold text-[12px] text-aq-blue whitespace-nowrap bg-inherit">
                        {tk}
                      </td>

                      {/* SOBRANTE */}
                      {sobVar === 'balde' ? (
                        <td className="px-1 py-1 border-l border-aq-line min-w-[64px]">
                          <CellInput value={cell.sobrante_balde_kg} onChange={v => setCell(tk, 'sobrante_balde_kg', v)} editing={editing} />
                        </td>
                      ) : (
                        <>
                          <td className="px-1 py-1 border-l border-aq-line min-w-[64px]">
                            <CellInput value={cell.sobrante_tolva_kg} onChange={v => setCell(tk, 'sobrante_tolva_kg', v)} editing={editing} />
                          </td>
                          <td className="px-1 py-1 min-w-[64px]">
                            <CellInput value={cell.sobrante_balde_kg} onChange={v => setCell(tk, 'sobrante_balde_kg', v)} editing={editing} />
                          </td>
                          <td className="px-1 py-1 min-w-[64px]">
                            <CalcCell value={sobTot} />
                          </td>
                        </>
                      )}

                      {/* DIETA */}
                      <td className="px-1 py-1 border-l border-aq-line min-w-[64px]">
                        <CellInput value={cell.dieta_tolva_kg} onChange={v => setCell(tk, 'dieta_tolva_kg', v)} editing={editing} />
                      </td>
                      {is2CalTolva && (
                        <td className="px-1 py-1 min-w-[64px] bg-indigo-50/40">
                          <CellInput value={cell.dieta_tolva_cal2_kg} onChange={v => setCell(tk, 'dieta_tolva_cal2_kg', v)} editing={editing} />
                        </td>
                      )}
                      <td className="px-1 py-1 min-w-[64px]">
                        <CellInput value={cell.dieta_balde_cal1_kg} onChange={v => setCell(tk, 'dieta_balde_cal1_kg', v)} editing={editing} />
                      </td>
                      {is2Cal && (
                        <>
                          <td className="px-1 py-1 min-w-[64px]">
                            <CellInput value={cell.dieta_balde_cal2_kg} onChange={v => setCell(tk, 'dieta_balde_cal2_kg', v)} editing={editing} />
                          </td>
                          <td className="px-1 py-1 min-w-[64px] bg-indigo-50/40">
                            <CalcCell value={dietMajTot} />
                          </td>
                        </>
                      )}
                      <td className="px-1 py-1 min-w-[64px]">
                        <CalcCell value={dietTot} />
                      </td>

                      {/* REAL */}
                      <td className="px-1 py-1 border-l border-aq-line min-w-[64px]">
                        <CalcCell value={realTolva} positive />
                      </td>
                      {is2CalTolva && (
                        <td className="px-1 py-1 min-w-[64px]">
                          <CalcCell value={realTolva2} positive />
                        </td>
                      )}
                      <td className="px-1 py-1 min-w-[64px]">
                        <CalcCell value={realBal1} positive />
                      </td>
                      {is2Cal && (
                        <td className="px-1 py-1 min-w-[64px]">
                          <CalcCell value={realBal2} positive />
                        </td>
                      )}
                      <td className="px-1 py-1 min-w-[64px]">
                        <CalcCell value={realTotal} positive />
                      </td>
                    </tr>
                  )
                })}

                <TotalsRow
                  rows={rows} sobVar={sobVar} dietVar={dietVar}
                  cal1Pct={cal1Pct} cal2Pct={cal2Pct} majorIdx={majorIdx}
                />
              </tbody>
            </table>
          </div>

          {/* Leyenda */}
          <div className="px-4 py-2.5 border-t border-aq-line flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span className="text-[10px] text-aq-muted">Sobrante — ingresar manualmente</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-400" />
              <span className="text-[10px] text-aq-muted">Dieta — pauta del turno</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="text-[10px] text-aq-muted">Real — calculado automáticamente</span>
            </div>
            {is2Cal && (
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-300" />
                <span className="text-[10px] text-aq-muted">Total {calMajorLabel} — tolva + balde del calibre mayor</span>
              </div>
            )}
          </div>
        </div>

        {editing && (
          <button onClick={handleSave} disabled={saving}
            className="w-full py-3.5 bg-aq-action text-white text-[15px] font-semibold rounded-full shadow-sm active:bg-aq-action-hover disabled:opacity-50 transition-colors">
            {saving ? 'Guardando…' : 'Guardar plan'}
          </button>
        )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── TotalsRow ─────────────────────────────────────────────

function TotalsRow({
  rows, sobVar, dietVar, cal1Pct, cal2Pct, majorIdx,
}: {
  rows: Record<FfTkId, PlanRowCell>
  sobVar: SobranteVariant; dietVar: DietaVariant
  cal1Pct: string; cal2Pct: string; majorIdx: 1 | 2
}) {
  const is2Cal      = dietVar === '2_calibres'      || dietVar === '2_calibres_ambos'
  const is2CalTolva = dietVar === '2_calibres_tolva' || dietVar === '2_calibres_ambos'

  function sumCol(fn: (tk: FfTkId) => number | null): number | null {
    let total: number | null = null
    FF_TK_IDS.forEach(tk => {
      const v = fn(tk)
      if (v !== null) total = r3((total ?? 0) + v)
    })
    return total
  }

  // Sobrante
  const sobTolva = sobVar === 'balde_tolva' ? sumCol(tk => toN(rows[tk]?.sobrante_tolva_kg) ?? null) : null
  const sobBalde = sumCol(tk => toN(rows[tk]?.sobrante_balde_kg) ?? null)
  const sobTot   = sobVar === 'balde' ? sobBalde
    : (sobBalde !== null || sobTolva !== null ? r3((sobTolva ?? 0) + (sobBalde ?? 0)) : null)

  // Dieta
  const dTolva  = sumCol(tk => toN(rows[tk]?.dieta_tolva_kg) ?? null)
  const dTolva2 = is2CalTolva ? sumCol(tk => toN(rows[tk]?.dieta_tolva_cal2_kg) ?? null) : null
  const dBal1   = sumCol(tk => toN(rows[tk]?.dieta_balde_cal1_kg) ?? null)
  const dBal2   = is2Cal ? sumCol(tk => toN(rows[tk]?.dieta_balde_cal2_kg) ?? null) : null
  const dMajTot = is2Cal ? sumCol(tk => dietaTotalMajor(rows[tk] ?? {}, majorIdx)) : null
  const dTot    = [dTolva, dTolva2, dBal1, dBal2].filter(v => v !== null).length > 0
    ? r3([(dTolva ?? 0), (dTolva2 ?? 0), (dBal1 ?? 0), (dBal2 ?? 0)].reduce((a, b) => a + b, 0)) : null

  // Real
  const rTolva  = sumCol(tk => computeReal(rows[tk] ?? {}, sobVar, dietVar, cal1Pct, cal2Pct).realTolva)
  const rTolva2 = is2CalTolva ? sumCol(tk => computeReal(rows[tk] ?? {}, sobVar, dietVar, cal1Pct, cal2Pct).realTolva2) : null
  const rBal1   = sumCol(tk => computeReal(rows[tk] ?? {}, sobVar, dietVar, cal1Pct, cal2Pct).realBal1)
  const rBal2   = is2Cal ? sumCol(tk => computeReal(rows[tk] ?? {}, sobVar, dietVar, cal1Pct, cal2Pct).realBal2) : null
  const rTot    = sumCol(tk => computeReal(rows[tk] ?? {}, sobVar, dietVar, cal1Pct, cal2Pct).realTotal)

  const td = 'px-1 py-2 text-center'
  const bl = 'border-l border-aq-line'

  return (
    <tr className="border-t-2 border-aq-line bg-aq-raised">
      <td className="sticky left-0 bg-aq-raised z-10 px-3 py-2 text-[10px] font-bold text-aq-muted uppercase tracking-wider whitespace-nowrap">
        Total
      </td>

      {/* Sobrante */}
      {sobVar === 'balde' ? (
        <td className={`${td} ${bl}`}><CalcCell value={sobBalde} /></td>
      ) : (
        <>
          <td className={`${td} ${bl}`}><CalcCell value={sobTolva} /></td>
          <td className={td}><CalcCell value={sobBalde} /></td>
          <td className={td}><CalcCell value={sobTot} /></td>
        </>
      )}

      {/* Dieta */}
      <td className={`${td} ${bl}`}><CalcCell value={dTolva} /></td>
      {is2CalTolva && (
        <td className={`${td} bg-indigo-50/40`}><CalcCell value={dTolva2} /></td>
      )}
      <td className={td}><CalcCell value={dBal1} /></td>
      {is2Cal && (
        <>
          <td className={td}><CalcCell value={dBal2} /></td>
          <td className={`${td} bg-indigo-50/40`}><CalcCell value={dMajTot} /></td>
        </>
      )}
      <td className={td}><CalcCell value={dTot} /></td>

      {/* Real */}
      <td className={`${td} ${bl}`}><CalcCell value={rTolva} positive /></td>
      {is2CalTolva && (
        <td className={td}><CalcCell value={rTolva2} positive /></td>
      )}
      <td className={td}><CalcCell value={rBal1} positive /></td>
      {is2Cal && (
        <td className={td}><CalcCell value={rBal2} positive /></td>
      )}
      <td className={td}><CalcCell value={rTot} positive /></td>
    </tr>
  )
}

// ── tableMinWidth ─────────────────────────────────────────

function tableMinWidth(sobVar: SobranteVariant, dietVar: DietaVariant): string {
  const sobCols  = sobVar === 'balde' ? 1 : 3
  const dietCols = dietVar === '1_calibre'       ? 3
                 : dietVar === '2_calibres_tolva' ? 4
                 : dietVar === '2_calibres_ambos' ? 6
                 : 5
  const realCols = dietVar === '1_calibre'       ? 3
                 : dietVar === '2_calibres_ambos' ? 5
                 : 4
  return `${48 + (sobCols + dietCols + realCols) * 68}px`
}