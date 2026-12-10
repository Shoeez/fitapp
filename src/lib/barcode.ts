import type { Food } from '../data/foods'

type Detect = (src: ImageData) => Promise<string | null>

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']

// native BarcodeDetector where it exists, bundled zxing everywhere else (iOS Safari)
export const makeDetector = async (): Promise<Detect> => {
  const BD = (window as unknown as { BarcodeDetector?: new (o: object) => { detect: (s: ImageData) => Promise<{ rawValue: string }[]> } }).BarcodeDetector
  if (BD) {
    try {
      const d = new BD({ formats: FORMATS })
      return async (img) => (await d.detect(img))[0]?.rawValue ?? null
    } catch {
      // fall through to zxing
    }
  }
  const [{ prepareZXingModule, readBarcodes }, { default: wasm }] = await Promise.all([
    import('zxing-wasm/reader'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  prepareZXingModule({ overrides: { locateFile: (p: string, prefix: string) => (p.endsWith('.wasm') ? wasm : prefix + p) }, fireImmediately: true })
  return async (img) => {
    const r = await readBarcodes(img, { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 })
    return r.find((x) => x.isValid)?.text ?? null
  }
}

// one product from Open Food Facts by its barcode
export const lookupBarcode = async (code: string, signal?: AbortSignal): Promise<Food | null> => {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}?fields=product_name,brands,nutriments,serving_size`, { signal })
  if (res.status === 404) return null
  if (!res.ok) throw new Error('Lookup failed')
  const data = await res.json()
  const p = data.product
  if (!p) return null
  const n = p.nutriments ?? {}
  const name = [p.product_name, p.brands?.split(',')[0]].filter((x, i, a) => x && !(i && a[0]?.toLowerCase().includes(String(x).toLowerCase()))).join(' · ') || `Barcode ${code}`
  const hasServing = n['energy-kcal_serving'] != null && p.serving_size
  const k = hasServing ? n['energy-kcal_serving'] : n['energy-kcal_100g']
  if (k == null) return null
  const g = (key: string) => Math.round(((hasServing ? n[`${key}_serving`] : n[`${key}_100g`]) ?? 0) * 10) / 10
  return { name, serving: hasServing ? String(p.serving_size) : '100 g', kcal: Math.round(k), protein: g('proteins'), carbs: g('carbohydrates'), fat: g('fat'), group: 'Packaged' }
}

// bottle size from Open Food Facts, in ml
export const lookupVolume = async (code: string, signal?: AbortSignal): Promise<{ name: string; ml: number } | null> => {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}?fields=product_name,brands,quantity,product_quantity,product_quantity_unit`, { signal })
  if (!res.ok) return null
  const p = (await res.json()).product
  if (!p) return null
  const name = p.product_name || p.brands || 'Bottle'
  const unit = String(p.product_quantity_unit ?? '').toLowerCase()
  if (p.product_quantity && (unit === 'ml' || unit === '')) return { name, ml: Math.round(Number(p.product_quantity)) }
  const m = String(p.quantity ?? '').toLowerCase().replace(',', '.').match(/(\d+(?:\.\d+)?)\s*(ml|cl|l|fl\.?\s*oz)/)
  if (!m) return null
  const n = Number(m[1])
  const ml = m[2] === 'l' ? n * 1000 : m[2] === 'cl' ? n * 10 : m[2].startsWith('fl') ? n * 29.57 : n
  return { name, ml: Math.round(ml) }
}
