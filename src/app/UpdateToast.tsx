import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button, ui } from '../components/ui'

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
  if (!needRefresh) return null
  return (
    <div className={ui.toast} role="status">
      <span>
        <b>Update ready</b>
        <br />
        <small style={{ color: 'var(--text-2)' }}>Tap Update to get the newest version</small>
      </span>
      <Button small variant="primary" onClick={() => updateServiceWorker(true)}>
        Update
      </Button>
      <Button small variant="ghost" onClick={() => setNeedRefresh(false)}>
        Later
      </Button>
    </div>
  )
}
