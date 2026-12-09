'use server'

import { revalidatePath } from 'next/cache'
import { createClient, withDataWrite } from '@/db/app-client'
import type { Shift } from '@/types'

const shiftOrder: Record<string, number> = { noche: 0, dia: 1, tarde: 2 }

export async function loadHandoffs(module: string, date: string, shift: Shift) {
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) return { rows: [], error: true }
  const { data: selected } = await client.from('modules').select('id').eq('slug', module).single()
  if (!selected) return { rows: [], error: true }
  const { data, error } = await client.from('shift_handoffs').select('*')
    .eq('module_id', selected.id).lte('source_date', date).order('source_date', { ascending: false })
  if (error) return { rows: [], error: true }
  return { rows: (data ?? [])
    .filter(row => row.source_date === date && row.source_shift === shift ||
      !row.resolved_at && (row.source_date < date || shiftOrder[row.source_shift] < shiftOrder[shift]))
    .map(row => ({
      id: String(row.id), logId: String(row.log_id), date: String(row.source_date), shift: row.source_shift as Shift,
      note: String(row.note), resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
      resolvedBy: row.resolved_by_name ? String(row.resolved_by_name) : null,
    })), error: false }
}

export async function publishHandoff(logId: string) {
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) return { error: 'No autenticado.' }
  try {
    const result = await withDataWrite(client, async db => {
      const { data: log } = await db.from('logs').select('*').eq('id', logId).eq('user_id', user.id).single()
      if (!log?.notes?.trim()) return { error: 'Guarda una observación propia antes de marcarla como pendiente.' }
      const { error } = await db.from('shift_handoffs').insert({
        log_id: log.id, module_id: log.module_id, source_date: log.log_date, source_shift: log.shift, note: log.notes.trim(),
      })
      return error ? { error: 'No se pudo marcar el pendiente.' } : {}
    })
    if (!result.error) revalidatePath('/bitacora')
    return result
  } catch {
    return { error: 'No se pudo marcar el pendiente. Comprueba si ya existe.' }
  }
}

export async function resolveHandoff(id: string) {
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) return { error: 'No autenticado.' }
  const { data: profile } = await client.from('profiles').select('full_name').eq('id', user.id).single()
  if (!profile) return { error: 'No se encontró tu perfil.' }
  const { error } = await client.from('shift_handoffs').update({
    resolved_at: new Date().toISOString(), resolved_by: user.id, resolved_by_name: profile.full_name,
  }).eq('id', id).is('resolved_at', null)
  if (error) return { error: 'No se pudo resolver el pendiente.' }
  revalidatePath('/bitacora')
  return {}
}
