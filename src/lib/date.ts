export const DAY = 86_400_000

export const dayKey = (d: Date | number = new Date()) => {
  const x = new Date(d)
  const m = String(x.getMonth() + 1).padStart(2, '0')
  const day = String(x.getDate()).padStart(2, '0')
  return `${x.getFullYear()}-${m}-${day}`
}

export const startOfDay = (d: Date | number = new Date()) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

// weeks start on Monday
export const startOfWeek = (d: Date | number = new Date()) => {
  const x = startOfDay(d)
  const offset = (x.getDay() + 6) % 7
  x.setDate(x.getDate() - offset)
  return x
}

export const addDays = (d: Date | number, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export const fmtDate = (d: Date | number, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(undefined, opts).format(new Date(d))

export const relativeDay = (t: number) => {
  const diff = Math.round((startOfDay().getTime() - startOfDay(t).getTime()) / DAY)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff < 7) return `${diff} days ago`
  return fmtDate(t, { month: 'short', day: 'numeric' })
}

export const fmtDuration = (sec: number) => {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
  return `${m}:${String(r).padStart(2, '0')}`
}

export const fmtMinutes = (sec: number) => {
  const m = Math.round(sec / 60)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}

export const daysLabel = (days: number[]) => {
  if (!days.length) return 'Any day'
  if (days.length === 7) return 'Every day'
  const sorted = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
  if (sorted.length === 1) return WEEKDAYS_LONG[sorted[0]] + 's'
  return sorted.map((d) => WEEKDAYS_SHORT[d]).join(', ')
}
