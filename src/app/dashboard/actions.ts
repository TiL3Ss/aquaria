'use server'

import { hatcheryDb } from '@/db/hatchery'
import { usesTursoAuth } from '@/db/app-client'
import { listTursoMuestreo, useTursoMuestreo as usesTursoMuestreo } from '@/db/muestreo'
import { revalidatePath } from 'next/cache'
import { redirect }        from 'next/navigation'
import { createClient, dataWriteError, withDataWrite }    from '@/db/app-client'
import type { Shift, LogFull, CustomChecklistTask } from '@/types'
import { encodeReadings } from '@/lib/ffReadings'
import { CHECKLIST_ITEMS, isFRY, isFF } from '@/types'

/* ─────────────────────────────────────────────────────────
   LOGS
───────────────────────────────────────────────────────── */

export async function getLogsForMonth(
  moduleSlug: string,
  year: number,
  month: number
): Promise<{
  logs: Record<string, Record<Shift, boolean>>
  siembras: Record<string, boolean>
  muestreos: Record<string, boolean>
  nocheDieta: Record<string, boolean>
}> {
  const supabase = await createClient()
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const lastDay = new Date(year, month, 0).getDate()
  const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  const { data: module } = await supabase
    .from('modules').select('id').eq('slug', moduleSlug.toLowerCase()).single()
  if (!module) return { logs: {}, siembras: {}, muestreos: {}, nocheDieta: {} }

  // ── 1. Logs de bitácora ───────────────────────────────────
  const { data: logs } = await supabase
    .from('logs').select('id, log_date, shift')
    .eq('module_id', module.id).gte('log_date', startDate).lte('log_date', endDate)

  const logsResult: Record<string, Record<Shift, boolean>> = {}
  const nocheLogIds: Record<string, string> = {} // date → log_id

  logs?.forEach((log) => {
    if (!logsResult[log.log_date]) {
      logsResult[log.log_date] = { noche: false, dia: false, tarde: false }
    }
    logsResult[log.log_date][log.shift as Shift] = true
    if (log.shift === 'noche') nocheLogIds[log.log_date] = log.id
  })

  // ── 2. Muestreos del módulo en el mes ────────────────────
  let muestreoData: { session_date: string | null }[] | null = null
  if (usesTursoMuestreo()) {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) muestreoData = await listTursoMuestreo(moduleSlug, startDate, endDate)
  } else {
    const { data } = await supabase
      .from('muestreo_sessions')
      .select('session_date')
      .eq('module_slug', moduleSlug)
      .gte('session_date', startDate)
      .lte('session_date', endDate)
    muestreoData = data
  }

  const muestreosResult: Record<string, boolean> = {}
  muestreoData?.forEach((m) => {
    if (m.session_date) muestreosResult[m.session_date] = true
  })

  // ── 3. Turno noche con dieta (solo FF) ───────────────────
  const nocheDietaResult: Record<string, boolean> = {}
  const isFF = moduleSlug.toLowerCase() === 'ff'

  if (isFF && Object.keys(nocheLogIds).length > 0) {
    const logIds = Object.values(nocheLogIds)

    const { data: feedingPlans } = await supabase
      .from('ff_feeding_plan')
      .select('log_id')
      .in('log_id', logIds)

    const planLogIds = new Set(feedingPlans?.map(p => p.log_id) ?? [])

    Object.entries(nocheLogIds).forEach(([date, logId]) => {
      if (planLogIds.has(logId)) nocheDietaResult[date] = true
    })
  }

  const siembras: Record<string, boolean> = {}
  if (moduleSlug === 'hat' && usesTursoAuth()) {
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { rows } = await (await hatcheryDb()).execute({
        sql: "SELECT json_extract(board, '$.log') AS events, json_extract(board, '$.previousSeedings') AS past FROM hatchery_receptions WHERE user_id = ?",
        args: [user.id],
      })
      const row = rows[0]
      if (row) {
        const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago' })
        const events: { label?: string; time: number }[] = JSON.parse(String(row.events))
        const past: number[] = JSON.parse(String(row.past ?? '[]'))
        const times = events.filter(e => /^CH [0-9]+ · PO [0-9]+$/.test(e.label ?? '')).map(e => e.time)
        for (const time of [...past, ...times]) {
          if (!Number.isFinite(new Date(time).getTime())) continue
          const date = dateFormat.format(time)
          if (date >= startDate && date <= endDate) siembras[date] = true
        }
      }
    }
  }
  return { siembras, logs: logsResult, muestreos: muestreosResult, nocheDieta: nocheDietaResult }
}

