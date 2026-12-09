'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { SHIFT_LABELS, type Shift } from '@/types'
import { loadHandoffs, publishHandoff, resolveHandoff } from './handoff-actions'

type Handoffs = Awaited<ReturnType<typeof loadHandoffs>>

export default function ShiftHandoffs({ handoffs, logId, module, canPublish }: {
  handoffs: Handoffs; logId?: string; module: string; canPublish: boolean
}) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [error, setError] = useState('')
  const hasOwn = handoffs.rows.some(row => row.logId === logId)

  function run(action: () => Promise<{ error?: string }>) {
    setError('')
    start(async () => {
      try {
        const result = await action()
        if (result.error) setError(result.error)
        else router.refresh()
      } catch {
        setError('No se pudo actualizar el traspaso.')
      }
    })
  }

  return (
    <section className="aq-panel space-y-3" aria-labelledby="handoff-title">
      <h2 id="handoff-title" className="font-semibold">Traspaso de turno</h2>
      {handoffs.error && <p role="status" className="text-sm text-aq-secondary">Traspaso no disponible.</p>}
      {!handoffs.error && !handoffs.rows.length && <p className="text-sm text-aq-secondary">Sin pendientes de traspaso.</p>}
      {handoffs.rows.map(row => {
        const own = row.logId === logId
        return (
          <article key={row.id} className="space-y-2 rounded-xl bg-aq-raised p-3">
            <Link className="text-sm font-semibold text-aq-blue" href={`/bitacora?module=${encodeURIComponent(module)}&date=${row.date}&shift=${row.shift}`}>
              {row.date} · {SHIFT_LABELS[row.shift as Shift]}
            </Link>
            <p className="whitespace-pre-wrap break-words text-sm">{row.note}</p>
            {row.resolvedAt ? (
              <p className="text-sm text-aq-secondary">Resuelto por {row.resolvedBy} · {new Date(row.resolvedAt).toLocaleString('es-CL', { timeZone: 'America/Punta_Arenas' })}</p>
            ) : own ? <p className="text-sm text-aq-secondary">Pendiente para el próximo turno</p> : (
              <button type="button" className="aq-control" disabled={busy} onClick={() => run(() => resolveHandoff(row.id))}>Marcar como resuelto</button>
            )}
          </article>
        )
      })}
      {canPublish && logId && !hasOwn && !handoffs.error && (
        <button type="button" className="aq-control" disabled={busy} onClick={() => run(() => publishHandoff(logId))}>
          Dejar observación pendiente
        </button>
      )}
      {error && <p role="alert" className="text-sm text-aq-red">{error}</p>}
    </section>
  )
}
