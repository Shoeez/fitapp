// deploys the reminder worker with the Cloudflare API, no wrangler needed
// run from the repo root: node worker/deploy.mjs
// needs a token with Workers Scripts edit, Workers KV edit and Account settings read
import fs from 'node:fs'
import crypto from 'node:crypto'

const NAME = 'fitapp-push'
const API = 'https://api.cloudflare.com/client/v4'
// in a Claude cloud session the proxy adds the token, run with NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt
// locally set CLOUDFLARE_API_TOKEN
const token = process.env.CLOUDFLARE_API_TOKEN || 'from-proxy'

const cf = async (path, init = {}) => {
  const res = await fetch(API + path, { ...init, headers: { authorization: `Bearer ${token}`, ...(init.body && !(init.body instanceof FormData) ? { 'content-type': 'application/json' } : {}), ...init.headers } })
  const data = await res.json().catch(() => ({}))
  if (!data.success) throw new Error(`${init.method || 'GET'} ${path} failed: ${JSON.stringify(data.errors || data)}`)
  return data.result
}

const accounts = await cf('/accounts')
if (!accounts.length) throw new Error('token sees no accounts')
const acc = accounts[0].id
console.log('account', accounts[0].name)

const spaces = await cf(`/accounts/${acc}/storage/kv/namespaces?per_page=100`)
let kv = spaces.find((n) => n.title === 'fitapp-subs')
if (!kv) kv = await cf(`/accounts/${acc}/storage/kv/namespaces`, { method: 'POST', body: JSON.stringify({ title: 'fitapp-subs' }) })
console.log('kv', kv.id)

let sub = await cf(`/accounts/${acc}/workers/subdomain`).catch(() => null)
if (!sub?.subdomain) {
  const want = `fitapp-${crypto.randomBytes(3).toString('hex')}`
  sub = await cf(`/accounts/${acc}/workers/subdomain`, { method: 'PUT', body: JSON.stringify({ subdomain: want }) })
}
const url = `https://${NAME}.${sub.subdomain}.workers.dev`

// keep existing keys on redeploy so phones stay subscribed
// the app config holds the live key, fall back to asking the server
const cfgPath = new URL('../src/lib/push-config.ts', import.meta.url)
let publicKey = fs.readFileSync(cfgPath, 'utf8').match(/VAPID_PUBLIC = '([^']+)'/)?.[1] || null
if (!publicKey) {
  try {
    const r = await fetch(url + '/vapid')
    if (r.ok) publicKey = (await r.json()).key
  } catch {}
}
const bindings = [{ type: 'kv_namespace', name: 'SUBS', namespace_id: kv.id }]
if (publicKey) {
  bindings.push({ type: 'plain_text', name: 'VAPID_PUBLIC', text: publicKey })
} else {
  const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const jwk = privateKey.export({ format: 'jwk' })
  publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url')
  bindings.push({ type: 'plain_text', name: 'VAPID_PUBLIC', text: publicKey })
  bindings.push({ type: 'secret_text', name: 'VAPID_PRIVATE_JWK', text: JSON.stringify(jwk) })
  console.log('made new VAPID keys')
}

const form = new FormData()
form.append('metadata', new Blob([JSON.stringify({ main_module: 'index.js', compatibility_date: '2025-01-01', bindings, keep_bindings: ['secret_text'] })], { type: 'application/json' }))
form.append('index.js', new Blob([fs.readFileSync(new URL('./index.js', import.meta.url))], { type: 'application/javascript+module' }), 'index.js')
await cf(`/accounts/${acc}/workers/scripts/${NAME}`, { method: 'PUT', body: form })
await cf(`/accounts/${acc}/workers/scripts/${NAME}/schedules`, { method: 'PUT', body: JSON.stringify([{ cron: '*/5 * * * *' }]) })
await cf(`/accounts/${acc}/workers/scripts/${NAME}/subdomain`, { method: 'POST', body: JSON.stringify({ enabled: true }) })

fs.writeFileSync(cfgPath, `// written by worker/deploy.mjs\nexport const PUSH_URL = '${url}'\nexport const VAPID_PUBLIC = '${publicKey}'\n`)
console.log('live at', url)
