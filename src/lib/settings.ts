import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { DEFAULT_SETTINGS, type Settings } from '../db/types'

export const loadSettings = async (): Promise<Settings> => {
  const row = await db.kv.get('settings')
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) }
}

export const saveSettings = async (patch: Partial<Settings>) => {
  const cur = await loadSettings()
  await db.kv.put({ key: 'settings', value: { ...cur, ...patch } })
}

export const useSettings = () => {
  const row = useLiveQuery(() => db.kv.get('settings'), [])
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) }
}
