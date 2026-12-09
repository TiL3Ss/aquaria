import { randomUUID } from 'node:crypto'
import { getTableColumns } from 'drizzle-orm'
import type { InStatement, InValue, Row } from '@libsql/client'
import * as schema from '../../turso-fase1/src/db/schema'
import { getDb } from '@/db'

export function usesTurso() {
  return process.env.AQUARIA_DATA_BACKEND === 'turso'
}

type Table = keyof typeof schema
type RecordValues = Record<string, unknown>
type Operation = 'select' | 'insert' | 'upsert' | 'update' | 'delete'
type Executor = Pick<ReturnType<typeof getDb>['$client'], 'execute'>
type QueryError = { message: string; code?: string }
type Result<T> = { data: T | null; error: QueryError | null; count: number | null }

const quote = (value: string) => '"' + value.replaceAll('"', '""') + '"'

function resultError(error: unknown): QueryError {
  const code = (error as { code?: string } | null)?.code
  const message = error instanceof Error ? error.message : 'Error de base de datos'
  return { message, code: code?.includes('UNIQUE') || message.includes('UNIQUE constraint failed') ? '23505' : code }
}

class Query implements PromiseLike<Result<Row[]>> {
  private operation: Operation = 'select'
  private values: RecordValues[] = []
  private conflict: string[] = []
  private conditions: string[] = []
  private args: InValue[] = []
  private fields = '*'
  private orderBy: string[] = []
  private maximum?: number
  private head = false
  private returning = false
  private result?: Promise<Result<Row[]>>

  constructor(private table: Table, private userId: string | undefined, private executor: Executor, private strict: boolean) {}

  private columns() {
    return getTableColumns(schema[this.table]) as Record<string, { dataType: string; mapToDriverValue(value: unknown): InValue; mapFromDriverValue(value: unknown): unknown }>
  }

  private column(name: string) {
    if (!Object.hasOwn(this.columns(), name)) throw new Error(`Columna inválida para ${this.table}`)
    return quote(name)
  }

  private encode(name: string, value: unknown): InValue {
    this.column(name)
    return value == null ? null : this.columns()[name].mapToDriverValue(value)
  }

  select(fields = '*', options?: { count: 'exact'; head: true }) {
    this.fields = fields
    this.head = options?.head ?? false
    this.returning = this.operation !== 'select'
    return this
  }

  insert(values: RecordValues | RecordValues[]) {
    this.operation = 'insert'
    this.values = Array.isArray(values) ? values : [values]
    return this
  }

  upsert(values: RecordValues | RecordValues[], options: { onConflict: string }) {
    this.insert(values)
    this.operation = 'upsert'
    this.conflict = options.onConflict.split(',')
    return this
  }

  update(values: RecordValues) {
    this.operation = 'update'
    this.values = [values]
    return this
  }

  delete() {
    this.operation = 'delete'
    return this
  }

  private compare(column: string, operator: string, value: unknown) {
    this.conditions.push(`${this.column(column)} ${operator} ?`)
    this.args.push(this.encode(column, value))
    return this
  }

  eq(column: string, value: unknown) { return this.compare(column, '=', value) }
  neq(column: string, value: unknown) { return this.compare(column, '<>', value) }
  gte(column: string, value: unknown) { return this.compare(column, '>=', value) }
  lte(column: string, value: unknown) { return this.compare(column, '<=', value) }

  is(column: string, value: null) { return this.compare(column, 'IS', value) }

  in(column: string, values: unknown[]) {
    this.conditions.push(values.length ? `${this.column(column)} IN (${values.map(() => '?').join(', ')})` : '0')
    this.args.push(...values.map(value => this.encode(column, value)))
    return this
  }

  order(column: string, options: { ascending?: boolean; nullsFirst?: boolean } = {}) {
    const { ascending = true, nullsFirst } = options
    this.orderBy.push(`${this.column(column)} ${ascending ? 'ASC' : 'DESC'} NULLS ${(nullsFirst ?? !ascending) ? 'FIRST' : 'LAST'}`)
    return this
  }

