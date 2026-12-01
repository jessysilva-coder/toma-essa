import { createClient } from '@supabase/supabase-js'
import { DateTime } from 'luxon'
import { occurrences, localDate, dateRange } from './schedule.js'
import { validateNewPassword } from './auth.js'
import { supabaseUrl, supabasePublishableKey } from './config.js'
import './style.css'

const root = document.querySelector('#app')
const url = import.meta.env.VITE_SUPABASE_URL || supabaseUrl
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || supabasePublishableKey
const db = url && key && !url.includes('SEU-PROJETO') ? createClient(url, key) : null
const state = { user: null, page: 'inicio', selected: null, data: {}, authMode: 'login', alertShown: false, loading: false }
const tables = ['patients', 'medications', 'schedules', 'dose_logs', 'stock_entries', 'appointments', 'health_entries']
const labels = { comprimido: 'Comprimido', capsula: 'Cápsula', gota: 'Gota', ml: 'mL', injetavel: 'Injetável' }
const icons = { comprimido: '◧', capsula: '💊', gota: '💧', ml: '⚗', injetavel: '✚' }
const healthLabels = { symptom: 'Sintoma', pressure: 'Pressão', weight: 'Peso', glucose: 'Glicose', menstruation: 'Menstruação' }
const nav = [['inicio', '⌂', 'Hoje'], ['agendamentos', '◷', 'Agendamentos'], ['consultas', '▦', 'Consultas'], ['estoque', '▤', 'Estoque'], ['saude', '♡', 'Saúde'], ['pessoas', '♙', 'Pessoas']]
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const attr = esc
const fmtDate = value => value ? DateTime.fromISO(value).setLocale('pt-BR').toFormat('dd/LL/yyyy') : '—'
const fmtDateTime = value => value ? DateTime.fromISO(value).setLocale('pt-BR').toFormat('dd/LL/yyyy HH:mm') : '—'
const fmtTime = value => value ? DateTime.fromISO(value).setLocale('pt-BR').toFormat('HH:mm') : '—'
const toLocalInput = value => value ? DateTime.fromISO(value).toFormat("yyyy-LL-dd'T'HH:mm") : ''
const num = value => Number(value ?? 0)
const quantity = value => Number(num(value).toFixed(3)).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
const patient = id => state.data.patients?.find(x => x.id === id)
const med = id => state.data.medications?.find(x => x.id === id)
const selectedPatient = () => patient(state.selected)
const mine = table => (state.data[table] || []).filter(x => x.patient_id === state.selected)
const keyOf = (scheduleId, at) => `${scheduleId}|${Math.round(new Date(at).getTime() / 1000)}`
const logsMap = () => new Map((state.data.dose_logs || []).map(x => [keyOf(x.schedule_id, x.scheduled_at), x]))
const firstScheduleDate = () => (state.data.schedules || []).map(x => x.start_date).sort()[0] || localDate()

function toast(message, error = false) {
  document.querySelector('.toast')?.remove()
  const el = document.createElement('div')
  el.className = `toast${error ? ' error' : ''}`
  el.setAttribute('role', 'status')
  el.textContent = message
  document.body.append(el)
  setTimeout(() => el.remove(), 5000)
}

