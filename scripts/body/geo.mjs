// builds a posed body from the CC0 MakeHuman mesh, rig and weights
import fs from 'node:fs'
const MH = '../mh/'
const o = JSON.parse(process.argv[2])
const { sex, muscle = 0.25, weight = 0, arm = 37, elbow = 10, smooth = 8, legs = 3.5, shoulder = 7, out } = o
const lines = fs.readFileSync(MH + 'base.obj', 'utf8').split('\n')
const V = []
const faces = []
let g = ''
const keep = new Set(['body', 'helper-l-eye', 'helper-r-eye'])
for (const l of lines) {
  if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number))
  else if (l.startsWith('g ')) g = l.slice(2).trim()
  else if (l.startsWith('f ') && keep.has(g)) faces.push(l.split(/\s+/).slice(1).filter(Boolean).map((t) => Number(t.split('/')[0]) - 1))
}
const apply = (file, w) => {
  if (!w) return
  for (const l of fs.readFileSync(MH + file, 'utf8').split('\n')) {
    if (!l || l[0] === '#') continue
    const [i, x, y, z] = l.trim().split(/\s+/).map(Number)
    V[i][0] += x * w; V[i][1] += y * w; V[i][2] += z * w
  }
}
for (const r of ['african', 'asian', 'caucasian']) apply(`${r}-${sex}-young.target`, 1 / 3)
apply(`universal-${sex}-young-maxmuscle-averageweight.target`, muscle)
if (weight > 0) apply(`universal-${sex}-young-averagemuscle-maxweight.target`, weight)
if (weight < 0) apply(`universal-${sex}-young-averagemuscle-minweight.target`, -weight)

// skeleton
const sk = JSON.parse(fs.readFileSync(MH + 'default.mhskel', 'utf8'))
const jp = (name) => { const a = sk.joints[name]; return [0, 1, 2].map((k) => a.reduce((s, i) => s + V[i][k], 0) / a.length) }
const bones = sk.bones
const head = {}, tail = {}
for (const b in bones) { head[b] = jp(bones[b].head); tail[b] = jp(bones[b].tail) }

// 3x4 matrices as [r00..r22, tx,ty,tz]
const ident = () => [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]
const rotAxis = (ax, deg) => {
  const n = Math.hypot(...ax), [x, y, z] = ax.map((a) => a / n), a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), t = 1 - c
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]
}
const about = (R, p) => {
  // T(p) R T(-p)
  const t = [p[0] - (R[0] * p[0] + R[1] * p[1] + R[2] * p[2]), p[1] - (R[3] * p[0] + R[4] * p[1] + R[5] * p[2]), p[2] - (R[6] * p[0] + R[7] * p[1] + R[8] * p[2])]
  return [...R, ...t]
}
const mul = (A, B) => {
  const R = []
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j])
  const t = [0, 1, 2].map((i) => A[i * 3] * B[9] + A[i * 3 + 1] * B[10] + A[i * 3 + 2] * B[11] + A[9 + i])
  return [...R, ...t]
}
const xf = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2] + M[9], M[3] * v[0] + M[4] * v[1] + M[5] * v[2] + M[10], M[6] * v[0] + M[7] * v[1] + M[8] * v[2] + M[11]]
const mul3 = (A, B) => mul([...A, 0, 0, 0], [...B, 0, 0, 0]).slice(0, 9)
const dir = (b) => { const d = tail[b].map((x, k) => x - head[b][k]); const n = Math.hypot(...d); return d.map((x) => x / n) }

// local rotations around each bone head, in rest world axes
const local = {}
for (const s of ['L', 'R']) {
  const sg = s === 'L' ? 1 : -1
  local[`upperarm01.${s}`] = rotAxis([0, 0, 1], -sg * arm)
  // slight forward swing so arms clear the hips
  local[`shoulder01.${s}`] = mul3(rotAxis([0, 0, 1], -sg * shoulder), rotAxis([1, 0, 0], -4))
  local[`lowerarm01.${s}`] = rotAxis([1, 0, 0], -elbow)
  local[`upperleg01.${s}`] = rotAxis([0, 0, 1], -sg * legs)
  local[`foot.${s}`] = rotAxis([0, 0, 1], sg * legs)
  // relax fingers toward the palm
  for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) {
    const b = `finger${f}-${k}.${s}`
    if (!bones[b]) continue
    const d = dir(b)
    const axis = f === 1 ? [0, 1, 0] : [d[2], 0, -d[0]]
    local[b] = rotAxis(axis, (f === 1 ? 6 : 11) * sg)
  }
}
const glob = {}
const G = (b) => {
  if (glob[b]) return glob[b]
  const L = local[b] ? about(local[b], head[b]) : ident()
  const P = bones[b].parent ? G(bones[b].parent) : ident()
  return (glob[b] = mul(P, L))
}
const wts = JSON.parse(fs.readFileSync(MH + 'default_weights.mhw', 'utf8')).weights
const acc = new Map()
for (const b in wts) {
  if (!bones[b]) continue
  const M = G(b)
  for (const [i, w] of wts[b]) {
    if (!acc.has(i)) acc.set(i, { p: [0, 0, 0], w: 0 })
    const a = acc.get(i)
    const q = xf(M, V[i])
    a.p[0] += q[0] * w; a.p[1] += q[1] * w; a.p[2] += q[2] * w; a.w += w
  }
}
const P = V.map((v, i) => { const a = acc.get(i); return a && a.w > 0 ? a.p.map((x) => x / a.w) : v })

// eyes follow the head bone exactly
// taubin smoothing
const nb = new Map()
for (const f of faces) for (let k = 0; k < f.length; k++) {
  const a = f[k], b = f[(k + 1) % f.length]
  if (!nb.has(a)) nb.set(a, new Set()); if (!nb.has(b)) nb.set(b, new Set())
  nb.get(a).add(b); nb.get(b).add(a)
}
for (let it = 0; it < smooth * 2; it++) {
  const fct = it % 2 ? -0.53 : 0.5
  const nv = new Map()
  for (const [i, ns] of nb) {
    const m = [0, 0, 0]
    for (const j of ns) for (let k = 0; k < 3; k++) m[k] += P[j][k] / ns.size
    nv.set(i, m.map((x, k) => P[i][k] + fct * (x - P[i][k])))
  }
  for (const [i, p] of nv) P[i] = p
}
const used = new Map(), pos = [], idx = []
const id = (i) => { if (!used.has(i)) { used.set(i, pos.length / 3); pos.push(...P[i]) } return used.get(i) }
for (const f of faces) { const a = f.map(id); for (let k = 1; k < a.length - 1; k++) idx.push(a[0], a[k], a[k + 1]) }
const es = new Set(), edges = []
for (const f of faces) for (let k = 0; k < f.length; k++) {
  const a = id(f[k]), b = id(f[(k + 1) % f.length])
  const key = a < b ? a * 100000 + b : b * 100000 + a
  if (!es.has(key)) { es.add(key); edges.push(a, b) }
}
fs.writeFileSync(out, JSON.stringify({ pos, idx, edges }))
console.log('wrote', out)
