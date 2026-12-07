// renders app icons and iOS splash screens with Playwright
const { chromium } = require('playwright')
const path = require('path')
const out = path.join(__dirname, '..', 'public')

const mark = (size, pad) => {
  const s = size, r = (s / 2) * (1 - pad), c = s / 2, sw = s * 0.085
  const circ = 2 * Math.PI * r
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#2a2a2e" stroke-width="${sw}"/>
  <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#ff7a45" stroke-width="${sw}" stroke-linecap="round"
    stroke-dasharray="${circ}" stroke-dashoffset="${circ * 0.28}" transform="rotate(-90 ${c} ${c})"/>
  <circle cx="${c}" cy="${c}" r="${sw * 0.62}" fill="#f4f4f6"/>
</svg>`
}

const iconHtml = (size, pad) => `<html><body style="margin:0;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(120% 120% at 80% 0%, #2b1a12 0%, #0b0b0c 55%)">${mark(size * 0.62, pad)}</body></html>`

// portrait CSS sizes and pixel ratios for current iPhones
const SPLASH = [
  [440, 956, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3],
  [375, 812, 3], [414, 896, 3], [414, 896, 2], [375, 667, 2], [320, 568, 2],
]

;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage()
  for (const [name, size, pad] of [['apple-touch-icon', 180, 0.12], ['icon-192', 192, 0.12], ['icon-512', 512, 0.12], ['icon-maskable-512', 512, 0.3]]) {
    await p.setViewportSize({ width: size, height: size })
    const scale = name.includes('maskable') ? 0.8 : 1
    await p.setContent(iconHtml(size * scale, pad).replace(`width:${size * scale}px;height:${size * scale}px`, `width:${size}px;height:${size}px`))
    await p.screenshot({ path: path.join(out, 'icons', `${name}.png`) })
  }
  const links = []
  for (const [w, h, dpr] of SPLASH) {
    const sp = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
    await sp.setContent(`<html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0b0c">${mark(84, 0.12)}</body></html>`)
    const file = `splash-${w * dpr}x${h * dpr}.png`
    await sp.screenshot({ path: path.join(out, 'splash', file) })
    await sp.close()
    links.push(`<link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)" href="splash/${file}" />`)
  }
  await b.close()
  console.log(links.join('\n    '))
})()
