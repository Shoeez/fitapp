import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button, ui } from '../components/ui'

export default function UpdateToast() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // check for a new version every hour while open
      if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000)
    },
  })
  if (!needRefresh) return null
  return (
    <div className={ui.toast} role="status">
      <span>A new version is ready</span>
      <Button small variant="primary" onClick={() => updateServiceWorker(true)}>
        Update
      </Button>
      <Button small variant="ghost" onClick={() => setNeedRefresh(false)}>
        Later
      </Button>
    </div>
  )
}
