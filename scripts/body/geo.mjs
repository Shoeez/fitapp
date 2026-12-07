// builds body geometry json from MakeHuman base mesh plus weighted targets
import fs from 'node:fs'
const MH = '../mh/'
const obj = fs.readFileSync(MH + 'base.obj', 'utf8').split('\n')
const V = []
const faces = []
let g = ''
for (const l of obj) {
  if (l.startsWith('v ')) V.push(l.split(/\s+/).slice(1, 4).map(Number))
  else if (l.startsWith('g ')) g = l.slice(2).trim()
  else if (l.startsWith('f ') && (g === 'body' || g === 'helper-l-eye' || g === 'helper-r-eye')) faces.push(l.split(/\s+/).slice(1).filter(Boolean).map((t) => Number(t.split('/')[0]) - 1))
}
function apply(file, w) {
  if (!w) return
  for (const l of fs.readFileSync(MH + file, 'utf8').split('\n')) {
    if (!l || l[0] === '#') continue
    const [i, x, y, z] = l.trim().split(/\s+/).map(Number)
    V[i][0] += x * w; V[i][1] += y * w; V[i][2] += z * w
  }
}
const sex = process.argv[2]
for (const r of ['african', 'asian', 'caucasian']) apply(`${r}-${sex}-young.target`, 1 / 3)
apply(`universal-${sex}-young-maxmuscle-averageweight.target`, Number(process.argv[3] ?? 0.25))
// joint centroids from helper groups
const groups = {}
{
  let gg = ''
  for (const l of obj) {
    if (l.startsWith('g ')) gg = l.slice(2).trim()
    else if (l.startsWith('f ') && gg.startsWith('joint-')) for (const t of l.split(/\s+/).slice(1).filter(Boolean)) (groups[gg] ??= new Set()).add(Number(t.split('/')[0]) - 1)
  }
}
const cen = (n) => { const a = [...groups[n]]; return [0, 1, 2].map((k) => a.reduce((s, i) => s + V[i][k], 0) / a.length) }
const ys = V.map((v) => v[1])
console.log('bbox y', Math.min(...ys).toFixed(2), Math.max(...ys).toFixed(2), 'lsh', cen('joint-l-shoulder').map((x) => x.toFixed(2)), 'rsh', cen('joint-r-shoulder').map((x) => x.toFixed(2)), 'lelb', cen('joint-l-elbow').map((x) => x.toFixed(2)))
const ANG = Number(process.argv[4] ?? 0) * Math.PI / 180
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t) }
const inBody = new Set(faces.flat())
for (const side of ['l', 'r']) {
  const sh = cen(`joint-${side}-shoulder`)
  const sg = Math.sign(sh[0])
  for (const i of inBody) {
    const v = V[i]
    const dx = (v[0] - sh[0]) * sg
    const w = smooth(-0.9, 0.5, dx) * Math.max(smooth(sh[1] - 1.6, sh[1] - 0.5, v[1]), smooth(0.3, 1.1, dx))
    if (!w) continue
    const a = -sg * ANG * w
    const x = v[0] - sh[0], y = v[1] - sh[1]
    v[0] = sh[0] + x * Math.cos(a) - y * Math.sin(a)
    v[1] = sh[1] + x * Math.sin(a) + y * Math.cos(a)
  }
}
// taubin smoothing for a clean mannequin finish
const ITER = Number(process.argv[5] ?? 6)
const nb = new Map()
for (const f of faces) for (let k = 0; k < f.length; k++) {
  const a = f[k], b = f[(k + 1) % f.length]
  if (!nb.has(a)) nb.set(a, new Set()); if (!nb.has(b)) nb.set(b, new Set())
  nb.get(a).add(b); nb.get(b).add(a)
}
for (let it = 0; it < ITER * 2; it++) {
  const f = it % 2 ? -0.53 : 0.5
  const nv = new Map()
  for (const [i, ns] of nb) {
    const m = [0, 0, 0]
    for (const j of ns) for (let k = 0; k < 3; k++) m[k] += V[j][k] / ns.size
    nv.set(i, m.map((x, k) => V[i][k] + f * (x - V[i][k])))
  }
  for (const [i, p] of nv) V[i] = p
}
const used = new Map()
const pos = []
const idx = []
const id = (i) => {
  if (!used.has(i)) { used.set(i, pos.length / 3); pos.push(...V[i]) }
  return used.get(i)
}
for (const f of faces) {
  const a = f.map(id)
  for (let k = 1; k < a.length - 1; k++) idx.push(a[0], a[k], a[k + 1])
}
fs.writeFileSync(`geo-${sex}.json`, JSON.stringify({ pos, idx }))
console.log(sex, pos.length / 3, 'verts', idx.length / 3, 'tris')
