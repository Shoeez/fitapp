import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Mail, RefreshCw, X } from 'lucide-react'
import { Button, Sheet, cx } from '../../components/ui'
import { db } from '../../db/db'
import type { MealType } from '../../db/types'
import { relativeDay } from '../../lib/date'
import { NeedSignIn, logOrder, scanOrders, signIn, skipOrder, type Order, type OrderStore } from '../../lib/google'
import { MEALS } from '../food/AddFoodSheet'
import st from './Connect.module.css'

const kcalOf = (o: Order) => Math.round(o.items.reduce((n, x) => n + x.kcal, 0))

function OrderCard({ o, logged }: { o: Order; logged: boolean }) {
  const [meal, setMeal] = useState<MealType>(o.meal)
  return (
    <motion.div layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginBottom: 0 }} className={cx(st.order, logged && st.orderDone)}>
      <div className={st.orderHead}>
        <div>
          <div className={st.place}>{o.place}</div>
          <div className={st.when}>
            {relativeDay(new Date(`${o.date}T12:00`).getTime())}
            {o.time && ` · ${o.time}`}
          </div>
        </div>
        <div className={st.kcal}>
          {kcalOf(o)}
          <span>kcal</span>
        </div>
        {!logged && (
          <button type="button" className={st.skip} aria-label="Not mine, hide it" onClick={() => skipOrder(o.id)}>
            <X size={15} />
          </button>
        )}
      </div>
      <ul className={st.items}>
        {o.items.map((x, i) => (
          <li key={i}>
            <span>{/^\d+$/.test(x.amount) ? (x.amount === '1' ? x.name : `${x.amount} × ${x.name}`) : x.amount ? `${x.name} (${x.amount})` : x.name}</span>
            <span>{Math.round(x.kcal)}</span>
          </li>
        ))}
      </ul>
      {logged ? (
        <div className={st.loggedTag}>
          <Check size={14} /> Logged
        </div>
      ) : (
        <div className={st.orderFoot}>
          <div className={st.meals}>
            {MEALS.map((m) => (
              <button key={m.id} type="button" className={cx(st.mealChip, meal === m.id && st.mealOn)} onClick={() => setMeal(m.id)}>
                {m.label}
              </button>
            ))}
          </div>
          <Button small onClick={() => logOrder(o, meal)}>
            Log
          </Button>
        </div>
      )}
    </motion.div>
  )
}

// food orders read from Gmail receipts, one tap to log
export default function OrdersSheet({ open, onClose, back, autoScan }: { open: boolean; onClose: () => void; back: string; autoScan?: boolean }) {
  const store = useLiveQuery(async () => ((await db.kv.get('gmailOrders'))?.value as OrderStore | undefined) ?? null, [])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const ran = useRef(false)

  const scan = async () => {
    setBusy(true)
    setMsg('')
    try {
      const r = await scanOrders()
      setMsg(r.found ? `Found ${r.found} new order${r.found === 1 ? '' : 's'}` : 'No new food orders in the last 2 weeks')
    } catch (e) {
      if (e instanceof NeedSignIn) return signIn(back)
      setMsg((e as Error).message)
    }
    setBusy(false)
  }

  useEffect(() => {
    if (open && autoScan && !ran.current) {
      ran.current = true
      scan()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, autoScan])

  const orders = store?.orders ?? []
  const logged = new Set(store?.logged ?? [])
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Orders from Gmail"
      action={
        <button type="button" className={cx(st.refresh, busy && st.spin)} onClick={scan} disabled={busy} aria-label="Check Gmail">
          <RefreshCw size={17} />
        </button>
      }
    >
      <p className={st.lead}>Delivery and restaurant receipts from your inbox, with calories worked out by your AI. Check the items, pick the meal, tap Log.</p>
      {busy && <div className={st.reading}>Reading your receipts…</div>}
      {msg && !busy && <div className={st.msg}>{msg}</div>}
      {!orders.length && !busy && (
        <div className={st.empty}>
          <Mail size={22} />
          <p>Nothing yet. Tap below to look through the last two weeks.</p>
          <Button block onClick={scan}>
            Check Gmail
          </Button>
        </div>
      )}
      <AnimatePresence initial={false}>
        {orders.map((o) => (
          <OrderCard key={o.id} o={o} logged={logged.has(o.id)} />
        ))}
      </AnimatePresence>
      {store?.at ? <p className={st.checked}>Last checked {relativeDay(store.at).toLowerCase()}. Only the email text goes to your AI, nothing is stored anywhere else.</p> : null}
    </Sheet>
  )
}
