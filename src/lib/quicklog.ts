import { FOODS, type Food } from '../data/foods'
import type { MealType } from '../db/types'

export interface Parsed {
  text: string
  food?: Food
  servings: number
  note?: string
  // no amount was given, so ask how many, per is servings for one
  guessed?: boolean
  per?: number
  picked?: number
  // a follow up question from the AI and which answer was picked
  ask?: { q: string; options: { label: string; kcal: number; protein: number }[] }
  chose?: string
}

export interface QuickLog {
  items: Parsed[]
  waterMl: number
  meal: MealType | null
}

const WORD_NUM: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  half: 0.5, couple: 2, few: 3, some: 1, dozen: 12,
}

// everyday words people use, pointed at the closest food we know
const ALIASES: Record<string, string> = {
  egg: 'Egg, large', eggs: 'Egg, large', toast: 'White bread', bread: 'White bread', rice: 'White rice, cooked',
  chicken: 'Chicken breast, grilled', coffee: 'Coffee, black', tea: 'Chai tea with milk and sugar', chai: 'Chai tea with milk and sugar',
  coke: 'Soda', pepsi: 'Soda', sprite: 'Soda', 'diet coke': 'Diet soda', 'coke zero': 'Diet soda', oats: 'Oatmeal, cooked with water',
  oatmeal: 'Oatmeal, cooked with water', fries: 'French fries', nuggets: 'Chicken nuggets', burger: 'Cheeseburger', pizza: 'Pizza, cheese',
  roti: 'Roti / chapati', chapati: 'Roti / chapati', yogurt: 'Greek yogurt, nonfat plain', yoghurt: 'Greek yogurt, nonfat plain',
  shake: 'Protein shake, whey', 'protein shake': 'Protein shake, whey', whey: 'Protein shake, whey', pb: 'Peanut butter',
  steak: 'Steak, sirloin', salmon: 'Salmon, baked', tuna: 'Tuna, canned in water', shrimp: 'Shrimp, cooked', salad: 'Salad greens with veg',
  pasta: 'Pasta, cooked', spaghetti: 'Spaghetti with meat sauce', potato: 'Potato, baked', cheese: 'Cheddar cheese', milk: 'Milk, 2%',
  juice: 'Orange juice', oj: 'Orange juice', chips: 'Potato chips', chocolate: 'Chocolate bar', donut: 'Donut, glazed', doughnut: 'Donut, glazed',
  wings: 'Chicken wings', taco: 'Tacos, beef', tacos: 'Tacos, beef', burrito: 'Burrito, beef and bean', sub: 'Sub sandwich, 6 inch',
  sandwich: 'Turkey sandwich', wrap: 'Chicken wrap', biryani: 'Chicken biryani', curry: 'Chicken curry', daal: 'Daal (lentil curry)', dal: 'Daal (lentil curry)',
  cereal: 'Cereal, with milk', pancake: 'Pancakes', pancakes: 'Pancakes', nuts: 'Mixed nuts', almonds: 'Almonds', beer: 'Beer', 'energy drink': 'Energy drink',
  'red bull': 'Energy drink', monster: 'Energy drink', gatorade: 'Sports drink', smoothie: 'Smoothie, fruit', 'ice cream': 'Ice cream', cookie: 'Cookie', cookies: 'Cookie',
  bagel: 'Bagel, plain', muffin: 'Muffin, blueberry', avocado: 'Avocado', hummus: 'Hummus', lassi: 'Mango lassi', ramen: 'Ramen, instant', sushi: 'Sushi roll',
  shawarma: 'Shawarma, chicken', 'hot dog': 'Hot dog', 'mac and cheese': 'Mac and cheese', 'fried rice': 'Fried rice', 'iced coffee': 'Iced coffee, sweetened',
}

