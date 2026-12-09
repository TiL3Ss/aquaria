// src/app/bitacora/page.tsx

import { redirect }     from 'next/navigation'
import { createClient } from '@/db/app-client'
import { getLog, getChecklistConfig } from '@/app/dashboard/actions'
import { loadHandoffs } from './handoff-actions'
import BitacoraClient   from './BitacoraClient'
import type { Shift }   from '@/types'

interface Props {
  searchParams: Promise<{
    module?: string
    date?:   string
    shift?:  string
    history?: string
    mode?:   string
  }>
}

export default async function BitacoraPage({ searchParams }: Props) {
  const params   = await searchParams
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: profile } = await supabase
    .from('profiles').select('full_name').eq('id', user.id).single()

  const moduleSlug = params.module ?? 'hat'
  const date   = params.date   ?? new Date().toISOString().split('T')[0]
  const shift  = (params.shift ?? 'dia') as Shift
  const mode   = (params.mode  ?? 'view') as 'view' | 'create'

  const [logFull, checklistConfig, handoffs] = await Promise.all([
    mode !== 'create' ? getLog(moduleSlug, date, shift) : null,
    getChecklistConfig(moduleSlug),
    loadHandoffs(moduleSlug, date, shift),
  ])

  return (
    <BitacoraClient
      key={JSON.stringify([user.id, moduleSlug, date, shift, mode])}
      logFull={logFull}
      handoffs={handoffs}
      module={moduleSlug}
      date={date}
      shift={shift}
      mode={mode}
      operatorName={profile?.full_name ?? ''}
      checklistConfig={checklistConfig}
      currentUserId={user.id}
      historyRecord={params.history}
    />
  )
}