import { useEffect, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { imageUrl } from '../db/exercises'
import type { Exercise } from '../db/types'
import st from './Demo.module.css'

// alternates the start and end frames so the movement reads like a short loop
export default function Demo({ exercise, compact }: { exercise: Exercise; compact?: boolean }) {
  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(true)
  const frames = exercise.images
  useEffect(() => {
    if (!playing || frames.length < 2) return
    const t = setInterval(() => setFrame((f) => (f + 1) % frames.length), 1400)
    return () => clearInterval(t)
  }, [playing, frames.length])
  return (
    <div className={st.demo} data-compact={compact || undefined}>
      {frames.map((src, i) => (
        <img key={src} src={imageUrl(src)} alt={i === 0 ? `${exercise.name} demonstration` : ''} data-on={i === frame || undefined} decoding="async" />
      ))}
      {frames.length > 1 && (
        <button type="button" className={st.toggle} onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause demo' : 'Play demo'}>
          {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          <span>{frame === 0 ? 'Start' : 'Finish'}</span>
        </button>
      )}
    </div>
  )
}
