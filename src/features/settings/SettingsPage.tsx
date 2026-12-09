import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Download, HardDrive, Upload } from 'lucide-react'
import { BarHeader, Button, IconButton, Page, Section, Sheet, Stepper, ui } from '../../components/ui'
import { saveSettings, useSettings } from '../../lib/settings'
import { importBackup, requestPersist, shareBackup, storageStatus } from '../../lib/backup'
import { relativeDay } from '../../lib/date'
import { fmtNumber } from '../../lib/stats'
import { isStandalone } from '../../lib/platform'
import { saveProfile, useTargets } from '../../lib/profile'
import RemindersCard from './RemindersCard'
import AiConnect from '../../components/AiConnect'
import { PROVIDERS, saveAi, useAi } from '../../lib/ai'
import st from './Settings.module.css'

export default function SettingsPage() {
  const ai = useAi()
  const [aiOpen, setAiOpen] = useState(false)
  const nav = useNavigate()
  const s = useSettings()
  const { profile, weight, t } = useTargets()
  const [name, setName] = useState<string | null>(null)
  const [height, setHeight] = useState<string | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    storageStatus().then((r) => setPersisted(r.persisted))
  }, [])

  const flash = (m: string) => {
    setMsg(m)
    setTimeout(() => setMsg(null), 2600)
  }

  return (
    <Page tone="graphite">
      <BarHeader
        left={
          <IconButton aria-label="Back" onClick={() => nav(-1)}>
            <ChevronLeft size={22} />
          </IconButton>
        }
        title="Settings"
      />

      {profile && t && (
        <Section title="Your plan">
          <div className={ui.card}>
            <div className={st.kv} style={{ borderTop: 0 }}>
              <span className={ui.muted}>Daily calories</span>
              <span className="num">{fmtNumber(t.kcal)} kcal</span>
            </div>
            <div className={st.kv}>
              <span className={ui.muted}>Protein</span>
              <span className="num">{t.protein} g</span>
            </div>
            <div className={st.kv}>
              <span className={ui.muted}>Current to goal</span>
              <span className="num">
                {weight} → {profile.goalWeightLbs} lbs
              </span>
            </div>
            <div className={st.kv}>
              <span className={ui.muted}>Pace</span>
              <span>{profile.paceLbs} lb / week</span>
            </div>
            <p className={ui.rowSub} style={{ margin: '8px 0 14px' }}>
              Targets update automatically as you log your weight.
            </p>
            <Button variant="secondary" block onClick={() => nav('/welcome')}>
              Redo setup
            </Button>
          </div>
        </Section>
      )}

      <Section title="Profile">
        <div className={ui.card}>
          <label className={ui.field}>
            <span className={ui.fieldLabel}>First name</span>
            <input
              className={ui.input}
              value={name ?? s.name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => name !== null && saveSettings({ name: name.trim() }).then(() => setName(null))}
              placeholder="Used for greetings"
              maxLength={24}
              autoComplete="given-name"
            />
          </label>
          <label className={ui.field} style={{ marginBottom: 0 }}>
            <span className={ui.fieldLabel}>Height (cm)</span>
            <input
              className={ui.input}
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
              placeholder="e.g. 178"
            />
          </label>
        </div>
      </Section>

      <Section title="Goals">
        <div className={ui.list}>
          <div className={ui.row}>
            <div className={ui.rowMain}>
              <div className={ui.rowTitle}>Workouts per week</div>
              <div className={ui.rowSub}>Three is a solid start</div>
            </div>
            <Stepper value={s.weeklyGoal} min={1} max={7} onChange={(v) => saveSettings({ weeklyGoal: v })} />
          </div>
          <div className={ui.row}>
            <div className={ui.rowMain}>
              <div className={ui.rowTitle}>Daily water</div>
              <div className={ui.rowSub}>{fmtNumber(s.waterGoalMl)} ml</div>
            </div>
            <Stepper
              value={s.waterGoalMl}
              min={1000}
              max={5000}
              step={250}
              onChange={(v) => saveSettings({ waterGoalMl: v })}
              format={(v) => (v / 1000).toFixed(v % 1000 ? 2 : 0) + 'L'}
            />
          </div>
          <div className={ui.row}>
            <div className={ui.rowMain}>
              <div className={ui.rowTitle}>Glass size</div>
              <div className={ui.rowSub}>Each tap on the water card</div>
            </div>
            <Stepper value={s.glassMl} min={100} max={1000} step={50} onChange={(v) => saveSettings({ glassMl: v })} format={(v) => `${v}`} />
          </div>
        </div>
      </Section>

      <Section title="AI">
        <div className={ui.card}>
          <div className={st.kv}>
            <span className={ui.muted}>Connected</span>
            <span>{ai ? `${PROVIDERS.find((p) => p.id === ai.provider)?.name ?? ai.provider} · ${ai.model}` : 'Not connected'}</span>
          </div>
          <p className={ui.muted} style={{ fontSize: 'var(--fs-sm)', margin: '8px 0 14px' }}>
            Used for photo logging, food questions and the coach. Your key stays on this phone.
          </p>
          <div className={ui.stack}>
            <Button block variant={ai ? 'secondary' : undefined} onClick={() => setAiOpen(true)}>
              {ai ? 'Change key or model' : 'Connect an AI'}
            </Button>
            {ai && (
              <Button
                block
                variant="ghost"
                onClick={async () => {
                  await saveAi(null)
                  flash('Key removed')
                }}
              >
                Remove key
              </Button>
            )}
          </div>
        </div>
        <AiConnect open={aiOpen} onClose={() => setAiOpen(false)} />
      </Section>

      <Section title="Reminders">
        <RemindersCard waterGoalMl={s.waterGoalMl} flash={flash} />
      </Section>

      <Section title="Your data">
        <div className={ui.card}>
          <div className={st.note}>
            <HardDrive size={18} />
            <p>
              Everything is stored only on this device. If you turn on reminders, the reminder server gets your reminder times and which of them you’ve already done today, nothing
              else. Deleting the app from your Home Screen also deletes its data, so keep a backup in Files or iCloud Drive.
            </p>
          </div>
          <div className={st.kv}>
            <span className={ui.muted}>Last backup</span>
            <span>{s.lastBackupAt ? relativeDay(s.lastBackupAt) : 'Never'}</span>
          </div>
          <div className={st.kv}>
            <span className={ui.muted}>Protected storage</span>
            <span>
              {persisted === null ? 'Not supported' : persisted ? 'On' : 'Off'}
              {persisted === false && (
                <Button
                  small
                  variant="ghost"
                  onClick={async () => {
                    const ok = await requestPersist()
                    setPersisted(ok)
                    flash(ok ? 'Storage protected' : isStandalone() ? 'The system declined for now' : 'Open from your Home Screen first')
                  }}
                >
                  Turn on
                </Button>
              )}
            </span>
          </div>
          <div className={ui.stack} style={{ marginTop: 16 }}>
            <Button
              block
              onClick={async () => {
                try {
                  if (await shareBackup()) flash('Backup created')
                } catch {
                  flash('Backup failed')
                }
              }}
            >
              <Download size={18} /> Back up data
            </Button>
            <Button variant="secondary" block onClick={() => fileRef.current?.click()}>
              <Upload size={18} /> Restore from backup
            </Button>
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
          </div>
        </div>
      </Section>

      <Section title="About">
        <div className={ui.card}>
          <p className={ui.muted} style={{ fontSize: 'var(--fs-sm)' }}>
            FitApp {__APP_VERSION__}. Exercise images and instructions come from the public-domain Free Exercise DB project. This app gives general fitness information, not medical
            advice.
          </p>
        </div>
      </Section>

      <Sheet open={!!pendingFile} onClose={() => setPendingFile(null)} title="Restore backup?">
        <p className={ui.muted} style={{ marginBottom: 20 }}>
          This replaces everything currently in the app with the contents of {pendingFile?.name}.
        </p>
        <Button
          block
          variant="accent"
          onClick={async () => {
            try {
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
