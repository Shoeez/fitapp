import { TOOLS_PROMPT, pullTags, type Lookup, type RoutineAction } from './coachTools'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import type { MealType } from '../db/types'

// people bring their own key, it stays on the phone and goes only to the provider they picked
export type Provider = 'anthropic' | 'openai' | 'gemini'
export interface AiConfig {
  provider: Provider
  key: string
  model: string
}

export const PROVIDERS: { id: Provider; name: string; keyUrl: string; keyHint: string; models: { id: string; label: string }[] }[] = [
  {
    id: 'anthropic',
    name: 'Claude',
    keyUrl: 'https://platform.claude.com/settings/keys',
    keyHint: 'sk-ant-…',
    models: [
      { id: 'claude-opus-5-5', label: 'Opus 5.5, most accurate' },
      { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5, faster' },
      { id: 'claude-haiku-5-5', label: 'Haiku 5.5, cheapest' },
    ],
  },
  { id: 'openai', name: 'ChatGPT', keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-…', models: [{ id: 'gpt-5-mini', label: 'gpt-5-mini' }] },
  { id: 'gemini', name: 'Gemini', keyUrl: 'https://aistudio.google.com/apikey', keyHint: 'AIza…', models: [{ id: 'gemini-2.5-flash', label: 'gemini-2.5-flash' }] },
]

export const useAi = () => useLiveQuery(async () => ((await db.kv.get('ai'))?.value as AiConfig | undefined) ?? null, [])
export const getAi = async () => ((await db.kv.get('ai'))?.value as AiConfig | undefined) ?? null
export const saveAi = (c: AiConfig | null) => (c ? db.kv.put({ key: 'ai', value: c }) : db.kv.delete('ai'))

export class AiError extends Error {
  constructor(
    message: string,
    public kind: 'key' | 'limit' | 'refused' | 'other' = 'other',
  ) {
    super(message)
  }
}

export type Img = { data: string; mime: string }

// one request, JSON back, same shape for every provider
export async function askJson<T>(cfg: AiConfig, system: string, text: string, schema: object, img?: Img): Promise<T> {
  if (cfg.provider === 'anthropic') {
    const { default: Anthropic } = await import('@anthropic-ai/sdk')
    const client = new Anthropic({ apiKey: cfg.key, dangerouslyAllowBrowser: true })
    try {
      const res = await client.beta.messages.create({
        model: cfg.model,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system,
        output_config: { effort: 'low', format: { type: 'json_schema', schema: schema as Record<string, unknown> } },
        messages: [
          {
            role: 'user',
            content: [...(img ? [{ type: 'image' as const, source: { type: 'base64' as const, media_type: img.mime as 'image/jpeg', data: img.data } }] : []), { type: 'text' as const, text }],
          },
        ],
      })
      if (res.stop_reason === 'refusal') throw new AiError('The AI declined this one. Try describing it in words.', 'refused')
      const out = res.content.find((b) => b.type === 'text')
      if (!out || out.type !== 'text') throw new AiError('The AI sent back nothing readable.')
      return JSON.parse(out.text) as T
    } catch (e) {
      if (e instanceof AiError) throw e
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new AiError('That key didn’t work. Check it in Settings.', 'key')
      if (e instanceof Anthropic.RateLimitError) throw new AiError('Too many requests or no credit left on that key.', 'limit')
      if (e instanceof Anthropic.APIError) throw new AiError(`The AI had a problem (${e.status ?? 'network'}). Try again.`)
      throw new AiError('Couldn’t reach the AI. Check your connection.')
    }
  }

  if (cfg.provider === 'openai') {
    const content: unknown[] = [{ type: 'text', text }]
    if (img) content.unshift({ type: 'image_url', image_url: { url: `data:${img.mime};base64,${img.data}` } })
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content },
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'out', schema, strict: false } },
      }),
    }).catch(() => null)
    if (!r) throw new AiError('Couldn’t reach the AI. Check your connection.')
    if (r.status === 401 || r.status === 403) throw new AiError('That key didn’t work. Check it in Settings.', 'key')
    if (r.status === 429) throw new AiError('Too many requests or no credit left on that key.', 'limit')
    if (!r.ok) throw new AiError(`The AI had a problem (${r.status}). Try again.`)
    const j = await r.json()
    return JSON.parse(j.choices?.[0]?.message?.content ?? '{}') as T
  }

  const parts: unknown[] = [{ text }]
  if (img) parts.unshift({ inline_data: { mime_type: img.mime, data: img.data } })
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  }).catch(() => null)
  if (!r) throw new AiError('Couldn’t reach the AI. Check your connection.')
  if (r.status === 400 || r.status === 401 || r.status === 403) throw new AiError('That key or model didn’t work. Check them in Settings.', 'key')
  if (r.status === 429) throw new AiError('Too many requests or no credit left on that key.', 'limit')
  if (!r.ok) throw new AiError(`The AI had a problem (${r.status}). Try again.`)
  const j = await r.json()
  const t = j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '{}'
  return JSON.parse(t.replace(/^```json\s*|```$/g, '')) as T
}

