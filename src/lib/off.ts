import type { Food } from '../data/foods'

// Open Food Facts search for packaged foods, free and keyless
export const searchOpenFoodFacts = async (q: string, signal?: AbortSignal): Promise<Food[]> => {
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=product_name,brands,nutriments,serving_size,serving_quantity`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error('Search failed')
  const data = await res.json()
  const out: Food[] = []
  for (const p of data.products ?? []) {
    const n = p.nutriments ?? {}
    const name = [p.product_name, p.brands?.split(',')[0]].filter((x, i, a) => x && !(i && a[0]?.toLowerCase().includes(String(x).toLowerCase()))).join(' · ')
    if (!name) continue
    const hasServing = n['energy-kcal_serving'] != null && p.serving_size
    const k = hasServing ? n['energy-kcal_serving'] : n['energy-kcal_100g']
    if (k == null) continue
    const g = (key: string) => Math.round(((hasServing ? n[`${key}_serving`] : n[`${key}_100g`]) ?? 0) * 10) / 10
    out.push({
      name,
      serving: hasServing ? String(p.serving_size) : '100 g',
      kcal: Math.round(k),
      protein: g('proteins'),
      carbs: g('carbohydrates'),
      fat: g('fat'),
      group: 'Packaged',
    })
  }
  return out
}
