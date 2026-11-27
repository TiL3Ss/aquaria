import { and, desc, eq, gt, gte, inArray, isNull, lte, sql } from 'drizzle-orm'
import { usesTurso } from '@/db/queries'
import { getDb } from '@/db'
import type { EstanquePayload, MuestreoConfigPayload } from '@/app/dashboard/muestreo-actions'
import { muestreo_sessions as sessions, muestreo_estanques as tanks, muestreo_filas as fish } from '../../turso-fase1/src/db/schema'

export function useTursoMuestreo() {
  return usesTurso() || process.env.AQUARIA_TURSO_MUESTREO === 'true'
}

type Session = typeof sessions.$inferSelect

async function withTanks(session: Session | undefined) {
  if (!session) return null
  const db = getDb()
  const savedTanks = await db.select().from(tanks).where(eq(tanks.session_id, session.id)).orderBy(tanks.sort_order)
  const rows = savedTanks.length
    ? await db.select().from(fish).where(and(inArray(fish.estanque_id, savedTanks.map(tank => tank.id)), gt(fish.numero_pez, 0))).orderBy(fish.numero_pez)
    : []
  return { session, estanques: savedTanks.map(tank => ({ ...tank, peces: rows.filter(row => row.estanque_id === tank.id) })) }
}

export async function loadTursoMuestreo(userId: string, filter: { id: string } | { slug: string; date: string }, attachLegacy = false): ReturnType<typeof withTanks> {
  const db = getDb()
  const owner = eq(sessions.created_by, userId)
  const condition = 'id' in filter
    ? eq(sessions.id, filter.id)
    : and(eq(sessions.module_slug, filter.slug), eq(sessions.session_date, filter.date))
  const [session] = await db.select().from(sessions).where(condition).limit(1)
  if (session || !attachLegacy || 'id' in filter) return withTanks(session)

  const [legacy] = await db.select().from(sessions).where(and(
    owner, eq(sessions.session_date, filter.date), isNull(sessions.module_slug),
  )).orderBy(desc(sessions.created_at)).limit(1)
  if (!legacy) return null

  const [attached] = await db.update(sessions).set({ module_slug: filter.slug }).where(and(
    owner, eq(sessions.id, legacy.id), isNull(sessions.module_slug),
    sql`not exists (select 1 from muestreo_sessions where module_slug = ${filter.slug} and session_date = ${filter.date})`,
  )).returning()
  return attached ? withTanks(attached) : loadTursoMuestreo(userId, filter)
}

export function listTursoMuestreo(slug: string, from: string, to: string) {
  return getDb().select({ session_date: sessions.session_date }).from(sessions).where(and(
    eq(sessions.module_slug, slug),
    gte(sessions.session_date, from), lte(sessions.session_date, to),
  ))
}

function numeric(value: string, parse: (value: string) => number) {
  const number = parse(value)
  return Number.isFinite(number) ? number : null
}

export async function saveTursoMuestreo(userId: string, payload: {
  moduleSlug: string
  sessionDate: string
  config: MuestreoConfigPayload
  estanques: EstanquePayload[]
  sessionId?: string | null
}) {
  const { moduleSlug, sessionDate, config, estanques, sessionId } = payload
  const updated_at = new Date().toISOString()
  const settings = {
    con_operculos: config.con_operculos, peso_unit: config.peso_unidad,
    cantidad_estanques: config.cantidad_estanques,
    peces_por_estanque: estanques[0]?.peces.length ?? 200, updated_at,
  }
  return getDb().transaction(async tx => {
    const [session] = sessionId
      ? await tx.update(sessions).set(settings).where(eq(sessions.id, sessionId)).returning({ id: sessions.id })
      : await tx.insert(sessions).values({ ...settings, module_slug: moduleSlug, session_date: sessionDate, created_by: userId })
        .onConflictDoUpdate({ target: [sessions.module_slug, sessions.session_date], set: settings })
        .returning({ id: sessions.id })
    if (!session) return { error: 'No se encontró la sesión de muestreo' }

    for (const tank of estanques) {
      const values = {
        numero_estanque: tank.numero_estanque || String(tank.orden),
        fecha: tank.fecha || sessionDate, grupo: tank.grupo || null,
        responsable: tank.responsable || '', observaciones: tank.observaciones || null, updated_at,
      }
      const [saved] = await tx.insert(tanks).values({ ...values, session_id: session.id, sort_order: tank.orden })
        .onConflictDoUpdate({ target: [tanks.session_id, tanks.sort_order], set: values })
        .returning({ id: tanks.id })
      const rows = tank.peces.filter(pez => pez.peso !== '').map(pez => {
        const withOpercula = config.con_operculos && pez.numero <= 50
        return {
          estanque_id: saved.id, numero_pez: pez.numero, peso: numeric(pez.peso, parseFloat),
          op_izq: withOpercula ? numeric(pez.op_izq, value => parseInt(value, 10)) : null,
          op_der: withOpercula ? numeric(pez.op_der, value => parseInt(value, 10)) : null,
          observaciones: null,
        }
      })
      for (let offset = 0; offset < rows.length; offset += 100) {
        await tx.insert(fish).values(rows.slice(offset, offset + 100)).onConflictDoUpdate({
          target: [fish.estanque_id, fish.numero_pez],
          set: { peso: sql`excluded.peso`, op_izq: sql`excluded.op_izq`, op_der: sql`excluded.op_der`, observaciones: null },
        })
      }
    }
    return { sessionId: session.id }
  })
}

export async function deleteTursoMuestreo(userId: string, sessionId: string) {
  const removed = await getDb().delete(sessions).where(and(eq(sessions.created_by, userId), eq(sessions.id, sessionId))).returning({ id: sessions.id })
  return removed.length ? {} : { error: 'No tienes permiso para eliminar este muestreo' }
}
