import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownToLine, Check, Sparkles } from 'lucide-react'
import { BUILD, setWaiting } from '../lib/updates'
import { Sheet } from '../components/ui'
import s from './UpdateToast.module.css'

// what this build adds, shown once after updating
const NEW = [
  'Report has Overview, Calendar, Body and Training. Tap any day in Calendar to see what you ate, trained and how you slept',
  'Train shows your next workout, weekly goal, which muscles are ready and your recent bests',
  'Ask the coach about your history, like total training time or when you ate something, and have it change your routines',
  'Trophies are now medals that show how close you are to the next one',
  'No more sounds on rewards, just taps',
]

export default function UpdateToast() {
  const [busy, setBusy] = useState(false)
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return
      // a home screen app resumes instead of reloading, so check each time it comes back
      const check = () => navigator.onLine && reg.update().catch(() => {})
      check()
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
      setInterval(check, 30 * 60 * 1000)
    },
  })
  const go = () => {
    setBusy(true)
    updateServiceWorker(true)
    // some phones need a nudge if the new worker takes over quietly
    setTimeout(() => location.reload(), 2500)
  }
  useEffect(() => setWaiting(needRefresh, go), [needRefresh]) // eslint-disable-line react-hooks/exhaustive-deps

  // a newer build than last time means we just updated
  const [news, setNews] = useState(false)
  useEffect(() => {
    const seen = localStorage.getItem('build')
    localStorage.setItem('build', BUILD.sha)
    if (seen && seen !== BUILD.sha) setTimeout(() => setNews(true), 900)
  }, [])

  return (
    <>
      <AnimatePresence>
        {needRefresh && (
          <motion.div className={s.wrap} role="status" initial={{ y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -120, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
            <div className={s.top}>
              <span className={s.icon}>
                <ArrowDownToLine size={19} />
              </span>
              <span className={s.text}>
                <b>Update ready</b>
                <small>Takes a second. Your data stays put.</small>
              </span>
            </div>
            <div className={s.btns}>
              <button type="button" className={s.later} onClick={() => setNeedRefresh(false)}>
                Later
              </button>
              <button type="button" className={s.go} onClick={go} disabled={busy}>
                {busy ? <span className={s.spin} /> : 'Update now'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <Sheet open={news} onClose={() => setNews(false)} title="What’s new">
        <div className={s.news}>
          <span className={s.newsIcon}>
            <Sparkles size={22} />
          </span>
          <ul>
            {NEW.map((n, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.06 }}>
                <Check size={15} /> <span>{n}</span>
              </motion.li>
            ))}
          </ul>
          <button type="button" className={s.newsGo} onClick={() => setNews(false)}>
            Got it
          </button>
        </div>
      </Sheet>
    </>
  )
}