export const testKey = (cfg: AiConfig) => askJson<{ ok: boolean }>(cfg, 'Reply with JSON only.', 'Return {"ok": true}', { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false })

// meals

export interface AiItem {
  name: string
  amount: string
  grams: number
  kcal: number
  protein: number
  carbs: number
  fat: number
  // the model was unsure about this item
  unsure: boolean
  // one quick question, like cooking oil or how many
  question: string
  options: { label: string; kcal: number; protein: number }[]
}
export interface AiMeal {
  items: AiItem[]
  water_ml: number
  meal: MealType | 'unknown'
  note: string
}

const num = { type: 'number' }
const MEAL_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          amount: { type: 'string' },
          grams: num,
          kcal: num,
          protein: num,
          carbs: num,
          fat: num,
          unsure: { type: 'boolean' },
          question: { type: 'string' },
          options: {
            type: 'array',
            items: { type: 'object', properties: { label: { type: 'string' }, kcal: num, protein: num }, required: ['label', 'kcal', 'protein'], additionalProperties: false },
          },
        },
        required: ['name', 'amount', 'grams', 'kcal', 'protein', 'carbs', 'fat', 'unsure', 'question', 'options'],
        additionalProperties: false,
      },
    },
    water_ml: num,
    meal: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack', 'unknown'] },
    note: { type: 'string' },
  },
  required: ['items', 'water_ml', 'meal', 'note'],
  additionalProperties: false,
}

const MEAL_SYSTEM = `You estimate nutrition for a calorie tracking app. Use USDA style values.
Return one item per distinct food or drink with the total for the amount eaten, not per 100 g.
Photos tend to be underestimated, so count visible oil, butter, sauces and dressings, and judge portion size against the plate, hands or utensils.
If the amount is missing or unclear, assume one typical portion, set unsure true and ask one short question with 2 to 4 options. Each option carries the full kcal and protein for that item if picked, for example "How many eggs?" with options 1, 2, 3, 4.
Only ask where the answer changes calories a lot: count, portion size, cooking oil, sugar or milk in drinks, dressing. Otherwise leave question empty and options empty.
Water and plain drinks without calories go in water_ml, not items.
note: at most one short sentence for the person, or empty.`

export const analyzeMeal = async (input: { text?: string; image?: Img }) => {
  const cfg = await getAi()
  if (!cfg) throw new AiError('Connect an AI first.', 'key')
  const text = input.image
    ? `Photo of what I ate.${input.text ? ` Details: ${input.text}` : ''}`
    : `What I ate and drank: ${input.text}`
  const out = await askJson<AiMeal>(cfg, MEAL_SYSTEM, text, MEAL_SCHEMA, input.image)
  out.items = (out.items ?? []).filter((i) => i && i.name && Number.isFinite(i.kcal))
  return out
}

