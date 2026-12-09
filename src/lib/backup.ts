import { db, uid } from '../db/db'
import { saveSettings } from './settings'

const VERSION = 2

export const exportData = async () => {
  const [routines, sessions, water, weights, kv, food, measures] = await Promise.all([
    db.routines.toArray(),
    db.sessions.toArray(),
    db.water.toArray(),
    db.weights.toArray(),
    db.kv.filter((k) => k.key !== 'ai').toArray(),
    db.food.toArray(),
    db.measures.toArray(),
  ])
  // photos stay on the phone, they would make the file huge
  // the AI key never leaves the phone
  return { app: 'fitapp', version: VERSION, exportedAt: new Date().toISOString(), routines, sessions, water, weights, kv, food, measures }
}

export const shareBackup = async () => {
  const data = await exportData()
  const name = `fitapp-backup-${data.exportedAt.slice(0, 10)}.json`
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'FitApp backup' })
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
      throw e
    }
  } else {
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  await saveSettings({ lastBackupAt: Date.now() })
  return true
}

export const importBackup = async (file: File | string) => {
  const data = JSON.parse(typeof file === 'string' ? file : await file.text())
  if (data?.app !== 'fitapp' || !Array.isArray(data.routines)) throw new Error('This file is not a FitApp backup')
  await db.transaction('rw', [db.routines, db.sessions, db.water, db.weights, db.kv, db.food, db.measures], async () => {
    const ai = await db.kv.get('ai')
    await Promise.all([db.routines.clear(), db.sessions.clear(), db.water.clear(), db.weights.clear(), db.kv.clear(), db.food.clear(), db.measures.clear()])
    if (ai) await db.kv.put(ai)
    await db.food.bulkPut(data.food ?? [])
    await db.measures.bulkPut(data.measures ?? [])
    await db.routines.bulkPut(data.routines)
    await db.sessions.bulkPut(data.sessions ?? [])
    await db.water.bulkPut(data.water ?? [])
    await db.weights.bulkPut(data.weights ?? [])
    await db.kv.bulkPut(data.kv ?? [])
  })
}

export const storageStatus = async () => {
  if (!navigator.storage?.persisted) return { persisted: null as boolean | null }
  return { persisted: await navigator.storage.persisted() }
}

export const requestPersist = async () => {
  if (!navigator.storage?.persist) return false
  return navigator.storage.persist()
}

const WEEK = 7 * 864e5
// unkept weekly copies past this many get dropped
const KEEP_AUTO = 4

export const takeSnapshot = async (auto = false) => {
  const data = await exportData()
  const json = JSON.stringify(data)
  await db.snapshots.add({
    id: uid(),
    at: Date.now(),
    kept: false,
    auto,
    size: json.length,
    counts: { food: data.food.length, weights: data.weights.length, sessions: data.sessions.length },
    data: json,
  })
  const loose = (await db.snapshots.orderBy('at').reverse().toArray()).filter((s) => !s.kept)
  await db.snapshots.bulkDelete(loose.slice(KEEP_AUTO).map((s) => s.id))
}

export const autoSnapshot = async () => {
  const last = await db.snapshots.orderBy('at').last()
  if (last && Date.now() - last.at < WEEK) return
  // nothing worth saving before onboarding
  if (!(await db.kv.get('profile'))) return
  await takeSnapshot(true)
  requestPersist().catch(() => {})
}

export const shareSnapshot = async (id: string) => {
  const s = await db.snapshots.get(id)
  if (!s) return false
  const name = `fitapp-backup-${new Date(s.at).toISOString().slice(0, 10)}.json`
  const file = new File([s.data], name, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'FitApp backup' })
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
      throw e
    }
  } else {
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return true
}

export const restoreSnapshot = async (id: string) => {
  const s = await db.snapshots.get(id)
  if (!s) throw new Error('That backup is gone')
  // safety copy so a restore can be undone
  await takeSnapshot(false)
  await importBackup(s.data)
}
