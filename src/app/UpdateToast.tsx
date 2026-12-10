import { useRegisterSW } from 'virtual:pwa-register/react'
import { AnimatePresence, motion } from 'motion/react'
import { Sparkles, X } from 'lucide-react'
import s from './UpdateToast.module.css'

export default function UpdateToast() {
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
  return (
    <AnimatePresence>
      {needRefresh && (
        <motion.div className={s.wrap} role="status" initial={{ y: -90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -90, opacity: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
          <span className={s.icon}>
            <Sparkles size={18} />
          </span>
          <span className={s.text}>
            <b>New version ready</b>
            <small>Tap update to get the latest</small>
          </span>
          <button type="button" className={s.go} onClick={() => updateServiceWorker(true)}>
            Update
          </button>
          <button type="button" className={s.x} aria-label="Later" onClick={() => setNeedRefresh(false)}>
            <X size={16} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
