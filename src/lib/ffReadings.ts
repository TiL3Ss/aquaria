import { FQ_IDENTIFIERS_FF } from '@/types'

export const tanks = FQ_IDENTIFIERS_FF
export const extras = [
  { key: 'plc', label: 'Mg/L', unit: 'mg/L', decimals: 2 },
  { key: 'reference', label: 'Referencia', unit: 'mg/L', decimals: 2 },
  { key: 'flow', label: 'Caudalímetro', unit: 'm³/h', decimals: 1 },
]
export const blowerLabel = 'Presión del blower de extracción de mortalidad'
export const alertBar = 0.7
export type Draft = Record<string, string>
const precision = new Map<string, number>([['blower', 1], ['uv', 0]])
for (const tank of tanks) {
  precision.set(tank, 1)
  for (const field of extras) precision.set(tank + '_' + field.key, field.decimals)
}

export function parseReading(key: string, raw: string) {
  const digits = precision.get(key)
  const value = raw.trim().replace(',', '.')
  if (!value) return null
  if (digits === undefined || !(digits === 0 ? /^\d{1,3}$/ : new RegExp('^\\d+(?:\\.\\d{1,' + digits + '})?$')).test(value)
    || !Number.isSafeInteger(Math.round(Number(value) * 100))) {
    throw new Error(key === 'uv' ? 'Dosis del UV: ingresa un entero de hasta 3 dígitos.'
      : key + ': ingresa un valor positivo o cero con hasta ' + digits + ' decimal(es).')
  }
  return Number(value)
}

export function encodeReadings(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Lecturas FF inválidas')
  const readings: Record<string, number> = {}
  for (const [key, raw] of Object.entries(input)) {
    if (!precision.has(key) || typeof raw !== 'string') throw new Error('Lectura FF inválida')
    const value = parseReading(key, raw)
    if (value !== null) readings[key] = value
  }
  return Object.keys(readings).length ? JSON.stringify(readings) : null
}

export function formatReadings(json?: string | null): Draft {
  const data = JSON.parse(json || '{}')
  const result: Draft = {}
  for (const [key, digits] of precision) {
    if (Number.isFinite(data[key])) result[key] = data[key].toFixed(digits).replace('.', ',')
  }
  return result
}

export function blowerAlert(value?: string) {
  return Number(value?.replace(',', '.')) >= alertBar
}
