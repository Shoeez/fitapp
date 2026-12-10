import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDown, ArrowUp, Camera, Plus, Ruler, Trash2, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { db, uid } from '../../db/db'
import type { Photo, Profile } from '../../db/types'
import { MEASURES, adaptiveBurn, measureSummary, navyBodyFat, shrinkPhoto } from '../../lib/body'
import { targets } from '../../lib/plan'
import { saveProfile } from '../../lib/profile'
import type { TrendPoint } from '../../lib/trend'
import { dayKey, fmtDate } from '../../lib/date'
import { fmtNumber } from '../../lib/stats'
import { Num } from '../../components/motion'
import MeasureSheet from '../../components/MeasureSheet'
import { Section, ui, cx } from '../../components/ui'
import st from './Progress.module.css'

const r1 = (n: number) => Math.round(n * 10) / 10

export function MeasureCard({ profile }: { profile: Profile }) {
  const list = useLiveQuery(() => db.measures.orderBy('at').toArray(), [])
  const [open, setOpen] = useState(false)
  const sum = useMemo(() => measureSummary(list ?? []), [list])
  const last = useMemo(() => Object.fromEntries(MEASURES.map((m) => [m.id, sum[m.id]?.last])), [sum])
  const bf = navyBodyFat(profile.sex, profile.heightCm, sum.waist?.last, sum.neck?.last, sum.hips?.last)
  const bfFirst = navyBodyFat(profile.sex, profile.heightCm, sum.waist?.first, sum.neck?.first, sum.hips?.first)
  const waist = sum.waist
  const waistDelta = waist ? r1(waist.last - waist.first) : 0
  const any = MEASURES.some((m) => sum[m.id])
  return (
    <Section title="Measurements">
      <div className={cx(ui.card, st.measure)}>
        {!any ? (
          <div className={st.measureEmpty}>
            <span className={st.nextIcon}>
              <Ruler size={20} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className={st.nextTitle}>Track your waist</div>
              <div className={ui.rowSub}>The scale stalls, the tape often keeps moving. Takes a minute.</div>
            </div>
          </div>
        ) : (
          <>
            <div className={st.measureTop}>
              <div>
                <div className={st.kicker}>Waist</div>
                <div className={st.trendNum}>
                  {waist ? <Num value={waist.last} format={(n) => n.toFixed(1)} /> : '—'}
                  <span>cm</span>
                </div>
                {waist && waistDelta !== 0 && (
                  <span className={st.delta} data-bad={waistDelta > 0 || undefined}>
                    {waistDelta < 0 ? <ArrowDown size={12} strokeWidth={2.4} /> : <ArrowUp size={12} strokeWidth={2.4} />}
                    {Math.abs(waistDelta)} cm since you started
                  </span>
                )}
              </div>
              {bf !== null && (
                <div className={st.bf}>
                  <div className={st.kicker}>Body fat</div>
                  <div className={st.bfNum}>
                    <Num value={bf} format={(n) => n.toFixed(1)} />
                    <span>%</span>
                  </div>
                  {bfFirst !== null && Math.abs(bf - bfFirst) >= 0.1 && (
                    <span className={st.deltaFlat}>
                      {bf < bfFirst ? '−' : '+'}
                      {Math.abs(r1(bf - bfFirst))} pts
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className={st.measureGrid}>
              {MEASURES.filter((m) => m.id !== 'waist').map((m) => {
                const v = sum[m.id]
                const d = v ? r1(v.last - v.first) : 0
                return (
                  <div key={m.id} className={st.measureCell}>
                    <span>{m.label}</span>
                    <b className="num">{v ? v.last.toFixed(1) : '—'}</b>
                    {v && d !== 0 && <i data-bad={d > 0 || undefined}>{d > 0 ? '+' : '−'}{Math.abs(d)}</i>}
                  </div>
                )
              })}
            </div>
            {bf === null && (
              <p className={st.measureNote}>Add {profile.sex === 'female' ? 'waist, neck and hips' : 'waist and neck'} for a body fat estimate.</p>
            )}
          </>
        )}
        <motion.button type="button" className={st.measureBtn} whileTap={{ scale: 0.96 }} onClick={() => setOpen(true)}>
          <Plus size={16} strokeWidth={2.4} /> {any ? 'Update measurements' : 'Add measurements'}
        </motion.button>
      </div>
      <MeasureSheet open={open} onClose={() => setOpen(false)} last={last} />
    </Section>
  )
}

export function BurnCard({ profile, trend, current }: { profile: Profile; trend: TrendPoint[]; current: number }) {
  const food = useLiveQuery(() => db.food.where('at').above(Date.now() - 23 * 864e5).toArray(), [])
  const est = useMemo(() => (food ? adaptiveBurn(food, trend) : null), [food, trend])
  if (!est) return null
  const formula = Math.round(targets({ ...profile, tdeeOverride: undefined }, current).tdee / 10) * 10
  const using = profile.tdeeOverride != null
  const gap = est.kcal !== null ? est.kcal - formula : 0
  return (
    <div className={cx(ui.card, st.burn)}>
      <div className={st.kicker}>Your real burn</div>
      {est.kcal === null ? (
        <>
          <div className={st.trendNum}>
            <span className={st.burnWait}>Learning</span>
          </div>
          <p className={st.trendSentence}>
            We compare what you eat with how your trend weight moves to find what your body actually burns. {Math.max(0, est.needed - est.logged)} more logged
            days to go.
          </p>
          <div className={st.burnTrack}>
            <motion.i initial={{ width: 0 }} animate={{ width: `${Math.min(100, (est.logged / est.needed) * 100)}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
          </div>
        </>
      ) : (
        <>
          <div className={st.trendNum}>
            <Num value={est.kcal} format={(n) => fmtNumber(Math.round(n))} />
            <span>kcal a day</span>
          </div>
          <p className={st.trendSentence}>
            {Math.abs(gap) < 120
              ? `Right in line with your plan's estimate of ${fmtNumber(formula)}. Your targets fit you.`
              : gap > 0
                ? `About ${fmtNumber(Math.abs(gap))} more than the formula guessed. You can eat a little more and keep the pace.`
                : `About ${fmtNumber(Math.abs(gap))} less than the formula guessed.`}
          </p>
          <div className={st.burnBars}>
            {[
              { label: 'Formula', v: formula },
              { label: 'From your data', v: est.kcal },
              { label: 'You eat', v: est.intake ?? 0 },
            ].map((b, i) => (
              <div key={b.label} className={st.burnRow}>
                <span>{b.label}</span>
                <div>
                  <motion.i
                    data-k={i}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, (b.v / Math.max(formula, est.kcal, est.intake ?? 0)) * 100)}%` }}
                    transition={{ type: 'spring', stiffness: 120, damping: 20, delay: 0.1 * i }}
                  />
                </div>
                <b className="num">{fmtNumber(b.v)}</b>
              </div>
            ))}
          </div>
          <p className={st.measureNote}>Based on {est.logged} logged days in the last 3 weeks.</p>
          {(using || Math.abs(gap) >= 120) && (
            <button
              type="button"
              className={st.burnUse}
              data-on={using || undefined}
              onClick={() => saveProfile({ ...profile, tdeeOverride: using ? undefined : Math.round(est.kcal! / 10) * 10 })}
            >
              {using ? `Using your real burn, ${fmtNumber(profile.tdeeOverride!)}. Switch back to the formula` : `Set my targets from my real burn`}
            </button>
          )}
        </>
      )}
    </div>
  )
}

function usePhotoUrls(list: Photo[] | undefined) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!list) return
    const m = Object.fromEntries(list.map((p) => [p.id, URL.createObjectURL(p.blob)]))
    setUrls(m)
    return () => Object.values(m).forEach((u) => URL.revokeObjectURL(u))
  }, [list])
  return urls
}

export function PhotoCard({ current }: { current: number }) {
  const list = useLiveQuery(() => db.photos.orderBy('at').toArray(), [])
  const urls = usePhotoUrls(list)
  const input = useRef<HTMLInputElement>(null)
  const [view, setView] = useState<Photo | null>(null)
  const [busy, setBusy] = useState(false)
  const add = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try {
      const blob = await shrinkPhoto(f)
      await db.photos.add({ id: uid(), date: dayKey(), at: Date.now(), blob, lbs: current })
    } finally {
      setBusy(false)
    }
  }
  const first = list?.[0]
  const last = list && list.length > 1 ? list[list.length - 1] : undefined
  return (
    <Section title="Progress photos">
      <div className={cx(ui.card, st.photos)}>
        {first && last ? (
          <div className={st.compare}>
            {[first, last].map((p, i) => (
              <button key={p.id} type="button" className={st.compareImg} onClick={() => setView(p)}>
                <img src={urls[p.id]} alt="" />
                <span>
                  <b>{i ? 'Now' : 'Day one'}</b>
                  {fmtDate(p.at, { month: 'short', day: 'numeric' })}
                  {p.lbs ? ` · ${r1(p.lbs)} lbs` : ''}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className={st.trendSentence} style={{ marginTop: 0 }}>
            Same spot, same light, once a week. Side by side they show what the scale can’t. Photos never leave this phone.
          </p>
        )}
        <div className={st.strip}>
          <motion.button type="button" className={st.addPhoto} whileTap={{ scale: 0.94 }} onClick={() => input.current?.click()} disabled={busy} aria-label="Add photo">
            <Camera size={20} />
          </motion.button>
          <AnimatePresence initial={false}>
            {[...(list ?? [])].reverse().map((p) => (
              <motion.button
                key={p.id}
                type="button"
                layout
                className={st.thumb}
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.7 }}
                transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                onClick={() => setView(p)}
              >
                <img src={urls[p.id]} alt="" />
              </motion.button>
            ))}
          </AnimatePresence>
        </div>
        <input ref={input} type="file" accept="image/*" capture="user" hidden onChange={(e) => (add(e.target.files?.[0]), (e.target.value = ''))} />
      </div>
      {createPortal(
        <AnimatePresence>
          {view && (
            <motion.div className={st.viewer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setView(null)}>
              <motion.img src={urls[view.id]} alt="" initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }} />
              <div className={st.viewerBar} onClick={(e) => e.stopPropagation()}>
                <span>
                  {fmtDate(view.at, { month: 'long', day: 'numeric' })}
                  {view.lbs ? ` · ${r1(view.lbs)} lbs` : ''}
                </span>
                <button
                  type="button"
                  aria-label="Delete photo"
                  onClick={async () => {
                    await db.photos.delete(view.id)
                    setView(null)
                  }}
                >
                  <Trash2 size={18} />
                </button>
                <button type="button" aria-label="Close" onClick={() => setView(null)}>
                  <X size={20} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </Section>
  )
}
