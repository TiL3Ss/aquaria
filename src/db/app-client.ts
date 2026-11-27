import { cache } from 'react'
import { headers } from 'next/headers'
import { getAuth } from '@/lib/auth'
import { createClient as createSupabaseClient } from '@/utils/supabase/server'
import { getDb } from '@/db'
import { tursoQueries, usesTurso } from '@/db/queries'

type AppClient = Awaited<ReturnType<typeof createSupabaseClient>>

const getTursoUser = cache(async () => {
  const session = await getAuth().api.getSession({ headers: await headers() })
  return session?.user ?? null
})

export function usesTursoAuth() {
  return usesTurso() && process.env.AQUARIA_AUTH_BACKEND === 'better-auth'
}

export async function createClient(): Promise<AppClient> {
  if (!usesTurso()) return createSupabaseClient()
  const user = usesTursoAuth()
    ? await getTursoUser()
    : (await (await createSupabaseClient()).auth.getUser()).data.user
  return {
    ...tursoQueries(user?.id),
    auth: { getUser: async () => ({ data: { user } }) },
  } as unknown as AppClient
}

export async function withDataWrite<T>(client: AppClient, run: (client: AppClient) => Promise<T>): Promise<T> {
  if (!usesTurso()) return run(client)
  const { data: { user } } = await client.auth.getUser()
  if (!user) throw new Error('No autenticado')
  const tx = await getDb().$client.transaction('write')
  try {
    const scoped = { ...client, ...tursoQueries(user.id, tx, true) } as unknown as AppClient
    const result = await run(scoped)
    if (result && typeof result === 'object' && 'error' in result && result.error) {
      await tx.rollback()
    } else {
      await tx.commit()
    }
    return result
  } catch (error) {
    if (!tx.closed) await tx.rollback()
    throw error
  } finally {
    tx.close()
  }
}

export function dataWriteError(error: unknown) {
  const code = (error as { code?: string } | null)?.code
  if (code?.includes('UNIQUE') || (error instanceof Error && error.message.includes('UNIQUE constraint failed'))) {
    return 'Ya existe un registro con esos datos'
  }
  console.error('Error de escritura en Aquaria', error)
  return 'No se pudieron guardar los cambios'
}
