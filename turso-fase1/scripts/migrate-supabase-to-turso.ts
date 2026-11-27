/**
 * Migración de datos Supabase (Postgres) → Turso (libSQL).
 *
 * Uso (desde la raíz del proyecto):
 *   npx tsx --env-file=.env.migration turso-fase1/scripts/migrate-supabase-to-turso.ts schema
 *   npx tsx --env-file=.env.migration turso-fase1/scripts/migrate-supabase-to-turso.ts check
 *   npx tsx --env-file=.env.migration turso-fase1/scripts/migrate-supabase-to-turso.ts migrate
 *
 *   schema   Crea las tablas y los triggers en Turso (drizzle/*.sql + scripts/turso-triggers.sql).
 *   check    Solo lee Supabase y muestra conteos y advertencias. No escribe nada.
 *   migrate  Copia usuarios (con su hash bcrypt) y todas las tablas. Verifica conteos al final.
 *            Usa --append para completar una copia previa sin sobrescribir filas.
 *
 * Variables (archivo .env.migration, NO subir a git):
 *   SUPABASE_DB_URL      cadena de conexión Postgres de Supabase (Project Settings → Database)
 *   TURSO_DATABASE_URL   libsql://...
 *   TURSO_AUTH_TOKEN     token de Turso
 *
 * Supabase se lee dentro de una transacción de solo lectura: este script nunca modifica Supabase.
 * Las contraseñas (hashes) se leen y se escriben directamente entre las dos bases, sin pasar por terceros.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { createClient, type Client as LibsqlClient, type Transaction } from '@libsql/client'
import { cleanRut } from '../../src/lib/rut'
import { pgTimestampToIso, toSqliteValue, isoToMs } from './migrate/convert'

// ── Orden de copia (padres antes que hijos). `user` y `account` se importan aparte, antes de profiles.
const TABLES = [
  'profiles',
  'modules',
  'bodega_cargo_types',
  'bodega_config',
  'bodega_products',
  'bodega_history',
  'logs',
  'log_parameters',
  'checklist_responses',
  'fisicoquimicos',
  'pozo_readings',
  'fry_numeric_params',
  'fry_slot_header',
  'fry_tank_readings',
  'fry_machine_room',
  'ff_feeding_plan',
  'ff_feeding_plan_rows',
  'muestreo_sessions',
  'muestreo_estanques',
  'muestreo_filas',
  'checklist_module_config',
  'checklist_custom_tasks',
] as const

// ── Cómo entrega `pg` cada tipo: se normaliza para SQLite
pg.types.setTypeParser(1082, (v: string) => v) // date → 'YYYY-MM-DD' (sin pasar por Date/zona horaria)
pg.types.setTypeParser(1184, (v: string) => pgTimestampToIso(v)) // timestamptz → ISO UTC
pg.types.setTypeParser(1114, (v: string) => pgTimestampToIso(v)) // timestamp (se asume UTC)
pg.types.setTypeParser(1700, (v: string) => parseFloat(v)) // numeric → number
pg.types.setTypeParser(20, (v: string) => Number(v)) // int8 → number
pg.types.setTypeParser(114, (v: string) => v) // json → texto
pg.types.setTypeParser(3802, (v: string) => v) // jsonb → texto

type Row = Record<string, unknown>

function requireEnv(name: string): string {
  const v = process.env[name]
  if (!v) {
    console.error(`Falta la variable ${name}. Revisa tu archivo .env.migration`)
    process.exit(1)
  }
  return v
}

function connectPg(): pg.Client {
  const url = new URL(requireEnv('SUPABASE_DB_URL'))
  url.searchParams.delete('sslmode') // si no, pg ignora la opción ssl de abajo
  const local = ['localhost', '127.0.0.1'].includes(url.hostname)
  return new pg.Client({
    connectionString: url.toString(),
    ssl: local ? false : { rejectUnauthorized: false },
  })
}

function connectTurso(): LibsqlClient {
  return createClient({
    url: requireEnv('TURSO_DATABASE_URL'),
    authToken: process.env.TURSO_AUTH_TOKEN,
  })
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

async function tursoCount(turso: Transaction, table: string): Promise<number> {
  const r = await turso.execute(`SELECT count(*) AS n FROM "${table}"`)
  return Number(r.rows[0].n)
}

// ───────────────────────── schema ─────────────────────────
async function applySchema(turso: LibsqlClient) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const dir = join(root, 'drizzle')
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
  if (files.length === 0) throw new Error('No hay archivos .sql en ./drizzle (corre drizzle-kit generate)')
  for (const f of files) {
    console.log(`→ aplicando drizzle/${f}`)
    await turso.executeMultiple(readFileSync(join(dir, f), 'utf8'))
  }
  console.log('→ aplicando scripts/turso-triggers.sql')
  await turso.executeMultiple(readFileSync(join(root, 'scripts', 'turso-triggers.sql'), 'utf8'))
  const fk = await turso.execute('PRAGMA foreign_keys')
  console.log(`✔ esquema aplicado. PRAGMA foreign_keys = ${JSON.stringify(fk.rows[0])}`)
}

// ───────────────────────── lectura de Supabase ─────────────────────────
async function readAuthUsers(db: pg.Client) {
  const r = await db.query(`
    SELECT u.id::text AS id, u.email, u.encrypted_password, u.email_confirmed_at,
           u.created_at, u.updated_at, p.full_name, p.rut
    FROM auth.users u
    LEFT JOIN public.profiles p ON p.id = u.id
    ORDER BY u.created_at`)
  return r.rows as Row[]
}

// ───────────────────────── check ─────────────────────────
async function check(db: pg.Client) {
  console.log('Filas por tabla en Supabase:')
  for (const t of TABLES) {
    const r = await db.query(`SELECT count(*)::int AS n FROM public."${t}"`)
    console.log(`  ${t.padEnd(26)} ${r.rows[0].n}`)
  }
  const users = await readAuthUsers(db)
  const sinPerfil = users.filter((u) => !u.rut)
  const sinClave = users.filter((u) => !u.encrypted_password)
  console.log(`\nUsuarios en auth.users: ${users.length}`)
  console.log(`  sin fila en profiles (se omitirían): ${sinPerfil.length}`)
  console.log(`  sin contraseña (no podrán iniciar sesión hasta restablecerla): ${sinClave.length}`)
  const huerfanos = await db.query(`
    SELECT count(*)::int AS n FROM public.profiles p
    WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.id)`)
  console.log(`  profiles sin usuario en auth.users: ${huerfanos.rows[0].n}`)
}

// ───────────────────────── migrate ─────────────────────────
async function insertRows(turso: Transaction, table: string, cols: string[], rows: Row[], append: boolean) {
  const info = await turso.execute(`PRAGMA table_info("${table}")`)
  const target = new Set(info.rows.map((r) => String(r.name)))
  const faltan = cols.filter((c) => !target.has(c))
  if (faltan.length) throw new Error(`En Turso la tabla ${table} no tiene las columnas: ${faltan.join(', ')}`)
  if (append) {
    const key = table === 'account' ? 'user_id' : 'id'
    const existing = await turso.execute(`SELECT * FROM "${table}"`)
    const sourceByKey = new Map(rows.map((row) => [row[key], row]))
    const existingKeys = new Set()
    for (const row of existing.rows) {
      const id = row[key]
      const source = sourceByKey.get(id)
      if (!source || existingKeys.has(id)) {
        throw new Error(`${table}: hay filas en Turso sin correspondencia única en Supabase.`)
      }
      const different = cols.filter((col) => {
        // Los identificadores internos de las credenciales se generan al importar.
        if (table === 'account' && col === 'id') return false
        // Supabase puede actualizar esta marca cuando registra actividad de autenticación.
        if ((table === 'user' || table === 'account') && col === 'updated_at') return false
        return row[col] !== toSqliteValue(source[col])
      })
      if (different.length) throw new Error(`${table}: una fila existente difiere en ${different.join(', ')}.`)
      existingKeys.add(id)
    }
    rows = rows.filter((row) => !existingKeys.has(row[key]))
  }
  const sql = `INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(',')}) VALUES (${cols
    .map(() => '?')
    .join(',')})`
  for (const part of chunk(rows, 200)) {
    await turso.batch(
      part.map((r) => ({ sql, args: cols.map((c) => toSqliteValue(r[c])) })),
    )
  }
}

async function copyData(db: pg.Client, turso: Transaction, append: boolean) {
  for (const table of append ? ['session', 'verification'] : ['user', 'account', 'session', 'verification', ...TABLES]) {
    const count = await tursoCount(turso, table)
    if (count > 0) throw new Error(`Turso ya tiene datos (${table}: ${count} filas). Usa una base vacía para la importación.`)
  }

  const sourceUsers = await readAuthUsers(db)
  const users = sourceUsers.filter((u) => u.rut)
  const omitidos = sourceUsers.length - users.length
  const userRows: Row[] = []
  const accountRows: Row[] = []
  for (const u of users) {
    const created = isoToMs(u.created_at as string)
    const updated = isoToMs(u.updated_at as string, created)
    const rut = String(u.rut)
    userRows.push({
      id: u.id,
      name: u.full_name,
      email: String(u.email).toLowerCase(),
      email_verified: u.email_confirmed_at ? 1 : 0,
      created_at: created,
      updated_at: updated,
      username: cleanRut(rut).toLowerCase(),
      display_username: rut,
    })
    if (u.encrypted_password) {
      accountRows.push({
        id: randomUUID(),
        account_id: u.id,
        provider_id: 'credential',
        user_id: u.id,
        password: u.encrypted_password,
        created_at: created,
        updated_at: updated,
      })
    }
  }
  const userCols = ['id', 'name', 'email', 'email_verified', 'created_at', 'updated_at', 'username', 'display_username']
  const accCols = ['id', 'account_id', 'provider_id', 'user_id', 'password', 'created_at', 'updated_at']
  await insertRows(turso, 'user', userCols, userRows, append)
  await insertRows(turso, 'account', accCols, accountRows, append)
  console.log(`✔ user: ${userRows.length} (omitidos sin perfil: ${omitidos}) · account: ${accountRows.length}`)

  // 2) Tablas de dominio
  for (const t of TABLES) {
    const r = await db.query(`SELECT * FROM public."${t}"`)
    const cols = r.fields.map((f) => f.name)
    await insertRows(turso, t, cols, r.rows as Row[], append)
    console.log(`✔ ${t.padEnd(26)} ${r.rows.length}`)
  }

  // 3) Verificación
  console.log('\nVerificación:')
  let ok = true
  const checkCount = async (label: string, esperado: number, real: number) => {
    const bien = esperado === real
    if (!bien) ok = false
    console.log(`  ${bien ? '✔' : '✘'} ${label.padEnd(26)} Supabase ${esperado} · Turso ${real}`)
  }
  await checkCount('user', userRows.length, await tursoCount(turso, 'user'))
  await checkCount('account', accountRows.length, await tursoCount(turso, 'account'))
  for (const t of TABLES) {
    const r = await db.query(`SELECT count(*)::int AS n FROM public."${t}"`)
    await checkCount(t, r.rows[0].n, await tursoCount(turso, t))
  }
  const fkCheck = await turso.execute('PRAGMA foreign_key_check')
  console.log(`  ${fkCheck.rows.length === 0 ? '✔' : '✘'} PRAGMA foreign_key_check: ${fkCheck.rows.length} violaciones`)
  if (fkCheck.rows.length) ok = false
  if (!ok) throw new Error('La verificación falló. Se revertirá la importación.')
}

async function migrate(db: pg.Client, turso: LibsqlClient, append: boolean) {
  const tx = await turso.transaction('write')
  try {
    await copyData(db, tx, append)
    await tx.commit()
  } catch (error) {
    if (!tx.closed) await tx.rollback()
    throw error
  } finally {
    tx.close()
  }
  console.log('\n✔ Migración completa y verificada.')
}

// ───────────────────────── main ─────────────────────────
async function main() {
  const mode = process.argv[2]
  const append = mode === 'migrate' && process.argv[3] === '--append'
  if (!['schema', 'check', 'migrate'].includes(mode) || process.argv.length !== (append ? 4 : 3)) {
    console.error('Uso: migrate-supabase-to-turso.ts <schema|check|migrate> [--append]')
    process.exit(1)
  }
  if (mode === 'schema') {
    const turso = connectTurso()
    try {
      await applySchema(turso)
    } finally {
      turso.close()
    }
    return
  }
  const db = connectPg()
  await db.connect()
  try {
    await db.query('BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ') // snapshot consistente, sin escritura
    if (mode === 'check') {
      await check(db)
    } else {
      const turso = connectTurso()
      try {
        await migrate(db, turso, append)
      } finally {
        turso.close()
      }
    }
  } finally {
    await db.query('ROLLBACK').catch(() => {})
    await db.end()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