export async function getLog(moduleSlug: string, date: string, shift: Shift): Promise<LogFull | null> {
  const supabase = await createClient()

  const { data: module } = await supabase
    .from('modules').select('id').eq('slug', moduleSlug.toLowerCase()).single()
  if (!module) return null

  const { data: log } = await supabase
    .from('logs')
    .select('*, profiles(full_name, rut), modules(name, slug)')
    .eq('module_id', module.id).eq('log_date', date).eq('shift', shift).single()
  if (!log) return null

  // Queries base (comunes a todos los módulos)
  const baseQueries = Promise.all([
    supabase.from('log_parameters')     .select('*').eq('log_id', log.id).single(),
    supabase.from('checklist_responses').select('*').eq('log_id', log.id),
    supabase.from('fisicoquimicos')     .select('*').eq('log_id', log.id),
    supabase.from('pozo_readings')      .select('*').eq('log_id', log.id),
  ])

  if (isFRY(moduleSlug)) {
    // Queries adicionales para FRY
    const [
      [{ data: parameters }, { data: checklist }, { data: fisicoquimicos }, { data: pozo }],
      { data: fryNumericParams },
      { data: frySlotHeaders },
      { data: fryTankReadings },
      { data: fryMachineRoom },
    ] = await Promise.all([
      baseQueries,
      supabase.from('fry_numeric_params').select('*').eq('log_id', log.id).order('slot_number'),
      supabase.from('fry_slot_header')   .select('*').eq('log_id', log.id),
      supabase.from('fry_tank_readings') .select('*').eq('log_id', log.id),
      supabase.from('fry_machine_room')  .select('*').eq('log_id', log.id).single(),
    ])

    return {
      log,
      parameters:      parameters     ?? null,
      checklist:       checklist       ?? [],
      fisicoquimicos:  fisicoquimicos  ?? [],
      pozo:            pozo            ?? [],
      fryNumericParams: fryNumericParams ?? [],
      frySlotHeaders:   frySlotHeaders   ?? [],
      fryTankReadings:  fryTankReadings  ?? [],
      fryMachineRoom:   fryMachineRoom   ?? null,
    }
  }

  // Módulos no-FRY
  const [
    { data: parameters },
    { data: checklist },
    { data: fisicoquimicos },
    { data: pozo },
  ] = await baseQueries

  return {
    log,
    parameters:     parameters    ?? null,
    checklist:      checklist      ?? [],
    fisicoquimicos: fisicoquimicos ?? [],
    pozo:           pozo           ?? [],
  }
}

