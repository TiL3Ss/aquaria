import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import * as authSchema from '../../turso-fase1/src/db/auth-schema'
import * as domainSchema from '../../turso-fase1/src/db/schema'

const schema = { ...authSchema, ...domainSchema }

function connect() {
  const url = process.env.TURSO_DATABASE_URL
  const authToken = process.env.TURSO_AUTH_TOKEN
  if (!url) throw new Error('Falta TURSO_DATABASE_URL')
  if (!url.startsWith('file:') && !authToken) throw new Error('Falta TURSO_AUTH_TOKEN')
  return drizzle(createClient({ url, authToken }), { schema })
}

let db: ReturnType<typeof connect> | undefined

export function getDb() {
  return db ??= connect()
}
