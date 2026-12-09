'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { saveStockMinimum, type BodegaProduct, type StockMinimum } from './actions'

function identity(item: Pick<StockMinimum, 'nombre' | 'calibre' | 'medicado'>) {
  return JSON.stringify([item.nombre, item.calibre, item.medicado])
}

function label(item: Pick<StockMinimum, 'nombre' | 'calibre' | 'medicado'>) {
  return `${item.nombre} · ${item.calibre}${item.medicado ? ' · Medicado' : ''}`
}

export default function StockMinimums({ products, initial }: { products: BodegaProduct[]; initial: StockMinimum[] | null }) {
  const [minimums, setMinimums] = useState(initial ?? [])
  const [selected, setSelected] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [busy, start] = useTransition()

  if (initial === null) return null
  const groups = new Map([...products, ...minimums].map(item => [identity(item), item]))
  const counts = new Map<string, number>()
  for (const item of products) {
    const key = identity(item)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const alerts = minimums.filter(item => item.minimum > 0 && (counts.get(identity(item)) ?? 0) <= item.minimum)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const item = groups.get(selected)
    if (!item || amount === '') return
    setError('')
    const next = { nombre: item.nombre, calibre: item.calibre, medicado: item.medicado, minimum: Number(amount) }
    start(async () => {
      try {
        const result = await saveStockMinimum(next)
        if (result.error) setError(result.error)
        else setMinimums(previous => [...previous.filter(entry => identity(entry) !== selected), next])
      } catch {
        setError('No se pudo guardar el mínimo.')
      }
    })
  }

  return (
    <details className="aq-panel" open={alerts.length ? true : undefined}>
      <summary className="cursor-pointer font-semibold">
        Stock mínimo{alerts.length > 0 && ` · ${alerts.length} alertas`}
      </summary>
      {alerts.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-aq-amber">
          {alerts.map(item => <li key={identity(item)}>{label(item)} · {counts.get(identity(item)) ?? 0} registros, mínimo {item.minimum}</li>)}
        </ul>
      )}
      {groups.size > 0 && (
        <form method="post" onSubmit={save} className="mt-3 flex flex-wrap items-end gap-2">
          <label className="grid w-full min-w-0 gap-1 sm:w-auto">
            Insumo
            <select className="aq-control w-full min-w-0" value={selected} required disabled={busy} onChange={event => {
              const key = event.target.value
              setSelected(key)
              const configured = minimums.find(item => identity(item) === key)
              setAmount(configured ? String(configured.minimum) : '')
            }}>
              <option value="">Seleccionar</option>
              {[...groups].map(([key, item]) => <option key={key} value={key}>{label(item)}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1">
            Mínimo (registros)
            <input type="number" className="aq-control w-36" min="0" step="1" max="10000" required disabled={busy}
              value={amount} onChange={event => setAmount(event.target.value)} />
          </label>
          <button type="submit" className="aq-control" disabled={busy}>{busy ? 'Guardando…' : 'Guardar mínimo'}</button>
          {error && <p role="alert" className="text-sm text-aq-red">{error}</p>}
        </form>
      )}
    </details>
  )
}
