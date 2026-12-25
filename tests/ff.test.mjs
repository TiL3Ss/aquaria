import { createRequire } from 'node:module'
const load = createRequire(import.meta.url)
// node --require tsx/cjs --test tests/ff.test.mjs
const test = load('node:test')
const assert = load('node:assert/strict')
const { readFileSync } = load('node:fs')
const { createClient } = load('@libsql/client')
const { tursoQueries } = load('../src/db/queries')
const { tanks, encodeReadings, formatReadings, blowerAlert } = load('../src/lib/ffReadings')

test('Validación y umbral de FF', () => {
  assert.equal(encodeReadings({ blower: '', uv: '' }), null)
  assert.equal(blowerAlert('0,6'), false)
  assert.equal(blowerAlert('0,7'), true)
  assert.equal(blowerAlert('1.1'), true)
  for (const invalid of [{ uv: '1000' }, { uv: '1.1' }, { blower: '0,77' },
    { TK1: '1.23' }, { TK6_flow: '0.01' }, { TK1_plc: '9.123' }, { TK7: '1' }]) {
    assert.throws(() => encodeReadings(invalid))
  }
  assert.deepEqual(formatReadings(encodeReadings({ uv: '0', blower: '0', TK6_reference: '0' })),
    { uv: '0', blower: '0,0', TK6_reference: '0,00' })
})

test('Crear, reabrir y editar FF con Turso en memoria', async t => {
  const db = createClient({ url: 'file::memory:' })
  t.after(() => db.close())
  const sql = name => readFileSync('turso-fase1/drizzle/' + name + '.sql', 'utf8')
  await db.executeMultiple(sql('0000_init'))
  await db.executeMultiple(`PRAGMA foreign_keys=OFF;
    INSERT INTO modules VALUES ('m','FF','ff',1);
    INSERT INTO profiles(id,rut,full_name,email) VALUES ('u','1','Test','test@example.org');
    INSERT INTO logs(id,user_id,module_id,log_date,shift,operator_name) VALUES ('old','u','m','2026-01-01','dia','Test');
    INSERT INTO log_parameters(id,log_id) VALUES ('p','old');
    PRAGMA foreign_keys=ON;`)
  await db.executeMultiple(sql('0001_ff_readings'))
  const client = { ...tursoQueries('u', db, true), auth: { getUser: async () => ({ data: { user: { id: 'u' } } }) } }
  // Sustituir sesión, caché y navegación solo en este proceso de prueba.
  function stub(path, exports) {
    load.cache[load.resolve(path)] = { loaded: true, exports }
  }
  stub('../src/db/app-client', { createClient: async () => client, withDataWrite: (c, run) => run(c), dataWriteError: e => { throw e } })
  stub('next/cache', { revalidatePath() {} })
  stub('next/navigation', { redirect() {} })
  const { createLog, getLog, updateLog } = load('../src/app/dashboard/actions')
  assert.equal((await getLog('ff','2026-01-01','dia')).log.ff_readings, null)
  const ffDraft = { blower: '0,7', uv: '999' }
  assert.deepEqual([...tanks], ['TK1','TK2','TK3','TK4','TK5','TK6'])
  for (const tk of tanks) Object.assign(ffDraft, {
    [tk]: '0,0', [tk+'_plc']: '9,80', [tk+'_reference']: '0,00', [tk+'_flow']: '125,5'
  })
  const payload = { module_slug: 'ff', log_date: '2026-01-02', shift: 'dia', operator_name: 'Test', ffDraft,
    checklist_keys: ['test'], check_test: true,
    fisicoquimicos: [{ identifier: 'TK1', time_slot: '08:00', dissolved_o2: 8.5 }] }
  const read = () => getLog('ff',payload.log_date,'dia')
  assert.deepEqual(await createLog(payload), { success: true })
  const original = await read()
  assert.equal(original.fisicoquimicos.length, 1)
  assert.equal(Object.keys(JSON.parse(original.log.ff_readings)).length, 26)
  assert.deepEqual(formatReadings(original.log.ff_readings), ffDraft)
  ffDraft.TK6_flow = '0,0'
  for (let i=0; i<2; i++) {
    assert.deepEqual(await updateLog(original.log.id, payload), { success: true })
    const reopened = await read()
    assert.deepEqual(formatReadings(reopened.log.ff_readings), ffDraft)
    assert.equal(reopened.checklist.length, 1)
    assert.deepEqual(reopened.fisicoquimicos, original.fisicoquimicos)
  }
})
