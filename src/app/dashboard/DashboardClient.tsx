// src/app/dashboard/DashboardClient.tsx 

'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import type { Shift, Profile } from '@/types'
import { SHIFT_LABELS, SHIFT_TIMES } from '@/types'
import { logout } from '@/app/auth/actions'
import { getLogsForMonth } from './actions'
import Image from "next/image"
import libro from "@/IMG/librob.png"
import { BookOpen, Bubbles, CalendarDays, Droplets, Fish, FlaskConical, LayoutGrid, LogOut as Salir, Sprout, Warehouse, Waves } from 'lucide-react'
import Muestreo from '@/components/Muestreo'
import ContentSkeleton from '@/components/ui/ContentSkeleton'


const MONTHS = [
  'Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre',
]
const MONTHS_SHORT = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC']
const WEEK_DAYS    = ['L','M','X','J','V','S','D']

const CALENDAR_SHIFTS = ['noche', 'dia', 'tarde'] as const
const SHIFT_COLORS: Record<Shift, string> = {
  noche: '#035397',
  dia: '#FCD900',
  tarde: '#E8630A',
}
const SEEDING_COLOR = '#F58220'
const SAMPLING_COLOR = '#06D6A0'

const MODULE_ORDER = ['hat', 'ff', 'fry1', 'fry2', 'terraza', 'ongrowing', 'bodega']
const MODULE_SYMBOLS: Record<string, typeof Fish> = {
  hat: Droplets,
  ff: Waves,
  fry1: Fish,
  fry2: Fish,
  terraza: Sprout,
  ongrowing: Waves,
  bodega: Warehouse,
}

interface DbModule { id: string; name: string; slug: string }
interface Props     { profile: Profile; dbModules: DbModule[] }