export async function createLog(data: Record<string, unknown>) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const moduleSlug   = data.module_slug   as string
  const date         = data.log_date      as string
  const shift        = data.shift         as Shift
  const operatorName = data.operator_name as string
  const notes        = data.notes         as string

  try {
    const result = await withDataWrite(supabase, async supabase => {
      const { data: module } = await supabase
        .from('modules').select('id').eq('slug', moduleSlug.toLowerCase()).single()
      if (!module) return { error: 'Módulo no encontrado' }

      const { data: log, error: logError } = await supabase
        .from('logs')
        .insert({
          ...(isFF(moduleSlug) && data.ffDraft !== undefined ? { ff_readings: encodeReadings(data.ffDraft) } : {}),
          user_id:              user.id,
          module_id:            module.id,
          log_date:             date,
          shift,
          operator_name:        operatorName,
          notes:                notes || null,
          additional_operators: data.additional_operators as string | null,
        })
        .select().single()

      if (logError) {
        if (logError.code === '23505') return { error: 'Ya existe una bitácora para ese turno' }
        return { error: logError.message }
      }

      // Parámetros base
      await supabase.from('log_parameters').insert({
        log_id:             log.id,
        pump_main_bar:      data.pump_main_bar      as number | null,
        pump_biofilter_bar: data.pump_biofilter_bar as number | null,
        flowmeter_lpm:      data.flowmeter_lpm      as number | null,
        flowmeter_room_lpm: data.flowmeter_room_lpm as number | null,
        buffer_tank_bar:    data.buffer_tank_bar    as number | null,
        water_intake:       data.water_intake       as number | null,
        ozone_pct:          data.ozone_pct          as number | null,
        intake_value:       data.intake_value       as number | null,
        osmosis_value:      data.osmosis_value      as string | null,
        ph_ff:              data.ph_ff              as number | null,
        salinity_ff:        data.salinity_ff        as number | null,
        orp_ff:             data.orp_ff             as number | null,
        bicarbonate_kg:     data.bicarbonate_kg     as number | null,
        chloride_kg:        data.chloride_kg        as number | null,
        well_level:         data.well_level         as string | null,
        chemical_b_kg:      data.chemical_b_kg      as number | null,
        chemical_cc:        data.chemical_cc        as number | null,
        metabisulfite:      data.metabisulfite      as number | null,
        feeding_type:       data.feeding_type       as string | null,
        feeding_amount:     data.feeding_amount     as number | null,
        pozo_intake_m3h: data.pozo_intake_m3h as number | null,
      })
  
      // Checklist
      const checklistKeys = data.checklist_keys as string[]
      if (checklistKeys?.length > 0) {
        await supabase.from('checklist_responses').insert(
          checklistKeys.map(key => ({
            log_id:   log.id,
            item_key: key,
            checked:  (data[`check_${key}`] as boolean) ?? false,
          }))
        )
      }

      // Fisicoquímicos base
      const fqEntries = data.fisicoquimicos as Record<string, unknown>[]
      if (fqEntries?.length > 0) {
        const nonEmptyFq = fqEntries.filter(e =>
          e.o2_saturation !== null || e.dissolved_o2 !== null || e.temperature !== null
        )
        if (nonEmptyFq.length > 0) {
          const { error: fqError } = await supabase.from('fisicoquimicos').insert(
            nonEmptyFq.map(e => ({ ...e, log_id: log.id }))
          )
          if (fqError) console.error('[createLog] Error insertando fisicoquímicos:', fqError.message)
        }
      }

      // Pozo
      const pozoEntries = data.pozo as Record<string, unknown>[]
      if (pozoEntries?.length > 0) {
        const nonEmptyPozo = pozoEntries.filter(e =>
          e.temperature !== null || e.o2_saturation !== null || e.dissolved_o2 !== null
        )
        if (nonEmptyPozo.length > 0) {
          const { error: pozoError } = await supabase.from('pozo_readings').insert(
            nonEmptyPozo.map(e => ({ ...e, log_id: log.id }))
          )
          if (pozoError) console.error('[createLog] Error insertando pozo:', pozoError.message)
        }
      }

      // ── FRY — datos específicos ────────────────────────────────
      if (isFRY(moduleSlug)) {
        // 1. Parámetros numéricos (5 slots)
        const fryNumeric = data.fryNumericParams as Record<string, unknown>[]
        if (fryNumeric?.length > 0) {
          const nonEmpty = fryNumeric.filter(e =>
            e.temperature !== null || e.ph !== null ||
            e.salinity !== null    || e.ozone_pct !== null || e.orp !== null
          )
          if (nonEmpty.length > 0) {
            const { error } = await supabase.from('fry_numeric_params').insert(
              nonEmpty.map(e => ({ ...e, log_id: log.id }))
            )
            if (error) console.error('[createLog] Error insertando fry_numeric_params:', error.message)
          }
        }

        // 2. Encabezados de slot (presión O₂)
        const fryHeaders = data.frySlotHeaders as Record<string, unknown>[]
        if (fryHeaders?.length > 0) {
          const nonEmpty = fryHeaders.filter(e => e.o2_pressure_bar !== null)
          if (nonEmpty.length > 0) {
            const { error } = await supabase.from('fry_slot_header').insert(
              nonEmpty.map(e => ({ ...e, log_id: log.id }))
            )
            if (error) console.error('[createLog] Error insertando fry_slot_header:', error.message)
          }
        }

        // 3. Lecturas por TK
        const fryTanks = data.fryTankReadings as Record<string, unknown>[]
        if (fryTanks?.length > 0) {
          const nonEmpty = fryTanks.filter(e =>
            e.o2_saturation !== null || e.dissolved_o2 !== null ||
            e.tank_intake_m3h !== null || e.base_ml !== null ||
            e.dose_ml !== null || e.fish_behavior !== null || e.feed_loss !== null
          )
          if (nonEmpty.length > 0) {
            const { error } = await supabase.from('fry_tank_readings').insert(
              nonEmpty.map(e => ({ ...e, log_id: log.id }))
            )
            if (error) console.error('[createLog] Error insertando fry_tank_readings:', error.message)
          }
        }

        // 4. Sala de máquinas
        const machineRoom = data.fryMachineRoom as Record<string, unknown> | null
        if (machineRoom && Object.values(machineRoom).some(v => v !== null && v !== undefined)) {
          const { error } = await supabase.from('fry_machine_room').insert({
            log_id: log.id,
            ...machineRoom,
          })
          if (error) console.error('[createLog] Error insertando fry_machine_room:', error.message)
        }
      }
      return {}
    })
    if (result.error) return result
  } catch (error) {
    const message = dataWriteError(error)
    return { error: message === 'Ya existe un registro con esos datos' ? 'Ya existe una bitácora para ese turno' : message }
  }

  revalidatePath('/dashboard')
  return { success: true }
}

