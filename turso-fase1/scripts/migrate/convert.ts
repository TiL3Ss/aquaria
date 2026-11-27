/**
 * Conversión de valores Postgres → SQLite (libSQL).
 * Son funciones puras para poder probarlas sin conexión.
 */

/** timestamptz de Postgres ('2026-10-04 12:00:00.123456+00') → ISO 8601 UTC con milisegundos. */
export function pgTimestampToIso(v: string): string {
  const m = v.match(
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d+)?(Z|[+-]\d{2}(?::?\d{2})?)?$/,
  )
  if (!m) throw new Error(`Timestamp no reconocido: ${v}`)
  const [, date, time, frac, tz] = m
  const ms = (frac ?? '.000').padEnd(4, '0').slice(0, 4)
  let offset = 'Z'
  if (tz && tz !== 'Z') {
    const sign = tz[0]
    const digits = tz.slice(1).replace(':', '')
    offset = `${sign}${digits.slice(0, 2)}:${digits.slice(2, 4) || '00'}`
  }
  const d = new Date(`${date}T${time}${ms}${offset}`)
  if (Number.isNaN(d.getTime())) throw new Error(`Timestamp inválido: ${v}`)
  return d.toISOString()
}

/** Valor que entrega `pg` (ya pasado por los type parsers) → valor aceptado por libSQL. */
export function toSqliteValue(v: unknown): string | number | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'number') return v
  if (typeof v === 'string') return v
  if (typeof v === 'bigint') return Number(v)
  if (v instanceof Date) return v.toISOString()
  return JSON.stringify(v)
}

/** Timestamp ISO → milisegundos (las tablas de Better Auth usan timestamp_ms). */
export function isoToMs(iso: string | null | undefined, fallback = Date.now()): number {
  if (!iso) return fallback
  const t = Date.parse(iso)
  return Number.isNaN(t) ? fallback : t
}
