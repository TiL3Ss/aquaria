import { createClient } from '@libsql/client'
import { readFileSync } from 'node:fs'

if (['production', 'preview'].includes(process.env.VERCEL_ENV)) {
  if (process.env.AQUARIA_DATA_BACKEND !== 'turso') throw new Error('FF requiere Turso')
  const db = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN })
  try {
    const column = async () => (await db.execute('PRAGMA table_info(logs)')).rows.find(row => row.name === 'ff_readings')
    if (!await column()) {
      if (process.env.VERCEL_ENV !== 'production' || process.env.VERCEL_GIT_COMMIT_REF !== 'master') {
        throw new Error('Falta la migración 0001_ff_readings en este entorno')
      }
      const sql = readFileSync(new URL('../drizzle/0001_ff_readings.sql', import.meta.url), 'utf8')
      await db.execute(sql)
      console.log('FF: migración 0001 aplicada')
    }
    const field = await column()
    if (field?.type.toUpperCase() !== 'TEXT' || field.notnull !== 0) throw new Error('Esquema FF incompatible')
    await db.execute('SELECT ff_readings FROM logs LIMIT 0')
    console.log('FF: logs.ff_readings verificada en ' + process.env.VERCEL_ENV)
  } finally {
    db.close()
  }
}
