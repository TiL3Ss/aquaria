'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { SHIFT_LABELS } from '@/types'
import { searchLogHistory } from './actions'

type Filters = { from: string; to: string; shift: string; text: string }
type Result = Awaited<ReturnType<typeof searchLogHistory>>

function initialFilters(): Filters {
  const now = new Date()
  const start = new Date(now)
  start.setDate(start.getDate() - 29)
  const format = (date: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Punta_Arenas' }).format(date)
  return { from: format(start), to: format(now), shift: '', text: '' }
}

export default function HistoryClient({ module, userId, record }: { module: string; userId: string; record?: string }) {
  const key = JSON.stringify(['aquaria-history', userId, module])
  const [filters, setFilters] = useState(initialFilters)
  const [applied, setApplied] = useState<Filters | null>(null)
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    let saved = initialFilters()
    try {
      const raw = sessionStorage.getItem(key)
      if (raw) saved = JSON.parse(raw)
    } catch { /* Search remains usable without session storage. */ }
    let current = true
    queueMicrotask(() => {
      if (!current) return
      setFilters(saved)
      setApplied(saved)
    })
    return () => { current = false }
  }, [key])

  useEffect(() => {
    if (!applied) return
    let current = true
    searchLogHistory(module, applied.from, applied.to, applied.shift, applied.text)
      .then(data => { if (current) setResult(data) })
      .catch(() => { if (current) setResult({ rows: [], error: 'No se pudo cargar el historial.' }) })
    return () => { current = false }
  }, [module, applied])

  useEffect(() => {
    if (!result || !record) return
    document.getElementById(`registro-${record}`)?.scrollIntoView({ block: 'center' })
  }, [result, record])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try { sessionStorage.setItem(key, JSON.stringify(filters)) } catch { /* Filtering still works. */ }
    setResult(null)
    setApplied({ ...filters })
  }

  return (
    <main className="aq-wide min-w-0 space-y-4 py-5">
      <Link className="aq-control" href={`/dashboard?module=${module}`}>Volver al módulo</Link>
      <h1 className="text-xl font-bold text-aq-ink">Historial de bitácoras</h1>
      <search>
        <form onSubmit={submit} className="aq-panel grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1">Desde
            <input className="aq-control w-full min-w-0" type="date" required value={filters.from}
              onChange={e => setFilters({ ...filters, from: e.target.value })} />
          </label>
          <label className="grid min-w-0 gap-1">Hasta
            <input className="aq-control w-full min-w-0" type="date" required min={filters.from} value={filters.to}
              onChange={e => setFilters({ ...filters, to: e.target.value })} />
          </label>
          <label className="grid min-w-0 gap-1">Turno
            <select className="aq-control w-full min-w-0" value={filters.shift}
              onChange={e => setFilters({ ...filters, shift: e.target.value })}>
              <option value="">Todos</option>
              {Object.entries(SHIFT_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1">Observaciones
            <input className="aq-control w-full min-w-0" type="search" maxLength={200} value={filters.text}
              onChange={e => setFilters({ ...filters, text: e.target.value })} />
          </label>
          <button type="submit" className="aq-control justify-self-start">Buscar</button>
        </form>
      </search>
      {!result && <p role="status">Cargando historial…</p>}
      {result?.error && <p role="alert" className="text-aq-red">{result.error}</p>}
      {result && !result.error && (
        <>
          <p role="status" className="text-aq-secondary">{result.rows.length} registros</p>
          <ul className="space-y-2">
            {result.rows.map(row => (
              <li key={row.id} id={`registro-${row.id}`}>
                <Link className="aq-panel block min-w-0 break-words" href={`/bitacora?module=${module}&date=${row.date}&shift=${row.shift}&history=${encodeURIComponent(row.id)}`}>
                  <span className="block font-semibold">{row.date} · {SHIFT_LABELS[row.shift]}</span>
                  {row.operator && <span className="block text-sm text-aq-secondary">{row.operator}</span>}
                  {row.notes && <span className="line-clamp-2 text-sm">{row.notes}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}