// photos are shrunk and redrawn first, which also strips location and other metadata
export const prepImage = (file: File): Promise<Img> =>
  new Promise((res, rej) => {
    const url = URL.createObjectURL(file)
    const im = new Image()
    im.onload = () => {
      const max = 1024
      const k = Math.min(1, max / Math.max(im.width, im.height))
      const c = document.createElement('canvas')
      c.width = Math.round(im.width * k)
      c.height = Math.round(im.height * k)
      c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      res({ data: c.toDataURL('image/jpeg', 0.82).split(',')[1], mime: 'image/jpeg' })
    }
    im.onerror = () => rej(new AiError('Couldn’t read that photo.'))
    im.src = url
  })

// coach

export type Product = { name: string; why: string; search: string }
export type ChatTurn = { role: 'user' | 'coach'; text: string; images?: Img[] }

const COACH_SYSTEM = `You are the coach inside a weight loss app. Talk like a friendly, plain spoken trainer.
Keep replies short: a few sentences, or a short list when steps or options help. Markdown is fine (bold, lists, small tables). No headings.
Use the person's own numbers from the context when they help. Never invent numbers you weren't given. If they send a photo of food, estimate it and say how sure you are.
Safety: never suggest eating below 1,200 kcal a day for women or 1,500 for men, or losing more than 1% of body weight a week. If someone mentions purging, skipping food to compensate, or feeling out of control around food, respond with care, suggest talking to a doctor, and mention they can reach a helpline. For pain, injury, medication or medical conditions, give general guidance and say to check with a doctor or physio. Don't claim to be a doctor or dietitian.
Products: only when the person asks what to buy or gear would clearly help. For pain questions give form fixes and easier variations first. Suggest product types with the spec that matters, never brand model numbers or prices. Put each product on its own line at the very end in exactly this form:
[[buy: product type | why it helps | short shopping search]]
Reminders: when the person asks for reminders or describes their schedule (work, school, gym days, when they wake or get home), plan a reminder schedule that fits it. Never put a reminder inside hours they say they are busy, at school, at work or asleep. Spread water reminders through free time. Put workout reminders on the days they want to train, a little after they get home. Say the plan in a short list, then end with exactly one line in this form, 24 hour times, null to turn one off, days as numbers with 0 for Sunday:
<<reminders {"breakfast":"07:30","lunch":"12:30","dinner":"18:30","snack":null,"weigh":"07:00","water":{"every":2,"from":"13:00","to":"20:00"},"workout":{"time":"17:30","days":[1,2,3,4,5]}}>>
Only include that line when setting reminders. The app shows a button for the person to apply it.
${TOOLS_PROMPT}`

// product lines come at the end of the reply, pull them out into cards
export type ReminderPlan = {
  breakfast?: string | null
  lunch?: string | null
  dinner?: string | null
  snack?: string | null
  weigh?: string | null
  water?: { every: number; from: string; to: string } | null
  workout?: { time: string; days: number[] } | null
}

export const splitProducts = (raw: string): { body: string; products: Product[]; reminders: ReminderPlan | null; routines: RoutineAction[]; lookups: Lookup[] } => {
  const { body: text, routines, lookups } = pullTags(raw)
  const products: Product[] = []
  let reminders: ReminderPlan | null = null
  const body = text
    .replace(/<<reminders\s*([\s\S]*?)>>/g, (_, json: string) => {
      try {
        reminders = JSON.parse(json)
      } catch {
        // a broken plan is just dropped
      }
      return ''
    })
    // hide a plan that is still arriving
    .replace(/<<[^>]*$/, '')
    .replace(/\[\[buy:([^\]]*)\]\]/g, (_, inner: string) => {
      const [name, why, search] = inner.split('|').map((x) => x.trim())
      if (name) products.push({ name, why: why ?? '', search: search || name })
      return ''
    })
    // hide a product line that is still arriving
    .replace(/\[\[[^\]]*$/, '')
    .trim()
  return { body, products, reminders, routines, lookups }
}

const sse = async (r: Response, pick: (j: any) => string | undefined, onText: (t: string) => void) => {
  const reader = r.body!.getReader()
  const dec = new TextDecoder()
  let buf = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    const lines = buf.split('\n')
    buf = lines.pop() ?? ''
    for (const l of lines) {
      if (!l.startsWith('data:')) continue
      const d = l.slice(5).trim()
      if (!d || d === '[DONE]') continue
      try {
        const t = pick(JSON.parse(d))
        if (t) onText(t)
      } catch {
        // partial or keepalive line
      }
    }
  }
}