  limit(value: number) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('Límite inválido')
    this.maximum = value
    return this
  }

  async single() {
    const result = await (this.result ??= this.run())
    if (!result.error && result.data?.length !== 1) {
      const error = { message: 'Se esperaba una fila' }
      if (this.strict) throw new Error(error.message)
      return { data: null, error, count: result.count }
    }
    return { ...result, data: result.data?.[0] ?? null }
  }

  private projection() {
    // Relaciones usadas por las pantallas actuales, con las mismas claves del resultado.
    const fields = this.fields
    if (this.table === 'logs' && fields.includes('profiles(')) return `*,
      (SELECT json_object('full_name', p.full_name, 'rut', p.rut) FROM profiles p WHERE p.id = logs.user_id AND p.id = ?) AS profiles,
      (SELECT json_object('name', m.name, 'slug', m.slug) FROM modules m WHERE m.id = logs.module_id) AS modules`
    if (this.table === 'bodega_products' && fields.includes('cargo_type:')) {
      const cargo = `(SELECT json_object('id', c.id, 'name', c.name, 'slots_used', c.slots_used, 'created_at', c.created_at)
        FROM bodega_cargo_types c WHERE c.id = bodega_products.cargo_type_id) AS cargo_type`
      const creator = `(SELECT json_object('full_name', p.full_name) FROM profiles p WHERE p.id = bodega_products.created_by AND p.id = ?) AS creator`
      return `*, ${cargo}${fields.includes('creator:') ? ', ' + creator : ''}`
    }
    return fields === '*' ? '*' : fields.split(',').map(field => this.column(field.trim())).join(', ')
  }

  private decode(row: Row): Row {
    const columns = this.columns()
    return Object.fromEntries(Object.entries(row).map(([key, value]) => [
      key,
      value == null ? null : ['profiles', 'modules', 'cargo_type', 'creator'].includes(key)
        ? JSON.parse(String(value))
        : columns[key]?.mapFromDriverValue(value) ?? value,
    ])) as Row
  }

  private async run(): Promise<Result<Row[]>> {
    try {
      if (!this.userId) throw new Error('No autenticado')
      const read = this.operation === 'select'
      if (this.table === 'profiles') {
        if (!read) throw new Error('Operación no permitida')
        this.eq('id', this.userId)
      }
      if (!read && this.table === 'modules') throw new Error('Operación no permitida')
      if (this.table === 'logs') {
        if (this.operation === 'update' || this.operation === 'delete') this.eq('user_id', this.userId)
        if (this.operation === 'upsert' || this.values.some(value =>
          ('user_id' in value && value.user_id !== this.userId) || (this.operation === 'insert' && value.user_id !== this.userId),
        )) throw new Error('Operación no permitida')
      }
      const name = quote(this.table)
      const where = this.conditions.length ? ' WHERE ' + this.conditions.join(' AND ') : ''
      const projection = read || this.returning ? this.projection() : ''
      const projectionArgs = projection.includes('?') ? [this.userId] : []
      const returning = this.returning ? ' RETURNING ' + projection : ''
      let statements: InStatement[]
      if (read) {
        const fields = this.head ? 'count(*) AS total' : projection
        const order = !this.head && this.orderBy.length ? ' ORDER BY ' + this.orderBy.join(', ') : ''
        const limit = !this.head && this.maximum !== undefined ? ' LIMIT ' + this.maximum : ''
        statements = [{ sql: `SELECT ${fields} FROM ${name}${where}${order}${limit}`, args: [...projectionArgs, ...this.args] }]
      } else if (this.operation === 'delete') {
        if (!where) throw new Error('Falta el filtro de eliminación')
        statements = [{ sql: `DELETE FROM ${name}${where}${returning}`, args: [...this.args, ...projectionArgs] }]
      } else if (this.operation === 'update') {
        if (!where) throw new Error('Falta el filtro de actualización')
        const entries = Object.entries(this.values[0]).filter(([key, value]) => {
          if (key === 'id') throw new Error('No se puede cambiar el identificador')
          return value !== undefined
        })
        if (!entries.length) return { data: null, error: null, count: null }
        const assignments = entries.map(([key]) => this.column(key) + ' = ?').join(', ')
        statements = [{ sql: `UPDATE ${name} SET ${assignments}${where}${returning}`, args: [...entries.map(([key, value]) => this.encode(key, value)), ...this.args, ...projectionArgs] }]
      } else {
        const keys = [...new Set(this.values.flatMap(value => Object.keys(value).filter(key => value[key] !== undefined)))].filter(key => key !== 'id')
        const columns = ['id', ...keys].map(key => this.column(key))
        const conflict = this.conflict.map(key => this.column(key))
        const updates = keys.filter(key => !this.conflict.includes(key)).map(key => `${this.column(key)} = excluded.${this.column(key)}`)
        const onConflict = this.operation === 'upsert'
          ? ` ON CONFLICT (${conflict.join(', ')}) DO ${updates.length ? 'UPDATE SET ' + updates.join(', ') : 'NOTHING'}` : ''
        statements = []
        const size = Math.max(1, Math.floor((800 - projectionArgs.length) / columns.length))
        for (let offset = 0; offset < this.values.length; offset += size) {
          const part = this.values.slice(offset, offset + size)
          const tuple = '(' + columns.map(() => '?').join(', ') + ')'
          statements.push({
            sql: `INSERT INTO ${name} (${columns.join(', ')}) VALUES ${part.map(() => tuple).join(', ')}${onConflict}${returning}`,
            args: [...part.flatMap(value => [randomUUID(), ...keys.map(key => this.encode(key, value[key]))]), ...projectionArgs],
          })
        }
      }
      const rows: Row[] = []
      for (const statement of statements) rows.push(...(await this.executor.execute(statement)).rows)
      if (this.head) return { data: null, error: null, count: Number(rows[0]?.total ?? 0) }
      return { data: read || this.returning ? rows.map(row => this.decode(row)) : null, error: null, count: null }
    } catch (error) {
      if (this.strict) throw error
      return { data: null, error: resultError(error), count: null }
    }
  }

  then<T1 = Result<Row[]>, T2 = never>(
    resolve?: ((value: Result<Row[]>) => T1 | PromiseLike<T1>) | null,
    reject?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ) {
    return (this.result ??= this.run()).then(resolve, reject)
  }
}

export function tursoQueries(userId: string | undefined, executor = getDb().$client as Executor, strict = false) {
  return { from: (table: Table) => new Query(table, userId, executor, strict) }
}
