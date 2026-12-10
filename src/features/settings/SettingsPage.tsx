import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ChevronLeft, ChevronRight, FileDown, FileUp, Pin, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import { BarHeader, Button, IconButton, Page, Section, Sheet, Stepper, ui, cx } from '../../components/ui'
import { db, type Snapshot } from '../../db/db'
import { saveSettings, useSettings } from '../../lib/settings'
import { importBackup, requestPersist, restoreSnapshot, shareBackup, shareSnapshot, storageStatus, takeSnapshot } from '../../lib/backup'
import { fmtDate, relativeDay } from '../../lib/date'
import { fmtNumber } from '../../lib/stats'
import { isStandalone } from '../../lib/platform'
import { saveProfile, useTargets } from '../../lib/profile'
import RemindersCard from './RemindersCard'
import AiConnect from '../../components/AiConnect'
import { PROVIDERS, saveAi, useAi } from '../../lib/ai'
import st from './Settings.module.css'

const Row = ({ label, sub, children, onClick, danger }: { label: ReactNode; sub?: ReactNode; children?: ReactNode; onClick?: () => void; danger?: boolean }) => {
  const inner = (
    <>
      <div className={st.rowText}>
        <div className={cx(st.label, danger && st.danger)}>{label}</div>
        {sub && <div className={st.sub}>{sub}</div>}
      </div>
      {children}
      {onClick && !danger && <ChevronRight size={17} className={st.chev} />}
    </>
  )
  return onClick ? (
    <button type="button" className={cx(st.row, st.press)} onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className={st.row}>{inner}</div>
  )
}

const kb = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)

