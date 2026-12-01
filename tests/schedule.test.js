import test from 'node:test'
import assert from 'node:assert/strict'
import { occurrences } from '../src/schedule.js'

const base = { id: 'schedule', medication_id: 'med', patient_id: 'person', timezone: 'America/Sao_Paulo', start_date: '2026-11-30', end_date: null, times: [] }

test('doses diárias preservam os horários locais', () => {
  const result = occurrences({ ...base, pattern: 'daily', times: ['08:00', '20:00'] }, '2026-11-30', '2026-12-01')
  assert.equal(result.length, 4)
  assert.equal(result[0].scheduled_at, '2026-11-30T11:00:00.000Z')
  assert.deepEqual(result.map(x => x.local_time), ['08:00', '20:00', '08:00', '20:00'])
})

test('dias intercalados contam a partir do início', () => {
  const result = occurrences({ ...base, pattern: 'every_days', every_days: 2, times: ['09:00'] }, '2026-11-30', '2026-12-05')
  assert.deepEqual(result.map(x => x.local_date), ['2026-11-30', '2026-12-02', '2026-12-04'])
})

test('intervalo em horas continua entre dias', () => {
  const result = occurrences({ ...base, pattern: 'interval_hours', interval_hours: 8, first_at: '2026-11-30T11:00:00.000Z' }, '2026-11-30', '2026-12-01')
  assert.deepEqual(result.slice(0, 4).map(x => `${x.local_date} ${x.local_time}`), ['2026-11-30 08:00', '2026-11-30 16:00', '2026-12-01 00:00', '2026-12-01 08:00'])
})

test('dose pontual gera uma ocorrência e respeita a janela', () => {
  const schedule = { ...base, pattern: 'once', first_at: '2026-11-30T15:00:00.000Z' }
  assert.equal(occurrences(schedule, '2026-11-30', '2026-12-01').length, 1)
  assert.equal(occurrences(schedule, '2026-12-01', '2026-12-02').length, 0)
})
