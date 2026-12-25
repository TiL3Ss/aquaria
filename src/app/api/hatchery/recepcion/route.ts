import { createHash } from 'node:crypto'
import { createClient, usesTursoAuth } from '@/db/app-client'
import { hatcheryDb } from '@/db/hatchery'

export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'private, no-store' }
function reply(data: object, status = 200) {
  return Response.json(data, { status, headers })
}

async function account(request: Request) {
  if (!usesTursoAuth()) return null
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) return null
  // Reject tabs that still hold the previous account's board after a login change.
  const scope = createHash('sha256').update(user.id).digest('hex')
  if (request.headers.get('X-Aquaria-Account') !== scope) return null
  const { data: hat } = await client.from('modules')
    .select('id').eq('slug', 'hat').eq('active', true).single()
  return hat ? user.id : null
}

export async function GET(request: Request) {
  const id = await account(request)
  if (!id) return reply({}, 401)
  const known = new URL(request.url).searchParams.get('revision')
  const { rows: [row] } = await (await hatcheryDb()).execute({
    sql: 'SELECT revision, CASE WHEN revision <> ? THEN board END AS board FROM hatchery_receptions WHERE user_id = ?',
    args: [known ?? '', id],
  })
  return reply({ revision: row?.revision ?? '', board: row?.board ? JSON.parse(String(row.board)) : null })
}

function validBoard(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  const b = value as Record<string, unknown>
  const c = b.c as Record<string, unknown> | undefined
  const count = (n: unknown, limit: number) => typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= limit
  const preferencesOnly = b.ready === false && b.used === 0 && Array.isArray(b.log) && !b.log.length &&
    Array.isArray(b.map) && b.map.every(x => Array.isArray(x) && !x.length) &&
    Array.isArray(b.b) && b.b.every(x => x?.s === 0 && !x.a) &&
    Array.isArray(c?.slots) && c.slots.length === 3 && c.slots.every(n => count(n, 100))
  return (b.ready === true || preferencesOnly) && !!c && count(c.boxes, 999) && count(c.count, 100) &&
    count(c.cap, 999) && count(c.out, 160) && Array.isArray(c.ranges) && c.ranges.length > 0 &&
    Array.isArray(c.minutes) && Array.isArray(b.b) && b.b.length === c.count &&
    Array.isArray(b.map) && b.map.length === 10 && b.map.every(x => Array.isArray(x) && x.length <= 16) &&
    Array.isArray(b.log) && (!b.undo || validBoard((b.undo as Record<string, unknown>).state))
}

export async function PUT(request: Request) {
  const id = await account(request)
  if (!id) return reply({}, 401)
  if (request.headers.get('content-type') !== 'application/json') return reply({}, 415)
  const raw = await request.text()
  if (Buffer.byteLength(raw) > 3_500_000) return reply({}, 413)
  let payload
  try { payload = JSON.parse(raw) } catch { return reply({}, 400) }
  const { base, revision, board } = payload ?? {}
  const token = (s: unknown) => typeof s === 'string' && /^[a-f0-9-]{36}$/.test(s)
  if ((base !== '' && !token(base)) || !token(revision) || revision === base || !validBoard(board)) return reply({}, 400)
  const state = JSON.stringify(board)
  // The board renders only numbers and plain text, never stored markup.
  if (/[<>&']/.test(state) || state.includes('\\"')) return reply({}, 400)
  const db = await hatcheryDb()
  const result = await db.execute(base ? {
    sql: 'UPDATE hatchery_receptions SET board=?, revision=?, updated_at=CURRENT_TIMESTAMP WHERE user_id=? AND revision=?',
    args: [state, revision, id, base],
  } : {
    sql: 'INSERT INTO hatchery_receptions (user_id,revision,board) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING',
    args: [id, revision, state],
  })
  if (!result.rowsAffected) {
    const { rows } = await db.execute({ sql: 'SELECT revision FROM hatchery_receptions WHERE user_id=?', args: [id] })
    if (rows[0]?.revision !== revision) return reply({}, 409)
  }
  return reply({ revision })
}