export default function SettingsPage() {
  const nav = useNavigate()
  const s = useSettings()
  const ai = useAi()
  const snaps = useLiveQuery(() => db.snapshots.orderBy('at').reverse().toArray(), [])
  const { profile, weight, t } = useTargets()
  const [name, setName] = useState<string | null>(null)
  const [height, setHeight] = useState<string | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [confirm, setConfirm] = useState<'restore' | 'delete' | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    storageStatus().then((r) => setPersisted(r.persisted))
  }, [])

  const flash = (m: string) => {
    setMsg(m)
    setTimeout(() => setMsg(null), 2600)
  }

  const provider = ai && PROVIDERS.find((p) => p.id === ai.provider)
  const model = ai && (provider?.models.find((m) => m.id === ai.model)?.label.split(',')[0] ?? ai.model)
  const closeSnap = () => {
    setSnap(null)
    setConfirm(null)
  }

  return (
    <Page tone="graphite" push>
      <BarHeader
        left={
          <IconButton aria-label="Back" onClick={() => nav(-1)}>
            <ChevronLeft size={22} />
          </IconButton>
        }
        title="Settings"
      />

      <div className={st.me}>
        <div className={st.avatar}>{(s.name || '?')[0].toUpperCase()}</div>
        <div className={st.meText}>
          <input
            className={st.nameInput}
            value={name ?? s.name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name !== null && saveSettings({ name: name.trim() }).then(() => setName(null))}
            placeholder="Your name"
            maxLength={24}
            autoComplete="given-name"
            aria-label="First name"
          />
          {profile && (
            <div className={st.sub}>
              {profile.age} · {weight} lb · goal {profile.goalWeightLbs} lb
            </div>
          )}
        </div>
      </div>

      {profile && t && (
        <Section title="Plan">
          <div className={st.group}>
            <Row label="Calories">
              <span className={cx(st.value, 'num')}>{fmtNumber(t.kcal)} kcal</span>
            </Row>
            <Row label="Protein">
              <span className={cx(st.value, 'num')}>{t.protein} g</span>
            </Row>
            <Row label="Pace">
              <span className={st.value}>{profile.paceLbs} lb a week</span>
            </Row>
            <Row label="Height">
              <input
                className={st.inlineInput}
                inputMode="numeric"
                value={height ?? (s.heightCm ?? '').toString()}
                onChange={(e) => setHeight(e.target.value.replace(/\D/g, ''))}
                onBlur={() => {
                  if (height === null) return
                  const n = Number(height)
                  const ok = n >= 100 && n <= 250
                  if (ok && profile) saveProfile({ ...profile, heightCm: n })
                  saveSettings({ heightCm: ok ? n : null }).then(() => setHeight(null))
                }}
                aria-label="Height in cm"
              />
              <span className={st.value}>cm</span>
            </Row>
            <Row label="Redo setup" sub="Change your goal, activity or equipment" onClick={() => nav('/welcome')} />
          </div>
          <p className={st.foot}>Calories and protein update on their own as you log your weight.</p>
        </Section>
      )}

      <Section title="Daily goals">
        <div className={st.group}>
          <Row label="Workouts a week">
            <Stepper value={s.weeklyGoal} min={1} max={7} onChange={(v) => saveSettings({ weeklyGoal: v })} />
          </Row>
          <Row label="Water">
            <Stepper
              value={s.waterGoalMl}
              min={1000}
              max={5000}
              step={250}
              onChange={(v) => saveSettings({ waterGoalMl: v })}
              format={(v) => (v / 1000).toFixed(v % 1000 ? 2 : 0) + 'L'}
            />
          </Row>
          <Row label="Glass size" sub="Each tap on the water card">
            <Stepper value={s.glassMl} min={100} max={1000} step={50} onChange={(v) => saveSettings({ glassMl: v })} format={(v) => `${v}`} />
          </Row>
        </div>
      </Section>

      <Section title="AI">
        <div className={st.group}>
          <Row label={ai ? `${provider?.name ?? ai.provider}` : 'Connect an AI'} sub={ai ? model : 'For photo logging and the coach'} onClick={() => setAiOpen(true)}>
            <span className={cx(st.icon, ai && st.iconOn)}>
              <Sparkles size={15} />
            </span>
          </Row>
          {ai && (
            <Row
              label="Remove key"
              danger
              onClick={async () => {
                await saveAi(null)
                flash('Key removed')
              }}
            />
          )}
        </div>
        <p className={st.foot}>Your key stays on this phone and is only sent to the company you pick.</p>
        <AiConnect open={aiOpen} onClose={() => setAiOpen(false)} />
      </Section>

      <Section title="Reminders">
        <RemindersCard waterGoalMl={s.waterGoalMl} flash={flash} />
      </Section>

      <Section title="Backups">
        <div className={st.group}>
          {snaps?.length ? (
            snaps.map((b) => (
              <Row
                key={b.id}
                label={
                  <>
                    {relativeDay(b.at)}, {fmtDate(b.at, { hour: 'numeric', minute: '2-digit' })}
                    {b.kept && <Pin size={13} className={st.pin} aria-label="Kept" />}
                  </>
                }
                sub={`${b.auto ? 'Weekly' : 'Manual'} · ${b.counts.food} foods, ${b.counts.weights} weigh-ins · ${kb(b.size)}`}
                onClick={() => setSnap(b)}
              />
            ))
          ) : (
            <Row label="No backups yet" sub="The first one is made automatically this week" />
          )}
          <Row
            label="Back up now"
            onClick={async () => {
              await takeSnapshot(false)
              flash('Backup saved')
            }}
          />
        </div>
        <p className={st.foot}>
          A copy is saved on this phone every week. The last 4 are kept unless you pin one. Deleting the app deletes these too, so save one to Files or iCloud Drive now and then.
        </p>

        <div className={st.group} style={{ marginTop: 14 }}>
          <Row
            label="Save a copy to Files"
            sub={s.lastBackupAt ? `Last saved ${relativeDay(s.lastBackupAt).toLowerCase()}` : 'Never saved off this phone'}
            onClick={async () => {
              try {
                if (await shareBackup()) flash('Saved')
              } catch {
                flash('Couldn’t save it')
              }
            }}
          >
            <span className={st.icon}>
              <FileDown size={15} />
            </span>
          </Row>
          <Row label="Restore from a file" onClick={() => fileRef.current?.click()}>
            <span className={st.icon}>
              <FileUp size={15} />
            </span>
          </Row>
          <Row label="Protect storage" sub="Asks the phone not to clear app data when space runs low">
            {persisted === null ? (
              <span className={st.value}>Not supported</span>
            ) : persisted ? (
              <span className={st.value}>On</span>
            ) : (
              <Button
                small
                variant="secondary"
                onClick={async () => {
                  const ok = await requestPersist()
                  setPersisted(ok)
                  flash(ok ? 'Storage protected' : isStandalone() ? 'The phone said no for now' : 'Open from your Home Screen first')
                }}
              >
                Turn on
              </Button>
            )}
          </Row>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) setPendingFile(f)
            e.target.value = ''
          }}
        />
      </Section>

      <p className={st.about}>
        FitApp {__APP_VERSION__}. Exercise images come from the public-domain Free Exercise DB. General fitness information, not medical advice.
      </p>

      <Sheet open={!!snap} onClose={closeSnap} title={snap ? fmtDate(snap.at, { weekday: 'long', month: 'long', day: 'numeric' }) : ''}>
        {snap && !confirm && (
          <div className={st.group}>
            <Row
              label={snap.kept ? 'Stop keeping' : 'Keep this one'}
              sub={snap.kept ? 'It can be cleared with the weekly ones' : 'It won’t be cleared with the weekly ones'}
              onClick={async () => {
                await db.snapshots.update(snap.id, { kept: !snap.kept })
                closeSnap()
              }}
            >
              <span className={st.icon}>
                <Pin size={15} />
              </span>
            </Row>
            <Row
              label="Save to Files"
              onClick={async () => {
                try {
                  if (await shareSnapshot(snap.id)) closeSnap()
                } catch {
                  flash('Couldn’t save it')
                }
              }}
            >
              <span className={st.icon}>
                <Archive size={15} />
              </span>
            </Row>
            <Row label="Restore this backup" onClick={() => setConfirm('restore')}>
              <span className={st.icon}>
                <RotateCcw size={15} />
              </span>
            </Row>
            <Row label="Delete" danger onClick={() => setConfirm('delete')}>
              <Trash2 size={16} className={st.danger} />
            </Row>
          </div>
        )}
        {snap && confirm === 'restore' && (
          <>
            <p className={ui.muted} style={{ marginBottom: 20 }}>
              Everything in the app goes back to how it was {relativeDay(snap.at).toLowerCase()}. A copy of what you have now is saved first, so you can undo this.
            </p>
            <Button
              block
              variant="accent"
              onClick={async () => {
                try {
                  await restoreSnapshot(snap.id)
                  flash('Restored')
                } catch (e) {
                  flash((e as Error).message || 'Restore failed')
                }
                closeSnap()
              }}
            >
              Restore
            </Button>
          </>
        )}
        {snap && confirm === 'delete' && (
          <>
            <p className={ui.muted} style={{ marginBottom: 20 }}>
              This backup will be gone from this phone.
            </p>
            <Button
              block
              variant="danger"
              onClick={async () => {
                await db.snapshots.delete(snap.id)
                flash('Deleted')
                closeSnap()
              }}
            >
              Delete backup
            </Button>
          </>
        )}
      </Sheet>

      <Sheet open={!!pendingFile} onClose={() => setPendingFile(null)} title="Restore backup?">
        <p className={ui.muted} style={{ marginBottom: 20 }}>
          This replaces everything in the app with {pendingFile?.name}.
        </p>
        <Button
          block
          variant="accent"
          onClick={async () => {
            try {
              await takeSnapshot(false)
              await importBackup(pendingFile!)
              flash('Backup restored')
            } catch (err) {
              flash((err as Error).message || 'Restore failed')
            }
            setPendingFile(null)
          }}
        >
          Replace and restore
        </Button>
      </Sheet>

      {msg && (
        <div className={ui.toast} role="status" style={{ paddingRight: 18 }}>
          {msg}
        </div>
      )}
    </Page>
  )
}