const UNITS: Record<string, { kind: 'g' | 'oz' | 'cup' | 'count' | 'tbsp' | 'tsp' | 'ml'; mult: number }> = {
  g: { kind: 'g', mult: 1 }, gram: { kind: 'g', mult: 1 }, grams: { kind: 'g', mult: 1 }, kg: { kind: 'g', mult: 1000 },
  oz: { kind: 'oz', mult: 1 }, ounce: { kind: 'oz', mult: 1 }, ounces: { kind: 'oz', mult: 1 }, lb: { kind: 'oz', mult: 16 },
  cup: { kind: 'cup', mult: 1 }, cups: { kind: 'cup', mult: 1 }, bowl: { kind: 'cup', mult: 1.5 }, bowls: { kind: 'cup', mult: 1.5 },
  tbsp: { kind: 'tbsp', mult: 1 }, tablespoon: { kind: 'tbsp', mult: 1 }, tablespoons: { kind: 'tbsp', mult: 1 }, tsp: { kind: 'tsp', mult: 1 },
  teaspoon: { kind: 'tsp', mult: 1 }, teaspoons: { kind: 'tsp', mult: 1 }, ml: { kind: 'ml', mult: 1 },
  slice: { kind: 'count', mult: 1 }, slices: { kind: 'count', mult: 1 }, piece: { kind: 'count', mult: 1 }, pieces: { kind: 'count', mult: 1 },
  scoop: { kind: 'count', mult: 1 }, scoops: { kind: 'count', mult: 1 }, plate: { kind: 'count', mult: 1 }, plates: { kind: 'count', mult: 1 },
  can: { kind: 'count', mult: 1 }, cans: { kind: 'count', mult: 1 }, glass: { kind: 'cup', mult: 1 }, glasses: { kind: 'cup', mult: 1 },
  serving: { kind: 'count', mult: 1 }, servings: { kind: 'count', mult: 1 }, handful: { kind: 'oz', mult: 1 }, handfuls: { kind: 'oz', mult: 1 },
}

const SIZE: Record<string, number> = { small: 0.7, little: 0.7, medium: 1, regular: 1, large: 1.35, big: 1.35, huge: 1.7, double: 2 }
const STOP = new Set(['i', 'had', 'have', 'ate', 'eaten', 'eat', 'drank', 'drink', 'of', 'the', 'my', 'for', 'some', 'just', 'also', 'like', 'about', 'around', 'with', 'cup', 'today', 'this', 'morning', 'breakfast', 'lunch', 'dinner', 'snack', 'at', 'was', 'and'])

const stem = (w: string) => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '')
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9%./\s]/g, ' ').split(/\s+/).filter(Boolean)

const INDEX = FOODS.map((f) => ({ f, toks: new Set(words(f.name).map(stem)) }))

const findFood = (q: string): Food | undefined => {
  const lower = q.toLowerCase().trim()
  // longest alias phrase wins, so "iced coffee" beats "coffee"
  const alias = Object.keys(ALIASES)
    .filter((a) => new RegExp(`\\b${a}\\b`).test(lower))
    .sort((a, b) => b.length - a.length)[0]
  const toks = words(lower).filter((w) => !STOP.has(w) && !(w in SIZE) && !(w in UNITS) && !(w in WORD_NUM) && !/^\d/.test(w)).map(stem)
  let best: { f: Food; score: number } | undefined
  for (const { f, toks: ft } of INDEX) {
    let score = 0
    for (const t of toks) if (ft.has(t)) score += 2
    if (!score) continue
    score -= ft.size * 0.15
    if (!best || score > best.score) best = { f, score }
  }
  const aliased = alias ? FOODS.find((f) => f.name === ALIASES[alias]) : undefined
  // an exact multi word match beats a one word alias
  if (best && aliased && best.score >= 3.5) return best.f
  return aliased ?? (best && best.score >= 1.5 ? best.f : undefined)
}

const parseQty = (seg: string) => {
  const w = words(seg)
  let qty: number | null = null
  let unit: (typeof UNITS)[string] | null = null
  let size = 1
  for (let i = 0; i < w.length; i++) {
    const t = w[i]
    const m = t.match(/^(\d+(?:\.\d+)?)(?:\/(\d+))?([a-z]+)?$/)
    if (m && qty === null) {
      qty = m[2] ? Number(m[1]) / Number(m[2]) : Number(m[1])
      if (m[3] && UNITS[m[3]]) unit = UNITS[m[3]]
      continue
    }
    if (qty === null && t in WORD_NUM) qty = WORD_NUM[t]
    else if (!unit && t in UNITS) unit = UNITS[t]
    if (t in SIZE) size = SIZE[t]
  }
  return { qty: qty ?? 1, unit, size, guessed: qty === null && !unit }
}

// turns the reference serving into a number and unit, like "4 oz (113 g)"
const servingOf = (f: Food) => {
  const s = f.serving.toLowerCase()
  const grams = s.match(/(\d+(?:\.\d+)?)\s*g\b/)
  const oz = s.match(/(\d+(?:\.\d+)?)\s*oz/)
  const lead = s.match(/^(\d+)(?:\/(\d+))?\s*([a-z]+)?/)
  const leadN = lead ? (lead[2] ? Number(lead[1]) / Number(lead[2]) : Number(lead[1])) : 1
  // "16 oz" or "170 g cup" is one serving, "2 eggs" is two of something
  const measured = !!lead?.[3] && ['oz', 'g', 'cup', 'cups', 'tbsp', 'tsp'].includes(lead[3])
  return {
    grams: grams ? Number(grams[1]) : oz ? Number(oz[1]) * 28.35 : null,
    cups: /cup/.test(s) && !grams ? leadN : null,
    tbsp: /tbsp/.test(s) ? leadN : null,
    count: measured ? 1 : leadN,
  }
}

