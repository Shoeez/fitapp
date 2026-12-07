let ctx: AudioContext | null = null

// call from a tap so iOS allows audio later
export const unlockAudio = () => {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume()
  } catch {
    ctx = null
  }
}

export const beep = () => {
  if (!ctx) return
  const now = ctx.currentTime
  for (const [i, f] of [880, 1175].entries()) {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = f
    o.type = 'sine'
    g.gain.setValueAtTime(0.0001, now + i * 0.18)
    g.gain.exponentialRampToValueAtTime(0.25, now + i * 0.18 + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.16)
    o.connect(g).connect(ctx.destination)
    o.start(now + i * 0.18)
    o.stop(now + i * 0.18 + 0.2)
  }
  navigator.vibrate?.(200)
}