const httpErr = (status: number, gemini = false) => {
  if (status === 401 || status === 403 || (gemini && status === 400)) return new AiError('That key didn’t work. Check it in Settings.', 'key')
  if (status === 429) return new AiError('Too many requests or no credit left on that key.', 'limit')
  return new AiError(`The AI had a problem (${status}). Try again.`)
}

// streams the reply text, only the newest photos are sent again to keep each request small
export const streamCoach = async (turns: ChatTurn[], context: string, onText: (t: string) => void, signal: AbortSignal) => {
  const cfg = await getAi()
  if (!cfg) throw new AiError('Connect an AI first.', 'key')
  const system = `${COACH_SYSTEM}\n\nThe person's data right now:\n${context}`
  const lastImg = turns.map((t) => !!t.images?.length).lastIndexOf(true)
  const recent = turns.slice(-16)
  const offset = turns.length - recent.length
  const withImgs = (i: number) => i + offset === lastImg

  try {
    if (cfg.provider === 'anthropic') {
      const { default: Anthropic } = await import('@anthropic-ai/sdk')
      const client = new Anthropic({ apiKey: cfg.key, dangerouslyAllowBrowser: true })
      try {
        const stream = client.beta.messages.stream(
          {
            model: cfg.model,
            max_tokens: 8000,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            system,
            output_config: { effort: 'low' },
            messages: recent.map((t, i) => ({
              role: t.role === 'user' ? ('user' as const) : ('assistant' as const),
              content: [
                ...(withImgs(i) ? (t.images ?? []).map((im) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: im.mime as 'image/jpeg', data: im.data } })) : []),
                { type: 'text' as const, text: t.text || '(photo)' },
              ],
            })),
          },
          { signal },
        )
        stream.on('text', (t) => onText(t))
        const fin = await stream.finalMessage()
        if (fin.stop_reason === 'refusal') throw new AiError('The AI declined to answer that one.', 'refused')
        return
      } catch (e) {
        if (e instanceof AiError || signal.aborted) throw e
        if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new AiError('That key didn’t work. Check it in Settings.', 'key')
        if (e instanceof Anthropic.RateLimitError) throw new AiError('Too many requests or no credit left on that key.', 'limit')
        if (e instanceof Anthropic.APIError) throw new AiError(`The AI had a problem (${e.status ?? 'network'}). Try again.`)
        throw new AiError('Couldn’t reach the AI. Check your connection.')
      }
    }

    if (cfg.provider === 'openai') {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.key}` },
        body: JSON.stringify({
          model: cfg.model,
          stream: true,
          messages: [
            { role: 'system', content: system },
            ...recent.map((t, i) => ({
              role: t.role === 'user' ? 'user' : 'assistant',
              content: [
                ...(withImgs(i) ? (t.images ?? []).map((im) => ({ type: 'image_url', image_url: { url: `data:${im.mime};base64,${im.data}` } })) : []),
                { type: 'text', text: t.text || '(photo)' },
              ],
            })),
          ],
        }),
      })
      if (!r.ok) throw httpErr(r.status)
      return await sse(r, (j) => j.choices?.[0]?.delta?.content, onText)
    }

    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents: recent.map((t, i) => ({
          role: t.role === 'user' ? 'user' : 'model',
          parts: [...(withImgs(i) ? (t.images ?? []).map((im) => ({ inline_data: { mime_type: im.mime, data: im.data } })) : []), { text: t.text || '(photo)' }],
        })),
      }),
    })
    if (!r.ok) throw httpErr(r.status, true)
    await sse(r, (j) => j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join(''), onText)
  } catch (e) {
    if (signal.aborted || e instanceof AiError) throw e
    throw new AiError('Couldn’t reach the AI. Check your connection.')
  }
}

export const amazonSearch = (q: string) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}`
