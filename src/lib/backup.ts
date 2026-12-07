import { db } from '../db/db'
import { saveSettings } from './settings'

const VERSION = 2

export const exportData = async () => {
  const [routines, sessions, water, weights, kv, food, measures] = await Promise.all([
    db.routines.toArray(),
    db.sessions.toArray(),
    db.water.toArray(),
    db.weights.toArray(),
    db.kv.toArray(),
    db.food.toArray(),
    db.measures.toArray(),
  ])
  // photos stay on the phone, they would make the file huge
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

export const importBackup = async (file: File) => {
  const data = JSON.parse(await file.text())
  if (data?.app !== 'fitapp' || !Array.isArray(data.routines)) throw new Error('This file is not a FitApp backup')
  await db.transaction('rw', [db.routines, db.sessions, db.water, db.weights, db.kv, db.food, db.measures], async () => {
    await Promise.all([db.routines.clear(), db.sessions.clear(), db.water.clear(), db.weights.clear(), db.kv.clear(), db.food.clear(), db.measures.clear()])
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
