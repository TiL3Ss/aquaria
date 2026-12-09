'use server'

import { createClient } from '@/db/app-client'
import type { Shift } from '@/types'

export async function searchLogHistory(module: string, from: string, to: string, shift: string, text: string) {
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) throw new Error('No autenticado')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
      from > to || Date.parse(to) - Date.parse(from) > 366 * 86_400_000 ||
      !Number.isFinite(Date.parse(from)) || !Number.isFinite(Date.parse(to))) {
    return { rows: [], error: 'Selecciona un rango válido de hasta un año.' }
  }
  const { data: selected, error: moduleError } = await client.from('modules')
    .select('id').eq('slug', module).eq('active', true).single()
  if (moduleError || !selected) return { rows: [], error: 'No se pudo abrir el módulo.' }
  let query = client.from('logs').select('id, log_date, shift, operator_name, notes')
    .eq('module_id', selected.id).gte('log_date', from).lte('log_date', to)
  if (shift === 'noche' || shift === 'dia' || shift === 'tarde') query = query.eq('shift', shift)
  const { data, error } = await query.order('log_date', { ascending: false }).order('id')
  if (error) return { rows: [], error: 'No se pudo cargar el historial.' }
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const term = normalize(text.trim().slice(0, 200))
  return { rows: (data ?? [])
    .filter(row => !term || normalize(String(row.notes ?? '')).includes(term))
    .map(row => ({
      id: String(row.id), date: String(row.log_date), shift: row.shift as Shift,
      operator: String(row.operator_name ?? ''), notes: String(row.notes ?? ''),
    })) }
}
