import { db } from '../db/db'
import type { Food } from '../data/foods'

export const loadFavs = async (): Promise<Food[]> => ((await db.kv.get('favs'))?.value as Food[] | undefined) ?? []
export const isFav = (list: Food[], f: Food) => list.some((x) => x.name === f.name && x.serving === f.serving)
export const toggleFav = async (f: Food) => {
  const list = await loadFavs()
  const next = isFav(list, f) ? list.filter((x) => !(x.name === f.name && x.serving === f.serving)) : [{ ...f, group: 'Favorite' }, ...list]
  await db.kv.put({ key: 'favs', value: next })
  return next
}
