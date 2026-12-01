import { DateTime } from 'luxon'

export function occurrences(schedule, from, to) {
  const zone = schedule.timezone || 'America/Sao_Paulo'
  const start = DateTime.fromISO(from, { zone }).startOf('day')
  const end = DateTime.fromISO(to, { zone }).endOf('day')
  if (!start.isValid || !end.isValid || end < start) return []
  const output = []
  const emit = (dt) => {
    if (dt.isValid && dt >= start && dt <= end) output.push({
      schedule_id: schedule.id,
      medication_id: schedule.medication_id,
      patient_id: schedule.patient_id,
      scheduled_at: dt.toUTC().toISO(),
      local_date: dt.setZone(zone).toISODate(),
      local_time: dt.setZone(zone).toFormat('HH:mm'),
    })
  }
  if (schedule.pattern === 'once') {
    if (schedule.first_at) emit(DateTime.fromISO(schedule.first_at).setZone(zone))
  } else if (schedule.pattern === 'interval_hours') {
    if (!schedule.first_at || !schedule.interval_hours) return []
    const hours = Number(schedule.interval_hours)
    let cursor = DateTime.fromISO(schedule.first_at).setZone(zone)
    const actualEnd = schedule.end_date ? DateTime.fromISO(schedule.end_date, { zone }).endOf('day') : end
    let guard = 0
    while (cursor < start && guard++ < 100000) cursor = cursor.plus({ hours })
    while (cursor <= end && cursor <= actualEnd && guard++ < 100000) {
      emit(cursor)
      cursor = cursor.plus({ hours })
    }
  } else {
    const first = DateTime.fromISO(schedule.start_date, { zone }).startOf('day')
    const last = schedule.end_date ? DateTime.fromISO(schedule.end_date, { zone }).endOf('day') : end
    const times = Array.isArray(schedule.times) ? schedule.times : []
    let day = first > start ? first : start
    while (day <= end && day <= last) {
      const elapsed = Math.round(day.diff(first, 'days').days)
      if (schedule.pattern === 'daily' || (schedule.pattern === 'every_days' && elapsed % Number(schedule.every_days) === 0)) {
        for (const time of times) {
          const dt = DateTime.fromISO(`${day.toISODate()}T${time}`, { zone })
          emit(dt)
        }
      }
      day = day.plus({ days: 1 })
    }
  }
  return output.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
}

export function localDate(date = new Date()) {
  return DateTime.fromJSDate(date).toISODate()
}

export function dateRange(daysBack, daysForward = 0) {
  const now = DateTime.local()
  return [now.minus({ days: daysBack }).toISODate(), now.plus({ days: daysForward }).toISODate()]
}
