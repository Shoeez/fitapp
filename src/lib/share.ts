// draws a share card on a canvas and hands it to the iOS share sheet
export type Card = { kicker: string; title: string; big?: string; bigUnit?: string; stats: { label: string; value: string }[]; foot?: string }

const W = 1080
const H = 1350

const round = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
}

export const drawCard = async (d: Card): Promise<Blob> => {
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!
  await document.fonts?.ready
  const font = getComputedStyle(document.body).fontFamily || 'system-ui'
  c.fillStyle = '#0b0b0c'
  c.fillRect(0, 0, W, H)
  const g = c.createRadialGradient(W * 0.2, H * 0.1, 0, W * 0.2, H * 0.1, W)
  g.addColorStop(0, 'rgba(255,122,69,0.45)')
  g.addColorStop(1, 'rgba(255,122,69,0)')
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
  const g2 = c.createRadialGradient(W, H, 0, W, H, W * 0.9)
  g2.addColorStop(0, 'rgba(95,212,230,0.25)')
  g2.addColorStop(1, 'rgba(95,212,230,0)')
  c.fillStyle = g2
  c.fillRect(0, 0, W, H)

  c.fillStyle = 'rgba(255,255,255,0.6)'
  c.font = `500 40px ${font}`
  c.fillText(d.kicker, 90, 170)
  c.fillStyle = '#fff'
  c.font = `700 92px ${font}`
  c.fillText(d.title, 90, 280)

  let y = 380
  if (d.big) {
    c.font = `700 300px ${font}`
    c.fillText(d.big, 80, 600)
    const bw = c.measureText(d.big).width
    c.font = `600 64px ${font}`
    c.fillStyle = '#ff7a45'
    c.fillText(d.bigUnit ?? '', 100 + bw, 600)
    y = 680
  }
  const cols = 2
  const cw = (W - 180 - 30) / cols
  d.stats.slice(0, 4).forEach((s, i) => {
    const x = 90 + (i % cols) * (cw + 30)
    const yy = y + Math.floor(i / cols) * 230
    round(c, x, yy, cw, 200, 40)
    c.fillStyle = 'rgba(255,255,255,0.07)'
    c.fill()
    c.fillStyle = '#fff'
    c.font = `700 84px ${font}`
    c.fillText(s.value, x + 40, yy + 110)
    c.fillStyle = 'rgba(255,255,255,0.6)'
    c.font = `500 36px ${font}`
    c.fillText(s.label, x + 40, yy + 165)
  })
  if (d.foot) {
    c.fillStyle = 'rgba(255,255,255,0.55)'
    c.font = `500 36px ${font}`
    c.fillText(d.foot, 90, H - 90)
  }
  return new Promise((r) => cv.toBlob((b) => r(b!), 'image/png'))
}

export const shareCard = async (d: Card, name: string) => {
  const blob = await drawCard(d)
  const file = new File([blob], `${name}.png`, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch {
      // closed the sheet
      return
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