export async function updateLog(logId: string, data: Record<string, unknown>) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const moduleSlug = data.module_slug as string | undefined

  try {
    const result = await withDataWrite(supabase, async supabase => {
      const { data: ownedLog } = await supabase.from('logs').select('id,module_id').eq('id', logId).eq('user_id', user.id)
      if (!ownedLog?.length) return { error: 'No tienes permiso para editar esta bitácora' }

      const ff = data.ffDraft !== undefined
      if (ff) {
        const { data: module } = await supabase.from('modules').select('id').eq('slug', 'ff').single()
        if (!module || module.id !== ownedLog[0].module_id) return { error: 'El turno no corresponde a FF' }
      }
      const { error: logError } = await supabase.from('logs')
        .update({
          ...(ff ? { ff_readings: encodeReadings(data.ffDraft) } : {}),
          operator_name:        data.operator_name as string,
          notes:                (data.notes as string) || null,
          additional_operators: data.additional_operators as string | null,
        })
        .eq('id', logId).eq('user_id', user.id)
      if (logError) return { error: logError.message }

      await supabase.from('log_parameters')
        .update({
          pump_main_bar:      data.pump_main_bar      as number | null,
          pump_biofilter_bar: data.pump_biofilter_bar as number | null,
          flowmeter_lpm:      data.flowmeter_lpm      as number | null,
          flowmeter_room_lpm: data.flowmeter_room_lpm as number | null,
          buffer_tank_bar:    data.buffer_tank_bar    as number | null,
          water_intake:       data.water_intake       as number | null,
          ozone_pct:          data.ozone_pct          as number | null,
          intake_value:       data.intake_value       as number | null,
          osmosis_value:      data.osmosis_value      as string | null,
          ph_ff:              data.ph_ff              as number | null,
          salinity_ff:        data.salinity_ff        as number | null,
          orp_ff:             data.orp_ff             as number | null,
          bicarbonate_kg:     data.bicarbonate_kg     as number | null,
          chloride_kg:        data.chloride_kg        as number | null,
          well_level:         data.well_level         as string | null,
          chemical_b_kg:      data.chemical_b_kg      as number | null,
          chemical_cc:        data.chemical_cc        as number | null,
          metabisulfite:      data.metabisulfite      as number | null,
          feeding_type:       data.feeding_type       as string | null,
          feeding_amount:     data.feeding_amount     as number | null,
          pozo_intake_m3h: data.pozo_intake_m3h as number | null,
        })
        .eq('log_id', logId)

      // Checklist
      const checklistKeys = data.checklist_keys as string[]
      if (checklistKeys?.length > 0) {
        await supabase.from('checklist_responses').upsert(
          checklistKeys.map((key) => ({
            log_id:   logId,
            item_key: key,
            checked:  (data[`check_${key}`] as boolean) ?? false,
          })),
          { onConflict: 'log_id,item_key' }
        )
      }

      // Fisicoquímicos base
      const fqEntries = data.fisicoquimicos as Record<string, unknown>[]
      if (fqEntries?.length > 0) {
        const { error: fqError } = await supabase.from('fisicoquimicos').upsert(
          fqEntries.map(e => ({ ...e, log_id: logId })),
          { onConflict: 'log_id,identifier,time_slot' }
        )
        if (fqError) console.error('[updateLog] Error en upsert fisicoquímicos:', fqError.message)
      }

      // Pozo
      const pozoEntries = data.pozo as Record<string, unknown>[]
      if (pozoEntries?.length > 0) {
        const { error: pozoError } = await supabase.from('pozo_readings').upsert(
          pozoEntries.map(e => ({ ...e, log_id: logId })),
          { onConflict: 'log_id,time_slot' }
        )
        if (pozoError) console.error('[updateLog] Error en upsert pozo:', pozoError.message)
      }

      // ── FRY — upserts ─────────────────────────────────────────
      if (moduleSlug && isFRY(moduleSlug)) {
        // 1. Parámetros numéricos
        const fryNumeric = data.fryNumericParams as Record<string, unknown>[]
        if (fryNumeric?.length > 0) {
          const { error } = await supabase.from('fry_numeric_params').upsert(
            fryNumeric.map(e => ({ ...e, log_id: logId })),
            { onConflict: 'log_id,slot_number' }
          )
          if (error) console.error('[updateLog] Error en upsert fry_numeric_params:', error.message)
        }

        // 2. Encabezados de slot
        const fryHeaders = data.frySlotHeaders as Record<string, unknown>[]
        if (fryHeaders?.length > 0) {
          const { error } = await supabase.from('fry_slot_header').upsert(
            fryHeaders.map(e => ({ ...e, log_id: logId })),
            { onConflict: 'log_id,time_slot' }
          )
          if (error) console.error('[updateLog] Error en upsert fry_slot_header:', error.message)
        }

        // 3. Lecturas por TK
        const fryTanks = data.fryTankReadings as Record<string, unknown>[]
        if (fryTanks?.length > 0) {
          const { error } = await supabase.from('fry_tank_readings').upsert(
            fryTanks.map(e => ({ ...e, log_id: logId })),
            { onConflict: 'log_id,time_slot,identifier' }
          )
          if (error) console.error('[updateLog] Error en upsert fry_tank_readings:', error.message)
        }

        // 4. Sala de máquinas
        const machineRoom = data.fryMachineRoom as Record<string, unknown> | null
        if (machineRoom) {
          const { error } = await supabase.from('fry_machine_room').upsert(
            { ...machineRoom, log_id: logId },
            { onConflict: 'log_id' }
          )
          if (error) console.error('[updateLog] Error en upsert fry_machine_room:', error.message)
        }
      }
      return {}
    })
    if (result.error) return result
  } catch (error) {
    return { error: dataWriteError(error) }
  }

  revalidatePath('/bitacora')
  return { success: true }
}