const toServings = (f: Food, qty: number, unit: (typeof UNITS)[string] | null, size: number) => {
  const sv = servingOf(f)
  if (unit) {
    const n = qty * unit.mult
    if ((unit.kind === 'g' || unit.kind === 'ml') && sv.grams) return n / sv.grams
    // no weight on record, a cup of cooked food is roughly 180 g and a portion 150 g
    if (unit.kind === 'g' || unit.kind === 'ml') return n / (sv.cups ? sv.cups * 180 : 150)
    if (unit.kind === 'oz' && sv.grams) return (n * 28.35) / sv.grams
    if (unit.kind === 'cup' && sv.cups) return n / sv.cups
    if (unit.kind === 'cup' && sv.grams) return (n * 240) / sv.grams
    if (unit.kind === 'tbsp' && sv.tbsp) return n / sv.tbsp
    if (unit.kind === 'tsp' && sv.tbsp) return n / 3 / sv.tbsp
    if (unit.kind === 'tsp' && /tsp/.test(f.serving)) return n / sv.count
  }
  // "3 eggs" against a "2 eggs" serving is one and a half
  return (qty / (sv.count || 1)) * size
}

const WATER_UNITS: [RegExp, number][] = [
  [/(\d+(?:\.\d+)?)\s*(?:l|liters?|litres?)\b/, 1000],
  [/(\d+(?:\.\d+)?)\s*ml\b/, 1],
  [/(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b/, 29.57],
  [/(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six)\s*(?:big\s+|large\s+)?bottles?\b/, 500],
  [/(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six)\s*(?:big\s+|large\s+)?(?:glass(?:es)?|cups?)\b/, 250],
]

const waterOf = (seg: string) => {
  const s = seg.toLowerCase()
  if (!/\bwater\b/.test(s)) return null
  for (const [re, ml] of WATER_UNITS) {
    const m = s.match(re)
    if (m) {
      const n = /^\d/.test(m[1]) ? Number(m[1]) : WORD_NUM[m[1]] ?? 1
      return Math.round(n * ml)
    }
  }
  return 250
}

const mealOf = (s: string): MealType | null => {
  const t = s.toLowerCase()
  if (/breakfast|this morning/.test(t)) return 'breakfast'
  if (/lunch|this afternoon/.test(t)) return 'lunch'
  if (/dinner|supper|tonight/.test(t)) return 'dinner'
  if (/snack/.test(t)) return 'snack'
  return null
}

const KEEP = ['mac and cheese', 'peanut butter and jelly', 'beef and bean', 'coffee with milk and sugar', 'chai tea with milk and sugar', 'salad greens with veg']

export const mealForNow = (h = new Date().getHours()): MealType => (h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snack')

export function parseQuickLog(input: string): QuickLog {
  const meal = mealOf(input)
  // dish names that contain joining words stay whole
  let text = input.replace(/\bfor (breakfast|lunch|dinner|a snack)\b/gi, ' ')
  for (const d of KEEP) text = text.replace(new RegExp(d, 'gi'), d.replace(/ /g, '_'))
  const segs = text
    .split(/,|;|\n|\+|&|\bthen\b|\bplus\b|\band\b|\bwith\b/i)
    .map((s) => s.replace(/_/g, ' ').trim())
    .filter((s) => s.length > 1)
  const items: Parsed[] = []
  let waterMl = 0
  for (const seg of segs) {
    const w = waterOf(seg)
    if (w !== null) {
      waterMl += w
      continue
    }
    const food = findFood(seg)
    const { qty, unit, size, guessed } = parseQty(seg)
    if (!food) {
      const clean = words(seg).filter((x) => !STOP.has(x)).join(' ')
      if (clean) items.push({ text: seg, servings: 1, note: clean })
      continue
    }
    const servings = Math.max(0.25, Math.round(toServings(food, qty, unit, size) * 4) / 4)
    const per = toServings(food, 1, unit, size)
    items.push({ text: seg, food, servings, guessed, per })
  }
  return { items, waterMl, meal }
}
