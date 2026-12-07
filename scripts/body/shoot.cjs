const { chromium } = require('playwright')
const fs = require('fs')
const http = require('http')
const path = require('path')
const root = __dirname
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end(); return } s.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(d) }) }).listen(8711)
;(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const p = await b.newPage()
  p.on('console', (m) => console.log('page:', m.text())); p.on('pageerror', (e) => console.log('err', e.message))
  await p.goto('http://localhost:8711/render.html'); await p.waitForFunction(() => window.ready)
  const jobs = JSON.parse(process.argv[2])
  for (const j of jobs) {
    const geo = JSON.parse(fs.readFileSync(path.join(root, j.geo || `geo-${j.sex}.json`)))
    const url = await p.evaluate((a) => window.draw(a), { ...geo, W: j.W || 600, H: j.H || 1320, mode: j.mode, tint: j.tint })
    fs.writeFileSync(path.join(root, j.out), Buffer.from(url.split(',')[1], 'base64'))
    console.log('wrote', j.out)
  }
  await b.close(); srv.close()
})()
