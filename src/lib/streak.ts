import { addDays, dayKey } from './date'

// days in a row with any log. One missed day a week is covered by a freeze as long as the next day was logged
export const streakOf = (days: Set<string>) => {
  const has = (i: number) => days.has(dayKey(addDays(new Date(), -i)))
  let n = 0
  let frozen = 0
  let lastFreeze = -99
  for (let i = has(0) ? 0 : 1; i < 800; i++) {
    if (has(i)) {
      n++
      continue
    }
    // a single gap with logs on both sides, at most once per 7 days
    if (n > 0 && has(i + 1) && i - lastFreeze >= 7) {
      frozen++
      lastFreeze = i
      continue
    }
    break
  }
  return { n, frozen }
}