export async function deleteLog(logId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const { error } = await supabase.from('logs').delete().eq('id', logId).eq('user_id', user.id)
  if (error) return { error: error.message }

  revalidatePath('/dashboard')
  redirect('/dashboard')
}

/* ─────────────────────────────────────────────────────────
   CHECKLIST MODULE CONFIG
───────────────────────────────────────────────────────── */

export type ChecklistConfigItem = {
  id:         string
  item_key:   string
  label:      string
  is_default: boolean
  active:     boolean
  sort_order: number | null
}

export async function getChecklistConfig(moduleSlug: string): Promise<ChecklistConfigItem[]> {
  const supabase = await createClient()

  const load = () => supabase.from('checklist_module_config')
    .select('*')
    .eq('module_slug', moduleSlug)
    .order('sort_order', { ascending: true, nullsFirst: false })

  const { data: existing } = await load()
  if (existing && existing.length > 0) return existing

  const BASE_ITEMS = [
    ...CHECKLIST_ITEMS.generales,
    ...CHECKLIST_ITEMS.mantenimiento,
    ...CHECKLIST_ITEMS.equipos,
  ]
  const { data: inserted } = await supabase
    .from('checklist_module_config')
    .insert(BASE_ITEMS.map(item => ({
      module_slug: moduleSlug,
      item_key:    item.key,
      label:       item.label,
      is_default:  true,
      active:      true,
    })))
    .select()

  return inserted ?? (await load()).data ?? []
}

