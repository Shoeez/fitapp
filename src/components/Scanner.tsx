import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { makeDetector } from '../lib/barcode'
import s from './Scanner.module.css'

// full screen camera that hands back the first barcode it reads
export default function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState('')
  const [typed, setTyped] = useState('')

  useEffect(() => {
    let stream: MediaStream | null = null
    let stop = false
    let timer = 0
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
        if (stop) return stream.getTracks().forEach((t) => t.stop())
        const v = video.current!
        v.srcObject = stream
        await v.play()
        const detect = await makeDetector()
        const tick = async () => {
          if (stop) return
          if (v.videoWidth && ctx) {
            // read the middle band only, it is faster and matches the guide box
            const w = v.videoWidth
            const h = Math.round(v.videoHeight * 0.5)
            canvas.width = w
            canvas.height = h
            ctx.drawImage(v, 0, (v.videoHeight - h) / 2, w, h, 0, 0, w, h)
            const code = await detect(ctx.getImageData(0, 0, w, h)).catch(() => null)
            if (code && !stop) {
              stop = true
              return onCode(code)
            }
          }
          timer = window.setTimeout(tick, 180)
        }
        tick()
      } catch (e) {
        const name = (e as Error)?.name
        setErr(name === 'NotAllowedError' ? 'Camera access is off. Allow it in Settings, or type the number under the barcode.' : 'Couldn’t start the camera. You can type the number under the barcode.')
      }
    })()
    return () => {
      stop = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [onCode])

  return createPortal(
    <div className={s.wrap} role="dialog" aria-label="Scan a barcode">
      <video ref={video} className={s.video} playsInline muted />
      <div className={s.shade} />
      <div className={s.box}>
        <span />
      </div>
      <button type="button" className={s.close} aria-label="Close scanner" onClick={onClose}>
        <X size={20} />
      </button>
      <div className={s.bottom}>
        <p>{err || 'Point at the barcode on the package'}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (typed.length >= 8) onCode(typed)
          }}
        >
          <input inputMode="numeric" placeholder="Or type the number" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, '').slice(0, 14))} />
          <button type="submit" disabled={typed.length < 8}>
            Look up
          </button>
        </form>
      </div>
    </div>,
    document.body,
  )
}
