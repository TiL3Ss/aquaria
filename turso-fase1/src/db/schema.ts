/**
 * Esquema de Aquaria para Turso (libSQL / SQLite), equivalente al esquema `public` de Supabase.
 *
 * Convenciones de traducción desde Postgres:
 *  - uuid         → text (se conservan los mismos ids)
 *  - date         → text 'YYYY-MM-DD'
 *  - timestamptz  → text ISO 8601 UTC (ej. 2026-10-04T12:00:00.000Z)
 *  - numeric      → real
 *  - boolean      → integer 0/1 (mode: 'boolean')
 *  - jsonb        → text JSON (mode: 'json')
 *  - smallint     → integer
 *
 * Los triggers de updated_at están en scripts/turso-triggers.sql (Drizzle no los genera).
 */
import { sql } from 'drizzle-orm'
import { sqliteTable, text, integer, real, index, uniqueIndex } from 'drizzle-orm/sqlite-core'
import { user } from './auth-schema'

export * from './auth-schema'

const nowIso = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`
const pk = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID())
const createdAt = () => text('created_at').default(nowIso)
const updatedAt = () => text('updated_at').default(nowIso)

// ───────────────────────── Usuarios y módulos ─────────────────────────

/** 1 fila por usuario. profiles.id === user.id (Better Auth). */
export const profiles = sqliteTable(
  'profiles',
  {
    id: text('id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    rut: text('rut').notNull(),
    full_name: text('full_name').notNull(),
    email: text('email').notNull(),
    role: text('role').notNull().default('operator'),
    created_at: createdAt(),
  },
  (t) => [uniqueIndex('profiles_rut_key').on(t.rut)],
)

export const modules = sqliteTable(
  'modules',
  {
    id: pk(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    active: integer('active', { mode: 'boolean' }).default(true),
  },
  (t) => [uniqueIndex('modules_slug_key').on(t.slug)],
)

// ───────────────────────── Bitácoras ─────────────────────────

export const logs = sqliteTable(
  'logs',
  {
    id: pk(),
    user_id: text('user_id')
      .notNull()
      .references(() => profiles.id),
    module_id: text('module_id')
      .notNull()
      .references(() => modules.id),
    log_date: text('log_date').notNull(),
    shift: text('shift').notNull(),
    operator_name: text('operator_name').notNull(),
    notes: text('notes'),
    created_at: createdAt(),
    updated_at: updatedAt(),
    additional_operators: text('additional_operators'),
    ff_readings: text('ff_readings'),
  },
  (t) => [uniqueIndex('logs_module_id_log_date_shift_key').on(t.module_id, t.log_date, t.shift)],
)

const logId = () =>
  text('log_id')
    .notNull()
    .references(() => logs.id, { onDelete: 'cascade' })

export const log_parameters = sqliteTable(
  'log_parameters',
  {
    id: pk(),
    log_id: logId(),
    pump_main_bar: real('pump_main_bar'),
    pump_biofilter_bar: real('pump_biofilter_bar'),
    flowmeter_lpm: real('flowmeter_lpm'),
    buffer_tank_bar: real('buffer_tank_bar'),
    water_intake: real('water_intake'),
    well_level: text('well_level'),
    intake_value: real('intake_value'),
    chemical_b_kg: real('chemical_b_kg'),
    chemical_cc: real('chemical_cc'),
    bicarbonate_kg: real('bicarbonate_kg'),
    chloride_kg: real('chloride_kg'),
    metabisulfite: real('metabisulfite'),
    feeding_type: text('feeding_type'),
    feeding_amount: real('feeding_amount'),
    ozone_pct: real('ozone_pct'),
    flowmeter_room_lpm: real('flowmeter_room_lpm'),
    osmosis_value: text('osmosis_value'),
    ph_ff: real('ph_ff'),
    salinity_ff: real('salinity_ff'),
    orp_ff: real('orp_ff'),
    pozo_intake_m3h: real('pozo_intake_m3h'),
  },
  (t) => [uniqueIndex('log_parameters_log_id_key').on(t.log_id)],
)

export const checklist_responses = sqliteTable(
  'checklist_responses',
  {
    id: pk(),
    log_id: logId(),
    item_key: text('item_key').notNull(),
    checked: integer('checked', { mode: 'boolean' }).default(false),
  },
  (t) => [uniqueIndex('checklist_responses_log_id_item_key_key').on(t.log_id, t.item_key)],
)

export const fisicoquimicos = sqliteTable(
  'fisicoquimicos',
  {
    id: pk(),
    log_id: logId(),
    identifier: text('identifier').notNull(),
    time_slot: text('time_slot').notNull(),
    o2_saturation: real('o2_saturation'),
    dissolved_o2: real('dissolved_o2'),
    temperature: real('temperature'),
    ph: real('ph'),
    orp: real('orp'),
    salinity: real('salinity'),
  },
  (t) => [
    uniqueIndex('fisicoquimicos_log_id_identifier_time_slot_key').on(
      t.log_id,
      t.identifier,
      t.time_slot,
    ),
  ],
)

export const pozo_readings = sqliteTable(
  'pozo_readings',
  {
    id: pk(),
    log_id: text('log_id').references(() => logs.id, { onDelete: 'cascade' }),
    time_slot: text('time_slot').notNull(),
    temperature: real('temperature'),
    o2_saturation: real('o2_saturation'),
    dissolved_o2: real('dissolved_o2'),
  },
  (t) => [uniqueIndex('pozo_readings_log_id_time_slot_key').on(t.log_id, t.time_slot)],
)

// ───────────────────────── Checklist configurable ─────────────────────────

export const checklist_module_config = sqliteTable(
  'checklist_module_config',
  {
    id: pk(),
    module_slug: text('module_slug').notNull(),
    item_key: text('item_key').notNull(),
    label: text('label').notNull(),
    is_default: integer('is_default', { mode: 'boolean' }).default(false),
    active: integer('active', { mode: 'boolean' }).default(true),
    created_at: createdAt(),
    sort_order: integer('sort_order'),
  },
  (t) => [
    uniqueIndex('checklist_module_config_module_slug_item_key_key').on(t.module_slug, t.item_key),
  ],
)

/** Legacy: ya no se usa en el flujo actual, se migra por completitud. */
export const checklist_custom_tasks = sqliteTable(
  'checklist_custom_tasks',
  {
    id: pk(),
    key: text('key').notNull(),
    label: text('label').notNull(),
    created_at: createdAt(),
  },
  (t) => [uniqueIndex('checklist_custom_tasks_key_key').on(t.key)],
)

// ───────────────────────── FRY (alevinaje) ─────────────────────────

export const fry_numeric_params = sqliteTable(
  'fry_numeric_params',
  {
    id: pk(),
    log_id: logId(),
    slot_number: integer('slot_number').notNull(),
    temperature: real('temperature'),
    ph: real('ph'),
    salinity: real('salinity'),
    ozone_pct: real('ozone_pct'),
    orp: real('orp'),
    created_at: createdAt(),
    time_taken: text('time_taken'),
  },
  (t) => [
    uniqueIndex('fry_numeric_params_log_id_slot_number_key').on(t.log_id, t.slot_number),
    index('idx_fry_numeric_params_log').on(t.log_id),
  ],
)

export const fry_slot_header = sqliteTable(
  'fry_slot_header',
  {
    id: pk(),
    log_id: logId(),
    time_slot: text('time_slot').notNull(),
    o2_pressure_bar: real('o2_pressure_bar'),
    created_at: createdAt(),
  },
  (t) => [
    uniqueIndex('fry_slot_header_log_id_time_slot_key').on(t.log_id, t.time_slot),
    index('idx_fry_slot_header_log').on(t.log_id),
  ],
)

export const fry_tank_readings = sqliteTable(
  'fry_tank_readings',
  {
    id: pk(),
    log_id: logId(),
    time_slot: text('time_slot').notNull(),
    identifier: text('identifier').notNull(),
    o2_saturation: real('o2_saturation'),
    dissolved_o2: real('dissolved_o2'),
    tank_intake_m3h: real('tank_intake_m3h'),
    base_ml: real('base_ml'),
    dose_ml: real('dose_ml'),
    fish_behavior: text('fish_behavior'),
    feed_loss: text('feed_loss'),
    created_at: createdAt(),
    beacon_status: text('beacon_status'),
  },
  (t) => [
    uniqueIndex('fry_tank_readings_log_id_time_slot_identifier_key').on(
      t.log_id,
      t.time_slot,
      t.identifier,
    ),
    index('idx_fry_tank_readings_log').on(t.log_id),
  ],
)

export const fry_machine_room = sqliteTable(
  'fry_machine_room',
  {
    id: pk(),
    log_id: logId(),
    water_intake: real('water_intake'),
    rotofilter_pressure_bar: real('rotofilter_pressure_bar'),
    blower_active: text('blower_active'),
    pump_line_before: real('pump_line_before'),
    pump_line_after: real('pump_line_after'),
    flowmeter_lpm: real('flowmeter_lpm'),
    ozone_manometer_bar: real('ozone_manometer_bar'),
    active_pumps: integer('active_pumps'),
    manifold_pressure: real('manifold_pressure'),
    pump_sector_water_level: text('pump_sector_water_level'),
    pump_sector_operational: integer('pump_sector_operational', { mode: 'boolean' }),
    camera12_drain: integer('camera12_drain'),
    camera12_water_level: real('camera12_water_level'),
    created_at: createdAt(),
    sal_manual: integer('sal_manual', { mode: 'boolean' }),
    sal_manual_kg: real('sal_manual_kg'),
  },
  (t) => [uniqueIndex('fry_machine_room_log_id_key').on(t.log_id)],
)

// ───────────────────────── FF: plan de alimentación ─────────────────────────

export const ff_feeding_plan = sqliteTable(
  'ff_feeding_plan',
  {
    id: pk(),
    log_id: logId(),
    sobrante_variant: text('sobrante_variant').notNull(),
    dieta_variant: text('dieta_variant').notNull(),
    calibre_1: text('calibre_1'),
    calibre_2: text('calibre_2'),
    calibre_1_pct: real('calibre_1_pct'),
    calibre_2_pct: real('calibre_2_pct'),
    created_at: createdAt(),
    updated_at: updatedAt(),
  },
  (t) => [uniqueIndex('ff_feeding_plan_log_id_key').on(t.log_id)],
)

export const ff_feeding_plan_rows = sqliteTable(
  'ff_feeding_plan_rows',
  {
    id: pk(),
    plan_id: text('plan_id')
      .notNull()
      .references(() => ff_feeding_plan.id, { onDelete: 'cascade' }),
    tk_id: text('tk_id').notNull(),
    sobrante_balde_kg: real('sobrante_balde_kg'),
    sobrante_tolva_kg: real('sobrante_tolva_kg'),
    dieta_tolva_kg: real('dieta_tolva_kg'),
    dieta_balde_cal1_kg: real('dieta_balde_cal1_kg'),
    dieta_balde_cal2_kg: real('dieta_balde_cal2_kg'),
    real_tolva_kg: real('real_tolva_kg'),
    real_balde_cal1_kg: real('real_balde_cal1_kg'),
    real_balde_cal2_kg: real('real_balde_cal2_kg'),
    real_total_kg: real('real_total_kg'),
    dieta_tolva_cal2_kg: real('dieta_tolva_cal2_kg'),
    real_tolva_cal2_kg: real('real_tolva_cal2_kg'),
  },
  (t) => [uniqueIndex('ff_feeding_plan_rows_plan_id_tk_id_key').on(t.plan_id, t.tk_id)],
)

// ───────────────────────── Muestreo ─────────────────────────

export const muestreo_sessions = sqliteTable(
  'muestreo_sessions',
  {
    id: pk(),
    log_id: text('log_id').references(() => logs.id, { onDelete: 'cascade' }),
    con_operculos: integer('con_operculos', { mode: 'boolean' }).notNull().default(false),
    peso_unit: text('peso_unit').notNull().default('gramos'),
    cantidad_estanques: integer('cantidad_estanques').notNull().default(1),
    peces_por_estanque: integer('peces_por_estanque').notNull().default(30),
    created_by: text('created_by'),
    created_at: createdAt(),
    updated_at: updatedAt(),
    module_slug: text('module_slug'),
    session_date: text('session_date'),
  },
  (t) => [
    uniqueIndex('muestreo_sessions_module_date_unique').on(t.module_slug, t.session_date),
    index('idx_muestreo_sessions_log_id').on(t.log_id),
  ],
)

export const muestreo_estanques = sqliteTable(
  'muestreo_estanques',
  {
    id: pk(),
    session_id: text('session_id')
      .notNull()
      .references(() => muestreo_sessions.id, { onDelete: 'cascade' }),
    sort_order: integer('sort_order').notNull().default(1),
    fecha: text('fecha').notNull(),
    grupo: text('grupo'),
    numero_estanque: text('numero_estanque').notNull(),
    responsable: text('responsable').notNull(),
    created_at: createdAt(),
    updated_at: updatedAt(),
    observaciones: text('observaciones'),
  },
  (t) => [
    uniqueIndex('muestreo_estanques_session_id_sort_order_key').on(t.session_id, t.sort_order),
    index('idx_muestreo_estanques_session').on(t.session_id),
  ],
)

export const muestreo_filas = sqliteTable(
  'muestreo_filas',
  {
    id: pk(),
    estanque_id: text('estanque_id')
      .notNull()
      .references(() => muestreo_estanques.id, { onDelete: 'cascade' }),
    numero_pez: integer('numero_pez').notNull(),
    peso: real('peso'),
    op_izq: integer('op_izq'),
    op_der: integer('op_der'),
    observaciones: text('observaciones'),
    created_at: createdAt(),
  },
  (t) => [
    uniqueIndex('muestreo_filas_estanque_id_numero_pez_key').on(t.estanque_id, t.numero_pez),
    index('idx_muestreo_filas_estanque').on(t.estanque_id),
  ],
)

// ───────────────────────── Bodega ─────────────────────────

export const bodega_config = sqliteTable('bodega_config', {
  id: pk(),
  cols: integer('cols').notNull().default(7),
  rows: integer('rows').notNull().default(6),
  created_at: createdAt(),
  updated_at: updatedAt(),
})

export const bodega_cargo_types = sqliteTable('bodega_cargo_types', {
  id: pk(),
  name: text('name').notNull(),
  slots_used: real('slots_used').notNull(),
  created_at: createdAt(),
})

export const bodega_products = sqliteTable('bodega_products', {
  id: pk(),
  nombre: text('nombre').notNull(),
  calibre: text('calibre').notNull(),
  fecha_venc: text('fecha_venc'),
  medicado: integer('medicado', { mode: 'boolean' }).notNull().default(false),
  cargo_type_id: text('cargo_type_id').references(() => bodega_cargo_types.id),
  ubicacion: text('ubicacion'),
  seccion: text('seccion').notNull(),
  seccion_half: integer('seccion_half', { mode: 'boolean' }).default(false),
  active: integer('active', { mode: 'boolean' }).default(true),
  created_by: text('created_by').references(() => profiles.id),
  created_at: createdAt(),
  updated_at: updatedAt(),
  nivel: integer('nivel').notNull().default(1),
})

export const bodega_history = sqliteTable('bodega_history', {
  id: pk(),
  product_id: text('product_id').references(() => bodega_products.id, { onDelete: 'set null' }),
  product_name: text('product_name').notNull(),
  action: text('action').notNull(),
  changes: text('changes', { mode: 'json' }),
  user_id: text('user_id').references(() => profiles.id),
  user_name: text('user_name').notNull(),
  created_at: createdAt(),
})

export const shift_handoffs = sqliteTable('shift_handoffs', {
  id: pk(),
  log_id: text('log_id').notNull().unique().references(() => logs.id, { onDelete: 'cascade' }),
  module_id: text('module_id').notNull().references(() => modules.id),
  source_date: text('source_date').notNull(),
  source_shift: text('source_shift').notNull(),
  note: text('note').notNull(),
  resolved_at: text('resolved_at'),
  resolved_by: text('resolved_by').references(() => profiles.id),
  resolved_by_name: text('resolved_by_name'),
}, table => [index('shift_handoffs_module_date_idx').on(table.module_id, table.source_date)])

export const bodega_stock_minimums = sqliteTable('bodega_stock_minimums', {
  id: pk(),
  nombre: text('nombre').notNull(),
  calibre: text('calibre').notNull(),
  medicado: integer('medicado', { mode: 'boolean' }).notNull(),
  minimum: integer('minimum').notNull(),
}, table => [uniqueIndex('bodega_stock_minimums_product_idx').on(table.nombre, table.calibre, table.medicado)])