function modal(content) {
  document.querySelector('#modal-root')?.remove()
  const host = document.createElement('div')
  host.id = 'modal-root'
  host.className = 'overlay'
  host.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${content}</div>`
  host.addEventListener('click', e => { if (e.target === host) host.remove() })
  document.body.append(host)
  host.querySelector('input,select,button')?.focus()
}
const closeModal = () => document.querySelector('#modal-root')?.remove()
const modalHeader = (title, subtitle = '') => `<div class="modal-head"><div><h2>${esc(title)}</h2>${subtitle ? `<p class="muted tiny">${esc(subtitle)}</p>` : ''}</div><button type="button" data-action="close-modal" aria-label="Fechar">×</button></div><div class="divider"></div>`
const field = (label, name, type = 'text', value = '', opts = {}) => `<div class="field${opts.full ? ' full' : ''}"><label for="f-${name}">${label}${opts.required === false ? '' : ' *'}</label><input id="f-${name}" name="${name}" type="${type}" value="${attr(value)}" ${opts.required === false ? '' : 'required'} ${opts.min != null ? `min="${opts.min}"` : ''} ${opts.step ? `step="${opts.step}"` : ''} ${opts.placeholder ? `placeholder="${attr(opts.placeholder)}"` : ''}></div>`
const selectField = (label, name, options, value, full = false) => `<div class="field${full ? ' full' : ''}"><label for="f-${name}">${label} *</label><select id="f-${name}" name="${name}" required>${options.map(([v, t]) => `<option value="${attr(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`
const textareaField = (label, name, value = '') => `<div class="field full"><label for="f-${name}">${label}</label><textarea id="f-${name}" name="${name}">${esc(value)}</textarea></div>`
const formActions = (text = 'Salvar') => `<div class="form-actions"><button type="button" class="button ghost" data-action="close-modal">Cancelar</button><button class="button" type="submit">${esc(text)}</button></div>`
const passwordField = (label, name, autocomplete) => `<div class="field"><label for="${name}">${label}</label><div class="password-wrap"><input id="${name}" name="${name}" type="password" minlength="6" autocomplete="${autocomplete}" required><button type="button" class="password-toggle" data-action="toggle-password" data-target="${name}" aria-label="Mostrar ${label.toLowerCase()}" aria-pressed="false" title="Mostrar senha">👁</button></div></div>`
const scheduleTimeRow = (time = '') => `<div class="time-row"><input name="times" type="time" value="${attr(time)}" required><button type="button" class="button small ghost" data-action="remove-time" aria-label="Remover horário">Remover</button></div>`

function syncTimeRows(form) {
  const rows = [...form.querySelectorAll('.time-row')]
  rows.forEach((row, index) => {
    row.querySelector('input').setAttribute('aria-label', `Horário ${index + 1}`)
    row.querySelector('[data-action="remove-time"]').disabled = rows.length === 1
  })
}

function syncScheduleFields(form) {
  const pattern = form.elements.pattern.value
  const visible = {
    start: ['daily', 'every_days'],
    end: ['daily', 'every_days', 'interval_hours'],
    times: ['daily', 'every_days'],
    every_days: ['every_days'],
    interval_hours: ['interval_hours'],
    first_at: ['interval_hours', 'once'],
  }
  for (const group of form.querySelectorAll('[data-schedule-group]')) {
    const show = visible[group.dataset.scheduleGroup]?.includes(pattern) || false
    group.classList.toggle('hidden', !show)
    group.querySelectorAll('input').forEach(input => { input.disabled = !show })
  }
  form.querySelector('[data-schedule-group="first_at"] label').textContent = pattern === 'once' ? 'Data e hora da dose *' : 'Data e hora da primeira dose *'
  syncTimeRows(form)
}

function syncHealthFields(form) {
  const kind = form.elements.kind.value
  const value = form.querySelector('[data-health-group="value"]')
  const secondary = form.querySelector('[data-health-group="secondary"]')
  const numeric = ['pressure', 'weight', 'glucose'].includes(kind)
  value.classList.toggle('hidden', !numeric)
  secondary.classList.toggle('hidden', kind !== 'pressure')
  value.querySelector('input').disabled = !numeric
  secondary.querySelector('input').disabled = kind !== 'pressure'
  value.querySelector('input').required = numeric
  secondary.querySelector('input').required = kind === 'pressure'
  value.querySelector('label').textContent = kind === 'weight' ? 'Peso (kg)' : kind === 'glucose' ? 'Glicose (mg/dL)' : 'Sistólica (mmHg)'
  secondary.querySelector('label').textContent = 'Diastólica (mmHg)'
  form.elements.description.required = kind === 'symptom'
  form.querySelector('label[for="f-description"]').textContent = kind === 'symptom' ? 'Descreva o sintoma *' : 'Observações'
}

function allOccurrences(from, to) {
  return (state.data.schedules || []).flatMap(s => occurrences(s, from, to)).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
}
function enriched(from, to, patientId = state.selected) {
  const map = logsMap()
  return allOccurrences(from, to).filter(x => !patientId || x.patient_id === patientId).map(x => ({ ...x, log: map.get(keyOf(x.schedule_id, x.scheduled_at)), medication: med(x.medication_id), person: patient(x.patient_id) }))
}
function stockOf(medication) {
  const added = (state.data.stock_entries || []).filter(x => x.medication_id === medication.id).reduce((a, x) => a + num(x.quantity), 0)
  const used = (state.data.dose_logs || []).filter(x => x.medication_id === medication.id && x.status === 'taken').reduce((a, x) => a + num(x.units_used), 0)
  return num(medication.initial_stock) + added - used
}
function statusOf(item) {
  if (item.log?.status === 'taken') return ['Tomado', 'taken']
  if (item.log?.status === 'skipped') return ['Pulado', 'skipped']
  if (new Date(item.scheduled_at).getTime() < Date.now()) return ['Atrasado', 'overdue']
  return ['Pendente', 'upcoming']
}
function icon(form) { return `<span class="pill-icon ${attr(form || '')}" aria-label="${attr(labels[form] || 'Medicamento')}">${icons[form] || '◧'}</span>` }
function empty(text, symbol = '✦') { return `<div class="empty"><span class="emoji">${symbol}</span>${esc(text)}</div>` }

async function fetchAll(table) {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select('*').eq('owner_id', state.user.id).order('id').range(from, from + 999)
    if (error) throw error
    rows.push(...data)
    if (data.length < 1000) break
  }
  return rows
}
async function loadData() {
  if (!state.user || state.loading) return
  state.loading = true
  try {
    const results = await Promise.all(tables.map(fetchAll))
    state.data = Object.fromEntries(tables.map((t, i) => [t, results[i]]))
    if (!state.data.patients.length) {
      const self = { owner_id: state.user.id, name: state.user.email?.split('@')[0] || 'Eu', relationship: 'Eu' }
      const { data, error } = await db.from('patients').insert(self).select().single()
      if (error) throw error
      state.data.patients = [data]
    }
    const saved = localStorage.getItem(`toma-essa-patient-${state.user.id}`)
    if (!patient(state.selected)) state.selected = patient(saved)?.id || state.data.patients[0].id
    render()
    const old = enriched(firstScheduleDate(), localDate(), null).filter(x => !x.log && new Date(x.scheduled_at) < new Date())
    if (old.length && !state.alertShown) {
      state.alertShown = true
      modal(modalHeader('Você tem doses em atraso', `${old.length} ${old.length === 1 ? 'dose ainda não registrada' : 'doses ainda não registradas'}`) + `<p>Abra a lista de hoje e registre as doses tomadas ou puladas.</p><div class="form-actions"><button class="button" data-action="close-modal">Ver minha lista</button></div>`)
    }
  } catch (error) {
    console.error(error)
    toast(`Não foi possível carregar seus dados: ${error.message}`, true)
  } finally { state.loading = false }
}

function renderAuth() {
  root.innerHTML = `<div class="auth-page"><div class="auth-art"><img src="${import.meta.env.BASE_URL}logo.png" alt="Toma Essa!" /><h1>Seu cuidado, todos os dias.</h1><p>Um lugar para acompanhar doses, tratamentos, consultas e o histórico de saúde de quem você cuida.</p></div><div class="auth-panel"><div class="auth-card"><p class="eyebrow">Bem-vindo ao Toma Essa!</p><h2>${state.authMode === 'login' ? 'Entre na sua conta' : 'Crie sua conta'}</h2><p class="muted">Seus registros ficam disponíveis só para você.</p><div class="tabs"><button class="${state.authMode === 'login' ? 'active' : ''}" data-action="auth-tab" data-mode="login">Entrar</button><button class="${state.authMode === 'signup' ? 'active' : ''}" data-action="auth-tab" data-mode="signup">Criar conta</button></div><form data-form="auth"><div class="field"><label for="auth-email">E-mail</label><input id="auth-email" name="email" type="email" autocomplete="email" required></div>${passwordField('Senha', 'auth-password', state.authMode === 'login' ? 'current-password' : 'new-password')}${state.authMode === 'signup' ? passwordField('Confirme a senha', 'auth-password-confirm', 'new-password') : ''}<button class="button" type="submit">${state.authMode === 'login' ? 'Entrar' : 'Criar conta'}</button></form>${state.authMode === 'login' ? '<p class="tiny muted" style="margin-top:1rem"><button class="button secondary small" data-action="reset-password">Esqueci minha senha</button></p>' : '<p class="tiny muted" style="margin-top:1rem">Você poderá precisar confirmar seu e-mail antes de entrar.</p>'}</div></div></div>`
}

function render() {
  if (!db) {
    root.innerHTML = `<div class="card setup"><img src="${import.meta.env.BASE_URL}logo.png" alt="Toma Essa!" style="width:110px;border-radius:18px"><h1>Configuração pendente</h1><p>Para conectar este app ao Supabase, defina <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> no build. O projeto inclui o arquivo SQL e as instruções de publicação.</p></div>`
    return
  }
  if (!state.user) return renderAuth()
  const options = state.data.patients || []
  root.innerHTML = `<div class="app-shell"><aside class="sidebar"><div class="brand"><img src="${import.meta.env.BASE_URL}logo.png" alt="" /><div><strong>Toma Essa!</strong><small>Seu cuidado em dia</small></div></div><nav class="nav" aria-label="Menu principal">${nav.map(([p, i, text]) => `<button class="${state.page === p ? 'active' : ''}" data-action="navigate" data-page="${p}"><span class="ico">${i}</span>${text}</button>`).join('')}</nav><div class="side-bottom"><small>${esc(state.user.email)}</small><button data-action="logout">Sair da conta</button></div></aside><main class="main"><div class="topbar"><div><p class="eyebrow">Toma Essa! · acompanhamento</p><h1>${{ inicio: 'Hoje', agendamentos: 'Agendamentos', consultas: 'Próximas consultas', estoque: 'Estoque e reposição', saude: 'Acompanhamento de saúde', pessoas: 'Pessoas acompanhadas' }[state.page]}</h1><p class="muted">${{ inicio: 'Tudo que precisa ser feito, para todas as pessoas.', agendamentos: 'Organize os horários de cada tratamento.', consultas: 'Mantenha os próximos compromissos à vista.', estoque: 'Saiba quanto resta e quando repor.', saude: 'Registre medidas e sintomas em um só lugar.', pessoas: 'Cuide de cada pessoa de forma separada.' }[state.page]}</p></div>${state.page === 'inicio' ? `<div class="patient-select"><span>♙</span> Todas as pessoas</div>` : `<div class="patient-select"><span>◉</span><label class="hidden" for="patient-picker">Pessoa</label><select id="patient-picker" aria-label="Pessoa acompanhada">${options.map(p => `<option value="${p.id}" ${p.id === state.selected ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>`}</div>${renderPage()}</main></div>`
}
function renderPage() {
  switch (state.page) {
    case 'agendamentos': return renderSchedules()
    case 'consultas': return renderAppointments()
    case 'estoque': return renderStock()
    case 'saude': return renderHealth()
    case 'pessoas': return renderPeople()
    default: return renderHome()
  }
}

function renderHome() {
  const [weekStart, futureEnd] = dateRange(6, 14)
  const today = localDate()
  const all = enriched(weekStart, futureEnd, null)
  const todayItems = all.filter(x => x.local_date === today)
  const overdue = enriched(firstScheduleDate(), today, null).filter(x => !x.log && new Date(x.scheduled_at) < new Date())
  const taken = todayItems.filter(x => x.log?.status === 'taken').length
  const skipped = todayItems.filter(x => x.log?.status === 'skipped').length
  const low = (state.data.medications || []).filter(x => x.active && stockOf(x) <= num(x.low_stock_threshold))
  const nextAppt = (state.data.appointments || []).filter(x => new Date(x.starts_at) >= new Date()).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0]
  const currentMeds = (state.data.medications || []).filter(x => x.active)
  const grouped = todayItems.reduce((groups, x) => { (groups[x.local_time] ||= []).push(x); return groups }, {})
  const overduePast = overdue.filter(x => x.local_date < today)
  const overduePanel = overduePast.length ? `<section class="card overdue-panel"><details><summary>Ver ${overduePast.length} ${overduePast.length === 1 ? 'dose anterior em atraso' : 'doses anteriores em atraso'}</summary><div class="list" style="margin-top:1rem">${overduePast.map(doseRow).join('')}</div></details></section>` : ''
  return `<div class="stats"><div class="stat"><small>Doses de hoje</small><strong>${todayItems.length}</strong></div><div class="stat success"><small>Tomadas</small><strong>${taken}</strong></div><div class="stat warning"><small>Puladas</small><strong>${skipped}</strong></div><div class="stat warning"><small>Em atraso</small><strong>${overdue.length}</strong></div></div>${overdue.length ? `<div class="alert"><strong>${overdue.length} ${overdue.length === 1 ? 'dose em atraso' : 'doses em atraso'}</strong>Registre as doses tomadas ou puladas na lista.</div>` : ''}${overduePanel}<div class="grid grid-2"><section class="card agenda-card"><div class="section-head"><div><h2>Agenda de hoje</h2><p class="muted tiny">${fmtDate(today)} · todas as pessoas</p></div><button class="button small" data-action="navigate" data-page="agendamentos">Agendar dose</button></div><div class="agenda-list">${todayItems.length ? Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([time, items]) => `<div class="time-group"><div class="time-label">${esc(time)}</div><div class="time-items">${items.map(doseRow).join('')}</div></div>`).join('') : empty('Nenhuma dose agendada para hoje.', '☀')}</div></section><div class="stack"><section class="card"><h2>Últimos 7 dias</h2><p class="muted tiny">Doses tomadas, puladas e sem registro</p>${weekMap(all.filter(x => x.local_date <= today), weekStart, today)}</section><section class="card"><div class="section-head"><h2>Próxima consulta</h2><button class="button secondary small" data-action="navigate" data-page="consultas">Ver agenda</button></div>${nextAppt ? `<strong>${esc(nextAppt.title)}</strong><p class="muted">${fmtDateTime(nextAppt.starts_at)} · ${esc(patient(nextAppt.patient_id)?.name)}${nextAppt.location ? ` · ${esc(nextAppt.location)}` : ''}</p>` : empty('Nenhuma consulta futura cadastrada.', '▦')}</section></div></div><div class="grid grid-2" style="margin-top:1rem"><section class="card"><div class="section-head"><h2>Medicamentos em uso</h2><button class="button secondary small" data-action="navigate" data-page="agendamentos">Ver todos</button></div><div class="list">${currentMeds.length ? currentMeds.map(m => { const last = (state.data.dose_logs || []).filter(l => l.medication_id === m.id && l.status === 'taken').sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))[0]; return `<div class="list-row"><div class="row-main">${icon(m.form)}<div><h3>${esc(m.name)}</h3><small>${esc(patient(m.patient_id)?.name)} · ${esc(m.dosage)}<br>Última dose: ${last ? fmtDateTime(last.recorded_at) : 'sem registro'}</small></div></div></div>` }).join('') : empty('Cadastre um medicamento para começar.', '💊')}</div></section><section class="card"><h2>Estoque em atenção</h2>${low.length ? `<div class="list">${low.map(m => `<div class="list-row"><div class="row-main">${icon(m.form)}<div><h3>${esc(m.name)}</h3><small>${esc(patient(m.patient_id)?.name)} · restam ${quantity(stockOf(m))} ${esc(labels[m.form].toLowerCase())}${stockOf(m) !== 1 ? 's' : ''}</small></div></div><span class="badge overdue">Comprar</span></div>`).join('')}</div>` : empty('Nenhum medicamento precisa de reposição.', '✓')}</section></div>`
}

function doseRow(item) {
  const [label, cls] = statusOf(item)
  return `<div class="list-row dose-row"><div class="row-main">${icon(item.medication?.form)}<div><span class="patient-tag">${esc(item.person?.name || '')}</span><h3>${esc(item.medication?.name || 'Medicamento removido')}</h3><small>${item.local_date === localDate() ? '' : fmtDate(item.local_date) + ' · '}${esc(item.medication?.dosage || '')}${item.log?.recorded_at ? ` · registrado ${fmtDateTime(item.log.recorded_at)}` : ''}</small></div></div><div class="actions"><span class="badge ${cls}">${label}</span><button class="dose-check ${cls === 'taken' ? 'checked' : ''}" data-action="dose" data-status="taken" data-schedule="${item.schedule_id}" data-at="${attr(item.scheduled_at)}" aria-label="Marcar ${attr(item.medication?.name)} como tomada" title="Marcar como tomada">${cls === 'taken' ? '✓' : ''}</button><button class="button small ghost skip-button" data-action="dose" data-status="skipped" data-schedule="${item.schedule_id}" data-at="${attr(item.scheduled_at)}">Pular</button></div></div>`
}

function weekMap(items, from, to) {
  const days = []
  let d = DateTime.fromISO(from)
  const end = DateTime.fromISO(to)
  while (d <= end) { days.push(d.toISODate()); d = d.plus({ days: 1 }) }
  return `<div class="week">${days.map(day => { const doses = items.filter(x => x.local_date === day && new Date(x.scheduled_at) <= new Date()); const taken = doses.filter(x => x.log?.status === 'taken').length; const skipped = doses.filter(x => x.log?.status === 'skipped').length; const cls = !doses.length ? 'none' : taken === doses.length ? 'ok' : skipped || taken ? 'partial' : 'miss'; const mark = !doses.length ? '—' : `${taken}/${doses.length}`; return `<div class="week-day"><span>${DateTime.fromISO(day).setLocale('pt-BR').toFormat('ccc').slice(0, 3)}</span><b class="${cls}">${mark}</b><small>${DateTime.fromISO(day).toFormat('dd/LL')}</small></div>` }).join('')}</div><div class="legend"><span>✓ todas tomadas</span><span>◐ parcial ou pulada</span><span>○ sem registro</span></div>`
}

function renderSchedules() {
  const medications = mine('medications').sort((a, b) => a.name.localeCompare(b.name))
  const schedules = mine('schedules').sort((a, b) => a.start_date.localeCompare(b.start_date))
  return `<div class="grid grid-2"><section class="card"><div class="section-head"><div><h2>Medicamentos</h2><p class="muted tiny">${medications.length} cadastrados para ${esc(selectedPatient()?.name)}</p></div><button class="button small" data-action="open-form" data-type="medication">Adicionar</button></div><div class="list">${medications.length ? medications.map(m => `<div class="list-row"><div class="row-main">${icon(m.form)}<div><h3>${esc(m.name)}</h3><small>${esc(m.dosage)} · ${esc(labels[m.form])}${m.active ? '' : ' · inativo'}</small></div></div><div class="actions"><button class="button small secondary" data-action="open-form" data-type="medication" data-id="${m.id}">Editar</button></div></div>`).join('') : empty('Adicione o primeiro medicamento.', '💊')}</div></section><section class="card"><div class="section-head"><div><h2>Horários e tratamentos</h2><p class="muted tiny">Doses diárias, intercaladas, por intervalo ou pontuais</p></div><button class="button small" data-action="open-form" data-type="schedule">Agendar</button></div><div class="list">${schedules.length ? schedules.map(s => { const m = med(s.medication_id); const desc = scheduleDescription(s); return `<div class="list-row"><div class="row-main">${icon(m?.form)}<div><h3>${esc(m?.name || 'Medicamento removido')}</h3><small>${esc(desc)}<br>${fmtDate(s.start_date)}${s.end_date ? ` a ${fmtDate(s.end_date)}` : ' em diante'}${s.active ? '' : ' · encerrado'}</small></div></div><div class="actions"><button class="button small secondary" data-action="open-form" data-type="schedule" data-id="${s.id}">Editar</button><button class="button small ghost" data-action="end-schedule" data-id="${s.id}" ${s.active ? '' : 'disabled'}>Encerrar</button></div></div>` }).join('') : empty('Nenhum horário criado ainda.', '◷')}</div></section></div>`
}
function scheduleDescription(s) {
  if (s.pattern === 'once') return `Dose pontual: ${fmtDateTime(s.first_at)}`
  if (s.pattern === 'interval_hours') return `A cada ${s.interval_hours} ${num(s.interval_hours) === 1 ? 'hora' : 'horas'}, desde ${fmtDateTime(s.first_at)}`
  const times = (s.times || []).join(', ')
  return s.pattern === 'every_days' ? `A cada ${s.every_days} dias · ${times}` : `Todos os dias · ${times}`
}

function renderAppointments() {
  const upcoming = mine('appointments').filter(x => new Date(x.starts_at) >= new Date()).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const past = mine('appointments').filter(x => new Date(x.starts_at) < new Date()).sort((a, b) => b.starts_at.localeCompare(a.starts_at)).slice(0, 10)
  const row = a => `<div class="list-row"><div class="row-main"><span class="pill-icon">▦</span><div><h3>${esc(a.title)}</h3><small>${fmtDateTime(a.starts_at)}${a.specialty ? ` · ${esc(a.specialty)}` : ''}${a.location ? `<br>${esc(a.location)}` : ''}</small></div></div><div class="actions"><button class="button small secondary" data-action="open-form" data-type="appointment" data-id="${a.id}">Editar</button><button class="button small danger" data-action="delete" data-table="appointments" data-id="${a.id}">Excluir</button></div></div>`
  return `<section class="card"><div class="section-head"><div><h2>Calendário de consultas</h2><p class="muted tiny">Consultas de ${esc(selectedPatient()?.name)}</p></div><button class="button" data-action="open-form" data-type="appointment">Nova consulta</button></div><h3>Próximas</h3><div class="list">${upcoming.length ? upcoming.map(row).join('') : empty('Nenhuma consulta futura cadastrada.', '▦')}</div>${past.length ? `<div class="divider"></div><h3>Recentes</h3><div class="list">${past.map(row).join('')}</div>` : ''}</section>`
}

function renderStock() {
  const medications = mine('medications').filter(x => x.active).sort((a, b) => stockOf(a) - stockOf(b))
  const low = medications.filter(x => stockOf(x) <= num(x.low_stock_threshold))
  return `${low.length ? `<div class="alert"><strong>${low.length} ${low.length === 1 ? 'medicamento precisa' : 'medicamentos precisam'} de reposição</strong>O aviso aparece quando o saldo chega ao limite definido para cada medicamento.</div>` : ''}<section class="card"><div class="section-head"><div><h2>Quantidades disponíveis</h2><p class="muted tiny">Cada dose marcada como tomada é descontada automaticamente.</p></div><button class="button" data-action="open-form" data-type="medication">Novo medicamento</button></div>${medications.length ? `<div class="table-wrap"><table><thead><tr><th>Medicamento</th><th>Saldo</th><th>Avisar em</th><th>Última reposição</th><th></th></tr></thead><tbody>${medications.map(m => { const entries = (state.data.stock_entries || []).filter(x => x.medication_id === m.id).sort((a, b) => b.recorded_at.localeCompare(a.recorded_at)); return `<tr><td><div class="row-main">${icon(m.form)}<div><strong>${esc(m.name)}</strong><br><small class="muted">${esc(m.dosage)}</small></div></div></td><td><strong>${quantity(stockOf(m))}</strong> ${esc(labels[m.form].toLowerCase())}${stockOf(m) <= num(m.low_stock_threshold) ? '<br><span class="badge overdue">Comprar</span>' : ''}</td><td>${quantity(m.low_stock_threshold)}</td><td>${entries[0] ? fmtDate(entries[0].recorded_at) : '—'}</td><td><button class="button small secondary" data-action="open-form" data-type="stock" data-id="${m.id}">Repor</button></td></tr>` }).join('')}</tbody></table></div>` : empty('Cadastre medicamentos para controlar o estoque.', '▤')}</section>`
}

function healthValue(entry) {
  if (entry.kind === 'pressure') return `${quantity(entry.value)}/${quantity(entry.value_secondary)} mmHg`
  if (entry.kind === 'weight') return `${quantity(entry.value)} kg`
  if (entry.kind === 'glucose') return `${quantity(entry.value)} mg/dL`
  return entry.description || 'Registro'
}
function miniChart(series) {
  const values = series.flat().filter(Number.isFinite)
  if (!values.length) return `<div class="chart-empty">Adicione registros para ver a evolução.</div>`
  const min = Math.min(...values) - 2
  const max = Math.max(...values) + 2
  const palette = ['#a9564d', '#d39868']
  return `<svg class="mini-chart" viewBox="0 0 300 90" role="img" aria-label="Gráfico de evolução"><line x1="8" y1="78" x2="292" y2="78" stroke="#eadfdb"/>${series.map((set, index) => { const points = set.map((value, i) => `${10 + (i * 280 / Math.max(1, set.length - 1))},${75 - ((value - min) / Math.max(1, max - min)) * 65}`).join(' '); return `<polyline fill="none" stroke="${palette[index]}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${points}"/>` }).join('')}</svg>`
}
const healthQuickAction = (kind, label) => `<button class="button small secondary chart-add" data-action="open-form" data-type="health" data-kind="${kind}">+ ${label}</button>`
function renderHealth() {
  const entries = mine('health_entries').sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
  const [start] = dateRange(14)
  const recent = entries.filter(x => x.occurred_at.slice(0, 10) >= start)
  const lastWeight = entries.find(x => x.kind === 'weight')
  const lastPressure = entries.find(x => x.kind === 'pressure')
  const symptoms = recent.filter(x => x.kind === 'symptom').length
  const chartStart = DateTime.local().minus({ days: 90 }).toMillis()
  const weights = entries.filter(x => x.kind === 'weight' && new Date(x.occurred_at).getTime() >= chartStart).slice().reverse()
  const pressures = entries.filter(x => x.kind === 'pressure' && new Date(x.occurred_at).getTime() >= chartStart).slice().reverse()
  const row = e => `<div class="list-row"><div class="row-main"><span class="pill-icon ${e.kind === 'symptom' ? 'capsula' : ''}">${{ symptom: '☼', pressure: '♡', weight: '⚖', glucose: '◈', menstruation: '●' }[e.kind]}</span><div><h3>${esc(healthLabels[e.kind])}: ${esc(healthValue(e))}</h3><small>${fmtDateTime(e.occurred_at)}${e.description && ['pressure', 'weight', 'glucose'].includes(e.kind) ? ` · ${esc(e.description)}` : ''}</small></div></div><div class="actions"><button class="button small danger" data-action="delete" data-table="health_entries" data-id="${e.id}">Excluir</button></div></div>`
  return `<div class="stats health-stats"><div class="stat"><small>Sintomas · 15 dias</small><strong>${symptoms}</strong></div><div class="stat"><small>Último peso</small><strong>${lastWeight ? `${quantity(lastWeight.value)} kg` : '—'}</strong></div><div class="stat"><small>Última pressão</small><strong>${lastPressure ? `${quantity(lastPressure.value)}/${quantity(lastPressure.value_secondary)}` : '—'}</strong></div></div><div class="grid grid-2" style="margin-bottom:1rem"><section class="card"><div class="section-head"><div><h2>Evolução do peso</h2><p class="muted tiny">Últimos 3 meses</p></div><strong>${lastWeight ? `${quantity(lastWeight.value)} kg` : '—'}</strong></div>${miniChart([weights.map(x => num(x.value))])}${healthQuickAction('weight', 'Registrar peso')}</section><section class="card"><div class="section-head"><div><h2>Pressão arterial</h2><p class="muted tiny">Últimos 3 meses</p></div><strong>${lastPressure ? `${quantity(lastPressure.value)}/${quantity(lastPressure.value_secondary)}` : '—'}</strong></div>${miniChart([pressures.map(x => num(x.value)), pressures.map(x => num(x.value_secondary))])}${healthQuickAction('pressure', 'Registrar pressão')}</section></div><section class="card"><div class="section-head"><div><h2>Registros de saúde</h2><p class="muted tiny">Sintomas, pressão, peso, glicose e menstruação</p></div><div class="actions"><button class="button secondary" data-action="pdf">Baixar resumo PDF</button><button class="button" data-action="open-form" data-type="health">Novo registro</button></div></div><div class="list">${entries.length ? entries.map(row).join('') : empty('Nenhum registro de saúde ainda.', '♡')}</div></section>`
}

function renderPeople() {
  const people = state.data.patients || []
  return `<section class="card"><div class="section-head"><div><h2>Quem você acompanha</h2><p class="muted tiny">Cada pessoa tem seus próprios medicamentos, consultas e registros.</p></div><button class="button" data-action="open-form" data-type="patient">Adicionar pessoa</button></div><div class="grid grid-2">${people.map(p => `<div class="list-row"><div class="row-main"><span class="pill-icon">♙</span><div><h3>${esc(p.name)}</h3><small>${esc(p.relationship)}${p.birth_date ? ` · Nasc. ${fmtDate(p.birth_date)}` : ''}<br>${(state.data.medications || []).filter(m => m.patient_id === p.id && m.active).length} medicamentos ativos</small></div></div><div class="actions"><button class="button small secondary" data-action="select-patient" data-id="${p.id}">Ver</button><button class="button small ghost" data-action="open-form" data-type="patient" data-id="${p.id}">Editar</button></div></div>`).join('')}</div></section>`
}

function openForm(type, id, preset) {
  const d = type === 'stock' ? med(id) : ({ patient: 'patients', medication: 'medications', schedule: 'schedules', appointment: 'appointments', health: 'health_entries' }[type] ? state.data[{ patient: 'patients', medication: 'medications', schedule: 'schedules', appointment: 'appointments', health: 'health_entries' }[type]]?.find(x => x.id === id) : null)
  let body = ''
  if (type === 'patient') body = `<form data-form="patient" data-id="${attr(id || '')}"><div class="form-grid">${field('Nome', 'name', 'text', d?.name || '')}${field('Vínculo', 'relationship', 'text', d?.relationship || 'Pessoa acompanhada')}${field('Data de nascimento', 'birth_date', 'date', d?.birth_date || '', { required: false })}</div>${formActions()}</form>`
  if (type === 'medication') body = `<form data-form="medication" data-id="${attr(id || '')}"><div class="form-grid">${field('Nome do medicamento', 'name', 'text', d?.name || '')}${selectField('Forma', 'form', Object.entries(labels), d?.form || 'comprimido')}${field('Dosagem prescrita', 'dosage', 'text', d?.dosage || '', { placeholder: 'Ex.: 1 comprimido de 500 mg' })}${field('Unidades descontadas por dose', 'units_per_dose', 'number', d?.units_per_dose ?? 1, { min: 0.001, step: 0.001 })}${field('Quantidade inicial na caixa', 'initial_stock', 'number', d?.initial_stock ?? 0, { min: 0, step: 0.001 })}${field('Avisar quando restarem', 'low_stock_threshold', 'number', d?.low_stock_threshold ?? 5, { min: 0, step: 0.001 })}${textareaField('Observações', 'notes', d?.notes || '')}</div><p class="form-help">A quantidade inicial é a primeira caixa. Use “Repor” para registrar novas compras.</p>${formActions()}</form>`
  if (type === 'schedule') {
    const meds = mine('medications').filter(x => x.active)
    if (!meds.length) { toast('Cadastre um medicamento antes de agendar.', true); return openForm('medication') }
    const times = d?.times?.length ? d.times : ['08:00']
    body = `<form data-form="schedule" data-id="${attr(id || '')}"><div class="form-grid">
      ${selectField('Medicamento', 'medication_id', meds.map(m => [m.id, m.name]), d?.medication_id || meds[0].id, true)}
      ${selectField('Frequência', 'pattern', [['daily', 'Todos os dias'], ['every_days', 'Dias intercalados'], ['interval_hours', 'Intervalo em horas'], ['once', 'Dose pontual']], d?.pattern || 'daily', true)}
      <div class="schedule-group" data-schedule-group="start">${field('Início do tratamento', 'start_date', 'date', d?.start_date || localDate())}</div>
      <div class="schedule-group" data-schedule-group="end">${field('Fim do tratamento', 'end_date', 'date', d?.end_date || '', { required: false })}</div>
      <div class="schedule-group full" data-schedule-group="times"><div class="field"><label>Horários das doses *</label><div class="time-list">${times.map(scheduleTimeRow).join('')}</div><button type="button" class="button small secondary add-time" data-action="add-time">+ Adicionar horário</button></div></div>
      <div class="schedule-group full" data-schedule-group="every_days">${field('Repetir a cada quantos dias?', 'every_days', 'number', d?.every_days || 2, { min: 2 })}<p class="form-help">2 = dia sim, dia não, a partir do início. 3 = a cada 3 dias.</p></div>
      <div class="schedule-group" data-schedule-group="interval_hours">${field('Intervalo em horas', 'interval_hours', 'number', d?.interval_hours || 8, { min: 1 })}</div>
      <div class="schedule-group full" data-schedule-group="first_at">${field('Data e hora da primeira dose', 'first_at', 'datetime-local', toLocalInput(d?.first_at) || `${localDate()}T08:00`)}</div>
    </div>${formActions()}</form>`
  }
  if (type === 'appointment') body = `<form data-form="appointment" data-id="${attr(id || '')}"><div class="form-grid">${field('Consulta', 'title', 'text', d?.title || '', { placeholder: 'Ex.: Consulta de rotina' })}${field('Data e hora', 'starts_at', 'datetime-local', toLocalInput(d?.starts_at) || `${localDate()}T09:00`)}${field('Especialidade', 'specialty', 'text', d?.specialty || '', { required: false })}${field('Local', 'location', 'text', d?.location || '', { required: false })}${textareaField('Observações', 'notes', d?.notes || '')}</div>${formActions()}</form>`
  if (type === 'stock') body = `<form data-form="stock" data-id="${attr(id || '')}"><p>Reposição de <strong>${esc(d?.name || '')}</strong>.</p><div class="form-grid">${field('Quantidade adicionada', 'quantity', 'number', '', { min: 0.001, step: 0.001 })}${field('Observação', 'note', 'text', '', { required: false, placeholder: 'Ex.: Caixa com 30' })}</div>${formActions('Adicionar ao estoque')}</form>`
  if (type === 'health') body = `<form data-form="health"><div class="form-grid">${selectField('Tipo de registro', 'kind', Object.entries(healthLabels), preset || 'symptom')}${field('Data e hora', 'occurred_at', 'datetime-local', DateTime.local().toFormat("yyyy-LL-dd'T'HH:mm"))}<div class="schedule-group" data-health-group="value">${field('Valor', 'value', 'number', '', { step: 0.01 })}</div><div class="schedule-group" data-health-group="secondary">${field('Valor secundário', 'value_secondary', 'number', '', { step: 0.01 })}</div>${textareaField('Observações', 'description')}</div>${formActions()}</form>`
  if (body) {
    const title = type === 'health' && preset === 'weight' ? 'Registrar peso' : type === 'health' && preset === 'pressure' ? 'Registrar pressão' : ({ patient: id ? 'Editar pessoa' : 'Nova pessoa', medication: id ? 'Editar medicamento' : 'Novo medicamento', schedule: id ? 'Editar agendamento' : 'Novo agendamento', appointment: id ? 'Editar consulta' : 'Nova consulta', stock: 'Repor estoque', health: 'Novo registro de saúde' })[type]
    modal(modalHeader(title) + body)
    if (type === 'schedule') syncScheduleFields(document.querySelector('form[data-form="schedule"]'))
    if (type === 'health') syncHealthFields(document.querySelector('form[data-form="health"]'))
  }
}

async function save(table, payload, id) {
  const query = id ? db.from(table).update(payload).eq('id', id) : db.from(table).insert(payload)
  const { data, error } = await query.select().single()
  if (error) throw error
  return data
}

async function handleForm(form) {
  const type = form.dataset.form
  const id = form.dataset.id || null
  const v = Object.fromEntries(new FormData(form))
  if (type === 'auth') {
    const email = v.email.trim()
    const password = v['auth-password']
    const mode = state.authMode
    if (mode === 'signup') validateNewPassword(password, v['auth-password-confirm'])
    const result = mode === 'login'
      ? await db.auth.signInWithPassword({ email, password })
      : await db.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })
    if (result.error) throw result.error
    if (mode === 'signup' && !result.data.session) {
      state.authMode = 'login'
      renderAuth()
      toast('Conta criada. Confira seu e-mail para confirmar o cadastro.')
    } else {
      state.user = result.data.user || result.data.session?.user
      if (!state.user) throw new Error('O cadastro não retornou uma conta válida. Tente novamente.')
      await loadData()
      toast(mode === 'login' ? 'Bem-vindo de volta!' : 'Conta criada!')
    }
    return
  }
  if (type === 'new-password') {
    validateNewPassword(v['new-password'], v.confirmation)
    const { error } = await db.auth.updateUser({ password: v['new-password'] })
    if (error) throw error
    closeModal()
    toast('Senha atualizada. Você já pode entrar.')
    return
  }
  if (!state.user) throw new Error('Entre na sua conta para salvar registros.')
  const owner_id = state.user.id
  const patient_id = state.selected
  if (type === 'patient') {
    await save('patients', { owner_id, name: v.name.trim(), relationship: v.relationship.trim(), birth_date: v.birth_date || null }, id)
  } else if (type === 'medication') {
    if (num(v.units_per_dose) <= 0) throw Error('Informe uma quantidade por dose maior que zero.')
    await save('medications', { owner_id, patient_id, name: v.name.trim(), form: v.form, dosage: v.dosage.trim(), units_per_dose: num(v.units_per_dose), initial_stock: num(v.initial_stock), low_stock_threshold: num(v.low_stock_threshold), notes: v.notes.trim() || null }, id)
  } else if (type === 'schedule') {
    const times = [...new Set(new FormData(form).getAll('times').map(x => String(x).trim()).filter(Boolean))]
    const isTimed = v.pattern === 'daily' || v.pattern === 'every_days'
    if (isTimed && (!times.length || times.some(x => !/^([01]\d|2[0-3]):[0-5]\d$/.test(x)))) throw Error('Informe horários válidos no formato HH:MM.')
    if (!isTimed && !v.first_at) throw Error('Informe a primeira dose.')
    if (v.pattern === 'every_days' && num(v.every_days) < 2) throw Error('O intervalo entre dias deve ser de pelo menos 2.')
    if (v.pattern === 'interval_hours' && num(v.interval_hours) < 1) throw Error('O intervalo entre doses deve ser de pelo menos 1 hora.')
    const firstAt = !isTimed ? new Date(v.first_at).toISOString() : null
    const startDate = !isTimed ? v.first_at.slice(0, 10) : v.start_date
    if (v.end_date && v.end_date < startDate) throw Error('O fim do tratamento não pode ser anterior ao início.')
    await save('schedules', { owner_id, patient_id, medication_id: v.medication_id, pattern: v.pattern, start_date: startDate, end_date: v.end_date || null, times: isTimed ? times : [], every_days: v.pattern === 'every_days' ? num(v.every_days) : null, interval_hours: v.pattern === 'interval_hours' ? num(v.interval_hours) : null, first_at: firstAt, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo', active: true }, id)
  } else if (type === 'appointment') {
    await save('appointments', { owner_id, patient_id, title: v.title.trim(), starts_at: new Date(v.starts_at).toISOString(), specialty: v.specialty.trim() || null, location: v.location.trim() || null, notes: v.notes.trim() || null }, id)
  } else if (type === 'stock') {
    if (num(v.quantity) <= 0) throw Error('Informe uma quantidade maior que zero.')
    await save('stock_entries', { owner_id, medication_id: id, quantity: num(v.quantity), note: v.note.trim() || null })
  } else if (type === 'health') {
    if (['weight', 'glucose', 'pressure'].includes(v.kind) && !(num(v.value) > 0)) throw Error('Informe o valor principal.')
    if (v.kind === 'pressure' && !(num(v.value_secondary) > 0)) throw Error('Informe a pressão diastólica.')
    if (v.kind === 'symptom' && !v.description.trim()) throw Error('Descreva o sintoma.')
    await save('health_entries', { owner_id, patient_id, kind: v.kind, occurred_at: new Date(v.occurred_at).toISOString(), description: v.description.trim() || null, value: v.value ? num(v.value) : null, value_secondary: v.value_secondary ? num(v.value_secondary) : null })
  }
  closeModal()
  await loadData()
  toast('Registro salvo com sucesso.')
}

function pdfLine(doc, text, y, options = {}) {
  const pageHeight = doc.internal.pageSize.getHeight()
  const lines = doc.splitTextToSize(String(text), 175)
  if (y + lines.length * 6 > pageHeight - 20) { doc.addPage(); y = 22 }
  doc.setFont('helvetica', options.bold ? 'bold' : 'normal')
  doc.setFontSize(options.size || 10)
  doc.setTextColor(options.color || '#273e54')
  doc.text(lines, 18, y)
  return y + lines.length * 6 + (options.space || 2)
}
async function makePdf() {
  const { jsPDF } = await import('jspdf')
  const p = selectedPatient()
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const now = DateTime.local()
  const start15 = now.minus({ days: 14 }).startOf('day').toMillis()
  const start7 = now.minus({ days: 6 }).toISODate()
  const entries = mine('health_entries').sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
  const recent = kind => entries.filter(x => x.kind === kind && new Date(x.occurred_at).getTime() >= start15)
  let y = 22
  doc.setFillColor('#19345f'); doc.rect(0, 0, 210, 15, 'F')
  y = pdfLine(doc, 'Toma Essa! | Resumo de acompanhamento', y, { bold: true, size: 17, color: '#19345f', space: 3 })
  y = pdfLine(doc, `Paciente: ${p.name}     Emitido em: ${now.toFormat('dd/LL/yyyy HH:mm')}`, y, { space: 5 })
  const section = (title, lines) => {
    y = pdfLine(doc, title, y + 3, { bold: true, size: 12, color: '#147cae' })
    for (const line of lines.length ? lines : ['Nenhum registro no período.']) y = pdfLine(doc, line, y)
  }
  section('Sintomas | últimos 15 dias', recent('symptom').map(x => `${fmtDateTime(x.occurred_at)} — ${x.description || 'Sem descrição'}`))
  section('Duas últimas pesagens', entries.filter(x => x.kind === 'weight').slice(0, 2).map(x => `${fmtDateTime(x.occurred_at)} — ${quantity(x.value)} kg`))
  section('Pressão arterial | últimos 15 dias', recent('pressure').map(x => `${fmtDateTime(x.occurred_at)} — ${quantity(x.value)}/${quantity(x.value_secondary)} mmHg`))
  section('Glicose | últimos 15 dias', recent('glucose').map(x => `${fmtDateTime(x.occurred_at)} — ${quantity(x.value)} mg/dL`))
  section('Menstruação | últimos 15 dias', recent('menstruation').map(x => `${fmtDateTime(x.occurred_at)} — ${x.description || 'Registro'}`))
  const meds = mine('medications').filter(x => x.active)
  section('Medicamentos em uso e última dose', meds.map(m => { const last = (state.data.dose_logs || []).filter(x => x.medication_id === m.id && x.status === 'taken').sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))[0]; return `${m.name} (${m.dosage}) — ${last ? fmtDateTime(last.recorded_at) : 'sem dose registrada'}` }))
  const week = enriched(start7, localDate())
  const days = []
  for (let d = DateTime.fromISO(start7); d <= now; d = d.plus({ days: 1 })) days.push(d.toISODate())
  section('Mapa das doses | últimos 7 dias', days.map(day => { const doses = week.filter(x => x.local_date === day && new Date(x.scheduled_at) <= new Date()); const taken = doses.filter(x => x.log?.status === 'taken').length; const skipped = doses.filter(x => x.log?.status === 'skipped').length; const missing = doses.length - taken - skipped; return `${fmtDate(day)} — ${taken} tomadas, ${skipped} puladas, ${missing} sem registro` }))
  doc.save(`toma-essa-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${localDate()}.pdf`)
}

document.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]')
  if (!button) return
  const { action, id, type, page, mode, status, schedule, at, table, kind } = button.dataset
  try {
    if (action === 'close-modal') closeModal()
    if (action === 'add-time') {
      const form = button.closest('form[data-form="schedule"]')
      const list = form.querySelector('.time-list')
      list.insertAdjacentHTML('beforeend', scheduleTimeRow())
      syncTimeRows(form)
      list.lastElementChild.querySelector('input').focus()
    }
    if (action === 'remove-time') {
      const form = button.closest('form[data-form="schedule"]')
      if (form.querySelectorAll('.time-row').length > 1) button.closest('.time-row').remove()
      syncTimeRows(form)
    }
    if (action === 'toggle-password') {
      const input = document.getElementById(button.dataset.target)
      if (input) {
        const visible = input.type === 'password'
        input.type = visible ? 'text' : 'password'
        button.setAttribute('aria-pressed', String(visible))
        button.setAttribute('aria-label', `${visible ? 'Ocultar' : 'Mostrar'} ${input.name === 'auth-password-confirm' || input.name === 'confirmation' ? 'confirmação da senha' : 'senha'}`)
        button.title = visible ? 'Ocultar senha' : 'Mostrar senha'
      }
    }
    if (action === 'auth-tab') { state.authMode = mode; renderAuth() }
    if (action === 'navigate') { state.page = page; render(); window.scrollTo(0, 0) }
    if (action === 'select-patient') { state.selected = id; localStorage.setItem(`toma-essa-patient-${state.user.id}`, id); state.page = 'inicio'; render() }
    if (action === 'open-form') openForm(type, id, kind)
    if (action === 'logout') { await db.auth.signOut(); state.user = null; state.data = {}; state.alertShown = false; renderAuth() }
    if (action === 'reset-password') {
      const email = document.querySelector('#auth-email')?.value.trim()
      if (!email) throw Error('Digite seu e-mail no campo acima para redefinir a senha.')
      const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })
      if (error) throw error
      toast('Se o e-mail estiver cadastrado, você receberá um link de redefinição.')
    }
    if (action === 'dose') {
      const s = state.data.schedules.find(x => x.id === schedule)
      if (!s) throw Error('Agendamento não encontrado.')
      const m = med(s.medication_id)
      const payload = { owner_id: state.user.id, patient_id: s.patient_id, medication_id: s.medication_id, schedule_id: schedule, scheduled_at: at, status, units_used: status === 'taken' ? num(m.units_per_dose) : 0, recorded_at: new Date().toISOString() }
      button.disabled = true
      const { error } = await db.from('dose_logs').upsert(payload, { onConflict: 'schedule_id,scheduled_at' })
      if (error) throw error
      await loadData()
      toast(status === 'taken' ? 'Dose registrada como tomada.' : 'Dose registrada como pulada.')
    }
    if (action === 'end-schedule') {
      if (!confirm('Encerrar este agendamento a partir de hoje?')) return
      const { error } = await db.from('schedules').update({ active: false, end_date: localDate() }).eq('id', id)
      if (error) throw error
      await loadData(); toast('Agendamento encerrado.')
    }
    if (action === 'delete') {
      if (!['appointments', 'health_entries'].includes(table)) return
      if (!confirm('Excluir este registro?')) return
      const { error } = await db.from(table).delete().eq('id', id)
      if (error) throw error
      await loadData(); toast('Registro excluído.')
    }
    if (action === 'pdf') await makePdf()
  } catch (error) { console.error(error); toast(error.message || 'Não foi possível concluir a ação.', true); button.disabled = false }
})

document.addEventListener('submit', async event => {
  const form = event.target.closest('form[data-form]')
  if (!form) return
  event.preventDefault()
  const submit = form.querySelector('button[type=submit]')
  submit.disabled = true
  try { await handleForm(form) } catch (error) { console.error(error); toast(error.message || 'Não foi possível salvar.', true); submit.disabled = false }
})
document.addEventListener('change', event => {
  if (event.target.name === 'pattern' && event.target.closest('form[data-form="schedule"]')) syncScheduleFields(event.target.form)
  if (event.target.name === 'kind' && event.target.closest('form[data-form="health"]')) syncHealthFields(event.target.form)
  if (event.target.id === 'patient-picker') {
    state.selected = event.target.value
    localStorage.setItem(`toma-essa-patient-${state.user.id}`, state.selected)
    render()
  }
})

async function init() {
  if (!db) return render()
  const { data, error } = await db.auth.getSession()
  if (error) toast(error.message, true)
  if (data.session?.user) { state.user = data.session.user; await loadData() } else renderAuth()
  db.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') { state.user = null; state.data = {}; renderAuth() }
    if (event === 'SIGNED_IN' && session?.user && session.user.id !== state.user?.id) {
      state.user = session.user
      setTimeout(() => loadData(), 0)
    }
    if (event === 'PASSWORD_RECOVERY') {
      setTimeout(() => modal(modalHeader('Crie uma nova senha') + `<form data-form="new-password"><div class="form-grid">${passwordField('Nova senha', 'new-password', 'new-password')}${passwordField('Confirme a nova senha', 'confirmation', 'new-password')}</div>${formActions('Atualizar senha')}</form>`), 0)
    }
  })
}
init()