export default function DashboardClient({ profile, dbModules }: Props) {
  const router       = useRouter()
  const searchParams = useSearchParams()
  const today        = new Date()

  /* ── Restore state from URL params (back navigation from bitácora) ── */
  const backDate   = searchParams.get('date')
  const backModule = searchParams.get('module')

  const moduleFromUrl = backModule
    ? dbModules.find(m => m.slug === backModule) ?? null
    : null

  const initialDay = backDate ? parseInt(backDate.split('-')[2], 10) : today.getDate()
  const initialYear  = backDate ? parseInt(backDate.split('-')[0], 10) : today.getFullYear()
  const initialMonth = backDate ? parseInt(backDate.split('-')[1], 10) - 1 : today.getMonth()

  // Show picker unless we came back from a bitácora (URL has module param)
  const [showPicker,     setShowPicker]     = useState<boolean>(!moduleFromUrl)
  const [selectedModule, setSelectedModule] = useState<DbModule>(
    moduleFromUrl ?? dbModules[0] ?? { id:'', name:'', slug:'' }
  )
  const [year,           setYear]           = useState(initialYear)
  const [month,          setMonth]          = useState(initialMonth)
  const [selectedDay,    setSelectedDay]    = useState<number | null>(initialDay)
  const [logsMap,     setLogsMap]     = useState<Record<string, Record<Shift, boolean>>>({})
  const [siembrasMap, setSiembrasMap] = useState<Record<string, boolean>>({})
  const [muestreosMap, setMuestreosMap] = useState<Record<string, boolean>>({})
  const [nocheDietaMap, setNocheDietaMap] = useState<Record<string, boolean>>({})
  const [loadedMonth, setLoadedMonth] = useState<string | null>(null)
  const [calendarError, setCalendarError] = useState<string | null>(null)
  const [calendarAttempt, setCalendarAttempt] = useState(0)
  const monthKey = `${selectedModule.slug}:${year}:${month}:${calendarAttempt}`
  const loadingLogs = loadedMonth !== monthKey && calendarError !== monthKey
  const [clock,          setClock]          = useState('')
  const [drawerOpen,     setDrawerOpen]     = useState(false)

  const [showMuestreo, setShowMuestreo] = useState(false)


  /* ── Pick module from selection screen ── */
  function pickModule(mod: DbModule) {
    if (mod.slug === 'bodega') {
      router.push('/bodega')
      return
    }
    setSelectedModule(mod)
    pickToday()
    setShowPicker(false)
  }

  /* ── Clock ─── */
  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString('es-CL', { hour:'2-digit', minute:'2-digit' }))
    tick()
    const id = setInterval(tick, 30_000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (showPicker || !selectedModule.slug) return
    let current = true
    getLogsForMonth(selectedModule.slug, year, month + 1)
      .then(({ logs, muestreos, nocheDieta, siembras }) => {
        if (!current) return
        setLogsMap(logs)
        setMuestreosMap(muestreos)
        setSiembrasMap(siembras)
        setNocheDietaMap(nocheDieta)
        setLoadedMonth(monthKey)
        setCalendarError(null)
      })
      .catch(() => {
        if (current) setCalendarError(monthKey)
      })
    return () => { current = false }
  }, [selectedModule.slug, year, month, showPicker, monthKey])

  /* ── Calendar helpers ─── */
  const daysInMonth    = new Date(year, month + 1, 0).getDate()
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7
  const todayStr       = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`

  function dateStr(day: number) {
    return `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`
  }

  function openLog(shift: Shift, mode: 'view' | 'create') {
    const ds = dateStr(selectedDay!)
    router.push(`/bitacora?module=${selectedModule.slug}&date=${ds}&shift=${shift}&mode=${mode}`)
  }

  function selectModule(mod: DbModule) {
    if (mod.slug === 'bodega') {
      router.push('/bodega')
      setDrawerOpen(false)
      return
    }
    setSelectedModule(mod)
    pickToday()
    setDrawerOpen(false)
  }

  function prevMonth() {
    if (month === 0) { setYear(y => y - 1); setMonth(11) }
    else             { setMonth(m => m - 1) }
    setSelectedDay(null)
  }
  function nextMonth() {
    if (month === 11) { setYear(y => y + 1); setMonth(0) }
    else              { setMonth(m => m + 1) }
    setSelectedDay(null)
  }

  const initials = profile.full_name.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase()

  function pickToday() {
    setYear(today.getFullYear())
    setMonth(today.getMonth())
    setSelectedDay(today.getDate())
  }

  function openSampling() {
    if (selectedDay === null) pickToday()
    setShowMuestreo(true)
  }

  /* ══════════════════════════════════════════════════════════
     MODULE PICKER SCREEN
  ══════════════════════════════════════════════════════════ */
  if (showPicker) {
    const sortedModules = [...dbModules].sort((a, b) => {
      const ai = MODULE_ORDER.indexOf(a.slug)
      const bi = MODULE_ORDER.indexOf(b.slug)
      if (ai === -1 && bi === -1) return 0
      if (ai === -1) return 1
      if (bi === -1) return -1
      return ai - bi
    })

    return (
      <main className="aq-module-picker">
        <header className="aq-module-header">
          <div className="aq-module-brand">
            <span className="aq-module-brand-icon">
              <Image src={libro} alt="" width={26} height={26} className="h-auto w-6 object-contain" />
            </span>
            <span>Aquaria</span>
          </div>
          <form action={logout}>
            <button type="submit" className="aq-control aq-picker-logout">
              <Salir size={16} aria-hidden /> Cerrar sesión
            </button>
          </form>
        </header>

        <section className="aq-module-content" aria-labelledby="aq-module-title">
          <div className="aq-module-intro">
            <p>Bienvenido, {profile.full_name.trim().split(/\s+/)[0]}</p>
            <h1 id="aq-module-title">Selecciona un módulo</h1>
          </div>
          {sortedModules.length > 0 ? (
            <ul className="aq-module-grid">
              {sortedModules.map(mod => {
                const Symbol = MODULE_SYMBOLS[mod.slug] ?? LayoutGrid
                return (
                  <li key={mod.id}>
                    <button type="button" className="aq-module-choice" data-module={mod.slug} onClick={() => pickModule(mod)}>
                      <span className="aq-module-emblem">
                        <Symbol size={36} strokeWidth={1.65} aria-hidden />
                      </span>
                      <span className="aq-module-name">{mod.name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="aq-module-empty">No hay módulos disponibles.</p>
          )}
        </section>
      </main>
    )
  }

  if (showMuestreo && selectedDay !== null) {
    return (
      <div className="fixed inset-0 z-50 bg-aq-canvas flex flex-col">
        <Muestreo
          moduleName={selectedModule.name}
          moduleSlug={selectedModule.slug}
          date={dateStr(selectedDay)}
          userName={profile.full_name}
          onClose={() => {
            setShowMuestreo(false)
            setCalendarAttempt(value => value + 1)
          }}
        />
      </div>
    )
  }

  /* ── Render normal dashboard ─── */
  return (
    <div className="min-h-dvh bg-aq-canvas flex flex-col select-none">

      {/* ══ TOPBAR ══ */}
      <header className="aq-dashboard-header topbar-blur border-b border-aq-line px-4 h-14 flex items-center justify-between sticky top-0 z-30 pt-safe">
        <button onClick={() => setDrawerOpen(true)}
          className="flex items-center gap-2.5 active:opacity-60 transition-opacity">
          <div className="w-8 h-8 bg-aq-action rounded-[10px] flex items-center justify-center shadow-sm">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="white">
              <path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z"/>
            </svg>
          </div>
          <div className="text-left leading-tight">
            <div className="text-[14px] font-semibold text-aq-ink">{selectedModule.name}</div>
          </div>
        </button>

        {/* Centro: fecha + hora */}
        <div className="aq-dashboard-clock absolute left-1/2 -translate-x-1/2 flex flex-col items-center leading-tight">
          <span className="text-[13px] font-semibold text-aq-ink tabular-nums">
            {new Date().toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short' })}
          </span>
          <span className="text-[11px] text-aq-muted tabular-nums font-mono">{clock}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-aq-blue-soft flex items-center justify-center text-aq-blue text-[12px] font-bold">
            {initials}
          </div>
          <form action={logout}>
            <button type="submit" className="text-[13px] text-aq-muted font-medium px-1 py-1 active:text-aq-ink transition-colors">
                <Salir size={16} color='red' />
            </button>
          </form>
        </div>
      </header>

      <nav className="aq-primary aq-dash-nav" aria-label="Navegación principal">
        <button type="button" aria-pressed={selectedDay === null} onClick={() => setSelectedDay(null)} data-destination="calendar"><span className="aq-dash-nav-icon"><CalendarDays size={19} aria-hidden /></span><span>Calendario</span></button>
        <button type="button" aria-pressed={selectedDay !== null} onClick={() => { if (selectedDay === null) pickToday() }} data-destination="logs"><span className="aq-dash-nav-icon"><BookOpen size={19} aria-hidden /></span><span>Bitácora</span></button>
        <button type="button" onClick={openSampling} data-destination="sample"><span className="aq-dash-nav-icon"><FlaskConical size={19} aria-hidden /></span><span>Muestreo</span></button>
        <button type="button" onClick={() => router.push('/bodega')} data-destination="stock"><span className="aq-dash-nav-icon"><Warehouse size={19} aria-hidden /></span><span>Bodega</span></button>
        {selectedModule.slug === 'hat' && (
          <a href="/hatchery/recepcion" className="aq-egg-entry">
            <Bubbles size={21} aria-hidden /> Recepción de ovas
          </a>
        )}
      </nav>

      {/* ══ SIDEBAR DRAWER ══ */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/30 " onClick={() => setDrawerOpen(false)} />
          <div className="animate-drawer-in relative bg-aq-surface w-72 h-full flex flex-col shadow-2xl pt-safe">
            <div className="px-5 pt-5 pb-4 border-b border-aq-line">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 shrink-0 rounded-2xl bg-black/90 flex items-center justify-center">
                  <Image src={libro} alt="" width={24} height={24} className="h-auto w-6 object-contain" />
                </div>
                <div>
                  <div className="text-[16px] font-bold text-aq-ink">Aquaria</div>
                  <div className="text-[12px] text-aq-muted truncate max-w-[140px]">{profile.full_name}</div>
                </div>
              </div>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3">
              <p className="text-[10px] font-bold text-aq-muted uppercase tracking-[0.12em] px-2 mb-2">Módulos</p>
              {dbModules.map(mod => {
                const active = selectedModule.id === mod.id && mod.slug !== 'bodega'
                return (
                  <button key={mod.id} onClick={() => selectModule(mod)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl mb-0.5 transition-all active:scale-[0.98]
                      ${active ? 'bg-aq-blue-soft' : 'active:bg-aq-raised'}`}>
                    <span className={`w-8 h-8 rounded-[10px] flex items-center justify-center text-[10px] font-bold tracking-wide flex-shrink-0
                      ${active ? 'bg-aq-action text-white shadow-sm' : 'bg-aq-raised text-aq-secondary'}`}>
                      {mod.slug.slice(0,3).toUpperCase()}
                    </span>
                    <span className={`text-[15px] font-medium ${active ? 'text-aq-blue font-semibold' : 'text-aq-ink'}`}>
                      {mod.name}
                    </span>
                    {active && (
                      <span className="ml-auto w-5 h-5 rounded-full bg-aq-blue-soft flex items-center justify-center">
                        <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                          <polyline points="2,6 5,9 10,3" stroke="#3b82f6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </span>
                    )}
                  </button>
                )
              })}
            </nav>
            <div className="px-4 py-4 border-t border-aq-line pb-safe">
              {/* Back to picker */}
              <button
                onClick={() => { setDrawerOpen(false); setShowPicker(true); setSelectedDay(null) }}
                className="w-full py-2.5 mb-2 rounded-2xl bg-aq-blue-soft text-aq-blue text-[13px] font-semibold active:bg-aq-blue-soft transition-colors">
                Cambiar módulo
              </button>
              <form action={logout}>
                <button type="submit" className="w-full py-3 rounded-2xl bg-aq-raised text-aq-secondary text-[14px] font-semibold active:bg-aq-line transition-colors">
                  Cerrar sesión
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ══ MAIN CONTENT ══ */}
      <main className="aq-wide aq-dashboard">

          <div className="aq-calendar animate-fade-in space-y-3" data-has-day={selectedDay !== null}>
            <div className="bg-aq-surface rounded-3xl card-shadow overflow-hidden">
              <div className="px-5 pt-4 pb-3 flex items-center justify-between">
                <div>
                  <div className="text-[22px] font-bold text-aq-ink leading-tight">{MONTHS[month]}</div>
                  <div className="text-[14px] text-aq-muted font-medium">{year}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={prevMonth} aria-label="Mes anterior"
                    className="w-9 h-9 rounded-full bg-aq-raised flex items-center justify-center active:bg-aq-line transition-colors">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
                  </button>
                  <button type="button" onClick={nextMonth} aria-label="Mes siguiente"
                    className="w-9 h-9 rounded-full bg-aq-raised flex items-center justify-center active:bg-aq-line transition-colors">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg>
                  </button>
                </div>
              </div>

              <select className="aq-month-select" aria-label="Mes" value={month}
                onChange={event => { setMonth(Number(event.target.value)); setSelectedDay(null) }}>
                {MONTHS.map((label, index) => <option key={label} value={index}>{label}</option>)}
              </select>
              <div className="aq-month-rail" aria-label="Meses">
                {MONTHS_SHORT.map((label, index) => (
                  <button key={label} type="button" aria-pressed={month === index} aria-label={MONTHS[index]}
                    onClick={() => { setMonth(index); setSelectedDay(null) }}>
                    {label}
                  </button>
                ))}
              </div>

              <div className="aq-weekdays" aria-hidden>
                {WEEK_DAYS.map((day, index) => <span key={index}>{day}</span>)}
              </div>

              <div className="aq-calendar-grid" aria-busy={loadingLogs}>
                {Array.from({ length: firstDayOffset }, (_, index) => <span key={`gap-${index}`} aria-hidden />)}
                {Array.from({ length: daysInMonth }, (_, index) => {
                  const day = index + 1
                  if (loadingLogs) return <span key={day} className="aq-calendar-skeleton aq-skeleton" aria-hidden />
                  const date = dateStr(day)
                  const shifts: Partial<Record<Shift, boolean>> = calendarError === monthKey ? {} : logsMap[date] ?? {}
                  const seeded = selectedModule.slug === 'hat' && calendarError !== monthKey && Boolean(siembrasMap[date])
                  const sampled = calendarError !== monthKey && Boolean(muestreosMap[date])
                  const recorded = CALENDAR_SHIFTS.filter(shift => shifts[shift])
                  const label = [
                    `${day} de ${MONTHS[month]} de ${year}`,
                    ...recorded.map(shift => `Turno ${SHIFT_LABELS[shift]} registrado`),
                    ...(seeded ? ['Siembra de ovas registrada'] : []),
                    ...(sampled ? ['Muestreo registrado'] : []),
                  ].join(', ')

                  return (
                    <button key={day} type="button" className="aq-date-pill" aria-pressed={selectedDay === day}
                      aria-current={date === todayStr ? 'date' : undefined} aria-label={label}
                      onClick={() => setSelectedDay(day)}>
                      <span>{day}</span>
                      {(recorded.length > 0 || sampled || seeded) && (
                        <svg className="aq-date-rings" viewBox="0 0 48 48" aria-hidden>
                          {CALENDAR_SHIFTS.map((shift, segment) => shifts[shift] && (
                            <circle key={shift} cx="24" cy="24" r="22"
                              pathLength="300" fill="none" stroke={SHIFT_COLORS[shift]} strokeWidth="2.5"
                              strokeDasharray="96 204" strokeDashoffset={-segment * 100} vectorEffect="non-scaling-stroke" />
                          ))}
                          {seeded && <circle cx="24" cy="24" r={sampled ? 14 : 17}
                            fill="none" stroke={SEEDING_COLOR} strokeWidth="2" vectorEffect="non-scaling-stroke" />}
                          {sampled && <circle cx="24" cy="24" r="17"
                            fill="none" stroke={SAMPLING_COLOR} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />}
                        </svg>
                      )}
                    </button>
                  )
                })}
              </div>
              {loadingLogs && <span className="sr-only" role="status">Cargando calendario…</span>}
              {calendarError === monthKey && (
                <div className="aq-calendar-error" role="alert">
                  <span>No se pudieron cargar los registros del mes.</span>
                  <button type="button" className="aq-control" onClick={() => setCalendarAttempt(value => value + 1)}>Reintentar</button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between bg-aq-surface rounded-2xl card-shadow px-5 py-3">
              <span className="text-[13px] font-semibold text-aq-secondary">Año</span>
              <div className="flex items-center gap-3">
                <button type="button" aria-label="Año anterior" onClick={() => { setYear(y => Math.max(2020, y - 1)); setSelectedDay(null) }}
                  className="w-8 h-8 rounded-full bg-aq-raised flex items-center justify-center active:bg-aq-line transition-colors">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <span className="text-[17px] font-bold text-aq-ink tabular-nums min-w-[4ch] whitespace-nowrap text-center">{year}</span>
                <button type="button" aria-label="Año siguiente" onClick={() => { setYear(y => Math.min(today.getFullYear() + 1, y + 1)); setSelectedDay(null) }}
                  className="w-8 h-8 rounded-full bg-aq-raised flex items-center justify-center active:bg-aq-line transition-colors">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              </div>
            </div>

            <div className="aq-calendar-legend" aria-label="Indicadores del calendario">
              {CALENDAR_SHIFTS.map(shift => (
                <span key={shift}><i style={{ backgroundColor: SHIFT_COLORS[shift] }} aria-hidden />{SHIFT_LABELS[shift]}</span>
              ))}
              <span><i style={{ borderColor: SAMPLING_COLOR }} aria-hidden />Muestreo</span>
              {selectedModule.slug === 'hat' && <span><i style={{ borderColor: SEEDING_COLOR }} aria-hidden />Siembra de ovas</span>}
            </div>
          </div>

        {selectedDay !== null ? (
          <section className="aq-day animate-fade-in space-y-3" key={dateStr(selectedDay)}>
            <div className="flex items-center gap-2.5">
              <button onClick={() => setSelectedDay(null)}
                className="flex items-center gap-1 text-aq-blue text-[15px] font-medium active:opacity-60 transition-opacity">
                <svg width="8" height="13" viewBox="0 0 8 13" fill="none">
                  <path d="M7 1L1 6.5L7 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {MONTHS_SHORT[month]}
              </button>
              <span className="text-aq-muted">|</span>
              <h2 className="text-[17px] font-bold text-aq-ink">
                {dateStr(selectedDay) === todayStr && 'Hoy · '}{selectedDay} de {MONTHS[month]} <span className="text-aq-muted font-medium">{year}</span>
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[12px] font-semibold bg-aq-blue-soft text-aq-blue px-3 py-1.5 rounded-full">
                {selectedModule.name}
              </span>
              <button type="button" className="aq-control ml-auto"
                onClick={() => router.push(`/historial?module=${selectedModule.slug}`)}>
                Historial
              </button>
            </div>

            {loadingLogs ? <ContentSkeleton label="Cargando turnos…" cards={3} /> : calendarError === monthKey ? (
              <div className="aq-panel aq-calendar-error" role="alert">
                <span>No se pudieron cargar los turnos.</span>
                <button type="button" className="aq-control" onClick={() => setCalendarAttempt(value => value + 1)}>Reintentar</button>
              </div>
            ) : CALENDAR_SHIFTS.map(shift => {
              const ds     = dateStr(selectedDay)
              const exists = logsMap[ds]?.[shift] ?? false

              return (
                <div key={shift}
                  className="aq-shift-card animate-fade-in bg-aq-surface rounded-2xl card-shadow overflow-hidden">
                  <div className="aq-shift-header px-4 py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="aq-shift-mark" style={{ backgroundColor: SHIFT_COLORS[shift] }} aria-hidden />
                      <span className="text-[13px] font-bold text-aq-ink">Turno {SHIFT_LABELS[shift]}</span>
                    </div>
                    <span className="text-[11px] text-aq-muted font-medium tabular-nums">{SHIFT_TIMES[shift]}</span>
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    {exists ? (
                      <>
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-aq-green-soft flex items-center justify-center flex-shrink-0">
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                              <polyline points="3,8 6,11 13,4" stroke="#16a34a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
                            </svg>
                          </div>
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-aq-ink">Registrada</div>
                            <div className="text-[12px] text-aq-muted truncate">{shift === 'noche' && nocheDietaMap[ds] ? 'Plan de alimentación registrado' : 'Toca el ojo para ver el detalle'}</div>
                          </div>
                        </div>
                        <button onClick={() => openLog(shift, 'view')}
                          className="w-10 h-10 rounded-full bg-aq-raised flex items-center justify-center flex-shrink-0 active:bg-aq-line transition-colors">
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="2" strokeLinecap="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                            <circle cx="12" cy="12" r="3"/>
                          </svg>
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 bg-aq-raised text-aq-blue">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round">
                              <line x1="12" y1="5" x2="12" y2="19"/>
                              <line x1="5"  y1="12" x2="19" y2="12"/>
                            </svg>
                          </div>
                          <div>
                            <div className="text-[14px] font-medium text-aq-secondary">Sin registro</div>
                            <div className="text-[12px] text-aq-muted">Toca + para agregar</div>
                          </div>
                        </div>
                        <button onClick={() => openLog(shift, 'create')}
                          className="w-10 h-10 rounded-full bg-aq-action flex items-center justify-center flex-shrink-0 shadow-md active:scale-90 transition-transform">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round">
                            <line x1="12" y1="5" x2="12" y2="19"/>
                            <line x1="5"  y1="12" x2="19" y2="12"/>
                          </svg>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
            {!loadingLogs && calendarError !== monthKey && (
              <div className="aq-panel flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-aq-ink">Muestreo</h3>
                  <p className="text-sm text-aq-secondary">
                    {muestreosMap[dateStr(selectedDay)] ? 'Registrado' : 'Sin registro'}
                  </p>
                </div>
                <button type="button" className="aq-control" onClick={openSampling}>
                  {muestreosMap[dateStr(selectedDay)] ? 'Abrir muestreo' : 'Ir a muestreo'}
                </button>
              </div>
            )}
          </section>
        ) : (
          <section className="aq-day-empty aq-panel">
            <h2>Bitácoras del día</h2>
            <p>Selecciona una fecha para ver sus turnos.</p>
            <button className="aq-control" type="button" onClick={pickToday}>Ver hoy</button>
          </section>
        )}
      </main>
    </div>
  )
}