export async function updateChecklistConfigItem(id: string, label: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('checklist_module_config').update({ label: label.trim() }).eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/bitacora')
  return {}
}

export async function toggleChecklistConfigItem(id: string, active: boolean): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase
    .from('checklist_module_config').update({ active }).eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/bitacora')
  return {}
}

export async function addChecklistConfigItem(moduleSlug: string, label: string): Promise<{ error?: string; data?: ChecklistConfigItem }> {
  const supabase = await createClient()
  const key = `custom_${moduleSlug}_${Date.now()}`
  const { data, error } = await supabase
    .from('checklist_module_config')
    .insert({ module_slug: moduleSlug, item_key: key, label: label.trim(), is_default: false, active: true })
    .select().single()
  if (error) return { error: error.message }
  revalidatePath('/bitacora')
  return { data }
}

export async function deleteChecklistConfigItem(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase.from('checklist_module_config').delete().eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/bitacora')
  return {}
}

export async function reorderChecklistConfig(
  orderedIds: string[]
): Promise<{ error?: string }> {
  const supabase = await createClient()
  try {
    const result = await withDataWrite(supabase, async supabase => {
      for (const [index, id] of orderedIds.entries()) {
        const { error } = await supabase.from('checklist_module_config')
          .update({ sort_order: index }).eq('id', id)
        if (error) return { error: error.message }
      }
      return {}
    })
    if (result.error) return result
  } catch (error) {
    return { error: dataWriteError(error) }
  }
  revalidatePath('/bitacora')
  return {}
}

/* ─────────────────────────────────────────────────────────
   CUSTOM CHECKLIST TASKS — legacy
───────────────────────────────────────────────────────── */

export async function getCustomChecklistTasks(): Promise<CustomChecklistTask[]> {
  const supabase = await createClient()
  const { data } = await supabase.from('checklist_custom_tasks').select('*').order('created_at', { ascending: true })
  return data ?? []
}

export async function addCustomChecklistTask(label: string): Promise<{ error?: string; data?: CustomChecklistTask }> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('checklist_custom_tasks').insert({ key: `custom_${Date.now()}`, label: label.trim() }).select().single()
  if (error) return { error: error.message }
  revalidatePath('/', 'layout')
  return { data }
}

export async function updateCustomChecklistTask(id: string, label: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase.from('checklist_custom_tasks').update({ label: label.trim() }).eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/', 'layout')
  return {}
}

export async function deleteCustomChecklistTask(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase.from('checklist_custom_tasks').delete().eq('id', id)
  if (error) return { error: error.message }
  revalidatePath('/', 'layout')
  return {}
}

/* ─────────────────────────────────────────────────────────
   HELPERS INTERNOS
───────────────────────────────────────────────────────── */

function parseNum(val: FormDataEntryValue | null): number | null {
  if (!val || val === '') return null
  const n = parseFloat(val as string)
  return isNaN(n) ? null : n
}