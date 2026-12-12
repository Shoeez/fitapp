import { useEffect } from 'react'
import { autoSnapshot } from '../lib/backup'
import { checkMilestones } from '../lib/milestones'
import Celebrations from '../components/Celebrations'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import TabBar from './TabBar'
import UpdateToast from './UpdateToast'
import ErrorBoundary from './ErrorBoundary'
import TodayPage from '../features/today/TodayPage'
import TrainPage from '../features/train/TrainPage'
import LibraryPage from '../features/train/LibraryPage'
import ExercisePage from '../features/train/ExercisePage'
import RoutineEditor from '../features/train/RoutineEditor'
import WorkoutPage from '../features/train/WorkoutPage'
import ProgressPage from '../features/progress/ProgressPage'
import SessionPage from '../features/progress/SessionPage'
import SettingsPage from '../features/settings/SettingsPage'
import UpdatesPage from '../features/settings/UpdatesPage'
import FoodPage from '../features/food/FoodPage'
import CoachPage from '../features/coach/CoachPage'
import Onboarding from '../features/onboarding/Onboarding'
import { useProfile } from '../lib/profile'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { dayKey } from '../lib/date'
import { syncStatus } from '../lib/push'
import { pullHealth } from '../lib/health'

// any log today resends what is done, so reminders skip it
function StatusSync() {
  const sig = useLiveQuery(async () => {
    const d = dayKey()
    const [f, w, wt, s] = await Promise.all([db.food.where('date').equals(d).count(), db.water.get(d), db.weights.where('date').equals(d).count(), db.sessions.where('status').equals('done').count()])
    return `${d}|${f}|${w?.ml ?? 0}|${wt}|${s}`
  }, [])
  useEffect(() => {
    if (sig) syncStatus()
  }, [sig])
  return null
}

function AutoBackup() {
  useEffect(() => {
    const run = () => {
      autoSnapshot().catch(() => {})
      // numbers the Health Shortcut sent in the background
      pullHealth()
    }
    const t = setTimeout(run, 3000)
    const vis = () => document.visibilityState === 'visible' && run()
    document.addEventListener('visibilitychange', vis)
    return () => {
      clearTimeout(t)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [])
  return null
}

// a dot on the home screen icon until something is logged today
function AppBadge() {
  const n = useLiveQuery(() => db.food.where('date').equals(dayKey()).count(), [])
  // anything logged can earn a milestone, check after each change settles
  const sig = useLiveQuery(async () => `${await db.food.count()}-${await db.weights.count()}-${await db.sessions.where('status').equals('done').count()}-${(await db.water.get(dayKey()))?.ml ?? 0}`, [])
  useEffect(() => {
    if (!sig) return
    const t = setTimeout(() => checkMilestones().catch(() => {}), 900)
    return () => clearTimeout(t)
  }, [sig])
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    if (n === undefined || !nav.setAppBadge) return
    if (n > 0) nav.clearAppBadge?.().catch(() => {})
    else nav.setAppBadge(1).catch(() => {})
  }, [n])
  return null
}

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

const HIDE_TABS = [/^\/workout/, /^\/train\/routine/, /^\/welcome/, /^\/coach/]

function Shell() {
  const { pathname } = useLocation()
  const showTabs = !HIDE_TABS.some((r) => r.test(pathname))
  const profile = useProfile()
  if (profile === undefined) return null
  if (profile === null && pathname !== '/welcome') return <Navigate to="/welcome" replace />
  return (
    <>
      <ScrollTop />
      <StatusSync />
      <AutoBackup />
      <AppBadge />
      <Celebrations />
      <ErrorBoundary key={pathname}>
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/welcome" element={<Onboarding />} />
          <Route path="/food" element={<FoodPage />} />
          <Route path="/train" element={<TrainPage />} />
          <Route path="/train/library" element={<LibraryPage />} />
          <Route path="/train/exercise/:id" element={<ExercisePage />} />
          <Route path="/train/routine/:id" element={<RoutineEditor />} />
          <Route path="/workout" element={<WorkoutPage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/progress/session/:id" element={<SessionPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/updates" element={<UpdatesPage />} />
          <Route path="/coach" element={<CoachPage />} />
          <Route path="*" element={<TodayPage />} />
        </Routes>
      </ErrorBoundary>
      {showTabs && <TabBar />}
      <UpdateToast />
    </>
  )
}

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  )
}
