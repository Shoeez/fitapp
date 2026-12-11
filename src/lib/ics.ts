import type { Reminders } from './push'

// reminders as repeating calendar events with an alert, iPhone and Apple Watch ring them with no server
const APP = 'https://shoeez.github.io/fitapp/'
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
// lines over 75 octets get folded
const fold = (line: string) => {
  const out: string[] = []
  let rest = line
  while (rest.length > 74) {
    out.push(rest.slice(0, 74))
    rest = ' ' + rest.slice(74)
  }
  out.push(rest)
  return out.join('\r\n')
}
const pad = (n: number) => String(n).padStart(2, '0')
const stamp = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`

interface Ev {
  id: string
  time: string
  title: string
  body: string
  path: string
  days?: number[]
}

export const reminderEvents = (rem: Reminders): Ev[] => {
  const ev: Ev[] = []
  if (rem.weigh) ev.push({ id: 'weigh', time: rem.weigh, title: 'Weigh in', body: 'Step on the scale before you eat and log it.', path: '#/' })
  if (rem.breakfast) ev.push({ id: 'breakfast', time: rem.breakfast, title: 'Log breakfast', body: 'Start with some protein.', path: '#/food' })
  if (rem.lunch) ev.push({ id: 'lunch', time: rem.lunch, title: 'Log lunch', body: 'Protein and veg keep the afternoon steady.', path: '#/food' })
  if (rem.snack) ev.push({ id: 'snack', time: rem.snack, title: 'Eat something', body: 'A protein snack now stops the evening binge.', path: '#/food' })
  if (rem.dinner) ev.push({ id: 'dinner', time: rem.dinner, title: 'Log dinner', body: 'Log it before you eat.', path: '#/food' })
  if (rem.workout?.days.length) ev.push({ id: 'workout', time: rem.workout.time, title: 'Workout', body: 'Your routine is ready to go.', path: '#/train', days: rem.workout.days })
  if (rem.water) {
    const [fh, fm] = rem.water.from.split(':').map(Number)
    const [th] = rem.water.to.split(':').map(Number)
    for (let h = fh; h <= th; h += rem.water.every) ev.push({ id: `water-${h}`, time: `${pad(h)}:${pad(fm)}`, title: 'Drink water', body: 'A glass now keeps you on pace.', path: '#/' })
  }
  return ev.sort((a, b) => a.time.localeCompare(b.time))
}

export const buildIcs = (rem: Reminders, start = new Date()) => {
  const day = `${start.getFullYear()}${pad(start.getMonth() + 1)}${pad(start.getDate())}`
  const now = stamp(new Date())
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FitApp//Reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:FitApp']
  for (const e of reminderEvents(rem)) {
    const [h, m] = e.time.split(':')
    // floating local time, so it follows the phone when you travel
    const t = `${day}T${h}${m}00`
    const endMin = Number(h) * 60 + Number(m) + 5
    const end = `${day}T${pad(Math.floor(endMin / 60) % 24)}${pad(endMin % 60)}00`
    lines.push(
      'BEGIN:VEVENT',
      `UID:fitapp-${e.id}@shoeez.github.io`,
      `DTSTAMP:${now}`,
      `DTSTART:${t}`,
      `DTEND:${endMin >= 1440 ? t : end}`,
      e.days ? `RRULE:FREQ=WEEKLY;BYDAY=${e.days.map((d) => BYDAY[d]).join(',')}` : 'RRULE:FREQ=DAILY',
      `SUMMARY:${esc(e.title)}`,
      `DESCRIPTION:${esc(e.body)}`,
      `URL:${APP}${e.path}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(e.title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

// Safari shows its own "Add All" sheet for a calendar file
export const openIcs = (rem: Reminders) => {
  const ics = buildIcs(rem)
  const url = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics)
  const a = document.createElement('a')
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

// fallback, save it to Files and tap it there
export const shareIcs = async (rem: Reminders) => {
  const file = new File([buildIcs(rem)], 'FitApp reminders.ics', { type: 'text/calendar' })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: 'FitApp reminders' })
    return
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
