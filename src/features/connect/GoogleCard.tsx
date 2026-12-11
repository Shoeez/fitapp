import { useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CalendarDays, Copy, Mail } from 'lucide-react'
import { Button, Sheet, cx } from '../../components/ui'
import { disconnectGoogle, getGoogle, loadEmail, redirectUri, saveClientId, signIn, signedIn } from '../../lib/google'
import OrdersSheet from './OrdersSheet'
import st from './Connect.module.css'
import sst from '../settings/Settings.module.css'

const useGoogle = () => {
  const [g, setG] = useState(getGoogle)
  useEffect(() => {
    const on = () => setG(getGoogle())
    window.addEventListener('google', on)
    return () => window.removeEventListener('google', on)
  }, [])
  return g
}

const ERRORS: Record<string, string> = {
  access_denied: 'Google sign in was cancelled',
  state: 'Sign in didn’t come back right, try again',
}

export default function GoogleCard({ Row, flash }: { Row: (p: { label: ReactNode; sub?: ReactNode; children?: ReactNode; onClick?: () => void; danger?: boolean }) => ReactNode; flash: (m: string) => void }) {
  const g = useGoogle()
  const [params, setParams] = useSearchParams()
  const [setup, setSetup] = useState(false)
  const [orders, setOrders] = useState(params.get('orders') === '1')
  const [id, setId] = useState(g?.clientId ?? '')
  const live = signedIn()

  // back from Google
  useEffect(() => {
    const err = sessionStorage.getItem('google-error')
    sessionStorage.removeItem('google-error')
    if (err) flash(ERRORS[err] ?? `Google said: ${err.replace(/_/g, ' ')}`)
    if (sessionStorage.getItem('google-back')) {
      sessionStorage.removeItem('google-back')
      if (!getGoogle()?.email) loadEmail().then((e) => flash(`Connected ${e}`), (e) => flash((e as Error).message))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const closeOrders = () => {
    setOrders(false)
    if (params.has('orders')) {
      params.delete('orders')
      setParams(params, { replace: true })
    }
  }

  const copy = async (t: string) => {
    await navigator.clipboard.writeText(t).catch(() => {})
    flash('Copied')
  }

  return (
    <>
      <div className={sst.group}>
        {!g?.email ? (
          <Row label="Gmail and Google Calendar" sub="Log takeout from your receipts, and the coach sees your day" onClick={() => (g?.clientId ? signIn('/settings') : setSetup(true))}>
            <span className={sst.icon}>
              <Mail size={15} />
            </span>
          </Row>
        ) : (
          <>
            <Row label={g.email} sub={live ? 'Connected' : 'Signed out after an hour, tap to sign in again'} onClick={live ? undefined : () => signIn('/settings')}>
              <span className={cx(sst.icon, live && sst.iconOn)}>
                <Mail size={15} />
              </span>
            </Row>
            <Row label="Food orders from Gmail" sub="Uber Eats, DoorDash, Deliveroo, Starbucks and more" onClick={() => setOrders(true)} />
            <Row label="Calendar for the coach" sub={live ? 'Today and tomorrow go into coach chats' : 'Works while signed in'}>
              <CalendarDays size={17} className={st.calIcon} />
            </Row>
            <Row
              label="Disconnect Google"
              danger
              onClick={async () => {
                await disconnectGoogle()
                flash('Google disconnected')
              }}
            />
          </>
        )}
        {g?.clientId && !g.email && <Row label="Change client ID" onClick={() => setSetup(true)} />}
      </div>
      <p className={sst.foot}>Read only. Sign in goes straight from this phone to Google with your own app key, and emails are only sent to the AI you picked.</p>

      <Sheet open={setup} onClose={() => setSetup(false)} title="Connect Google">
        <p className={st.lead}>Google needs an app key for Gmail. You make your own in about 5 minutes, it’s free and only you can use it.</p>
        <ol className={st.howto}>
          <li>
            Open <b>console.cloud.google.com</b> and make a new project, any name.
          </li>
          <li>
            In <b>APIs and services</b>, then <b>Library</b>, turn on <b>Gmail API</b> and <b>Google Calendar API</b>.
          </li>
          <li>
            Open <b>Google Auth Platform</b> (or OAuth consent screen). Pick <b>External</b>, name it FitApp, add your email. Under <b>Audience</b>, add your own Gmail as a test user.
          </li>
          <li>
            Go to <b>Clients</b>, <b>Create client</b>, type <b>Web application</b>. Add this under Authorized JavaScript origins:
            <button type="button" className={st.copyRow} onClick={() => copy(location.origin)}>
              <code>{location.origin}</code>
              <Copy size={14} />
            </button>
            And this under Authorized redirect URIs:
            <button type="button" className={st.copyRow} onClick={() => copy(redirectUri())}>
              <code>{redirectUri()}</code>
              <Copy size={14} />
            </button>
          </li>
          <li>Copy the Client ID it shows and paste it here.</li>
        </ol>
        <input className={st.input} placeholder="1234…apps.googleusercontent.com" value={id} onChange={(e) => setId(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        <Button
          block
          disabled={!/\.apps\.googleusercontent\.com\s*$/.test(id)}
          onClick={() => {
            saveClientId(id)
            signIn('/settings')
          }}
        >
          Save and sign in with Google
        </Button>
        <p className={st.note}>Google will say it hasn’t verified the app. That’s normal for your own app: tap Continue. A client ID isn’t a password, it only works with the address above.</p>
      </Sheet>

      <OrdersSheet open={orders} onClose={closeOrders} back="/settings?orders=1" autoScan={params.get('orders') === '1'} />
    </>
  )
}
