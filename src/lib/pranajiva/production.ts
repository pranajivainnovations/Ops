/**
 * Production planning — the arithmetic. No database here; production-data.ts loads the rows.
 *
 * Open orders and free samples become "products to make" (product × pack size × count). Products
 * with an internal recipe become raw materials: amount of product × (1 + process loss %) × recipe %.
 * Stock is subtracted to give what to buy. 1 g and 1 mL are treated as the same amount, so a recipe
 * is "% of the product by weight (or volume, for oils)".
 */

export type Unit = "g" | "mL"
export const UNITS: Unit[] = ["g", "mL"]

/** One thing to make: a product in a pack size, from an order, a hamper or a sample. */
export interface DemandItem {
  source: "order" | "sample"
  sourceId: string
  productHandle: string | null
  productTitle: string
  /** Amount in one pack, in g or mL; null when the pack size could not be read. */
  amount: number | null
  unit: Unit | null
  sizeLabel: string
  qty: number
  /** A hamper extra that isn't a product (a diya, a card): listed to arrange, no recipe. */
  other?: boolean
}

export interface RawMaterial {
  id: string
  name: string
  unit: Unit
  inStock: number
}

export interface Recipe {
  productHandle: string
  lossPercent: number
  items: { rawMaterialId: string; percent: number }[]
}

export interface ProductLine {
  key: string
  productHandle: string | null
  label: string
  unit: Unit | null
  amountEach: number | null
  qty: number
  total: number
  hasRecipe: boolean
}

export interface MaterialLine {
  rawMaterialId: string
  label: string
  unit: Unit
  needed: number
  /** Stock available to this plan: in stock minus what open batches have reserved. */
  inStock: number
  toBuy: number
}

export interface OtherLine {
  label: string
  qty: number
}

export interface Plan {
  products: ProductLine[]
  materials: MaterialLine[]
  others: OtherLine[]
  orders: number
  samples: number
  warnings: string[]
}

export type SetupGap = "sample size" | "pack size" | "recipe"

/** Why a waiting line is waiting: its own gap, or another item in the same order. */
export type WaitReason = SetupGap | "other items in its order"

/** Items held back from batches until their setup is complete, grouped for display. */
export interface WaitingLine {
  label: string
  gap: WaitReason
  productHandle: string | null
  qty: number
  orders: number
  samples: number
}

/**
 * Splits open demand into what can go in a batch and what is waiting for setup.
 *
 * An order or sample is ready only when EVERY item in it is: a known pack size (for samples, the
 * sample size is set) and a recipe for the product. Hamper extras need neither. A source with any gap
 * stays out of batches entirely, so nothing is made half-planned and no item is ever counted as
 * needing zero material. The gaps are listed instead.
 */
export function splitBySetup(
  items: DemandItem[],
  recipes: Recipe[]
): { ready: DemandItem[]; waiting: WaitingLine[]; waitingOrders: number; waitingSamples: number } {
  const hasRecipe = new Set(recipes.filter((r) => r.items.length).map((r) => r.productHandle))
  const gapOf = (it: DemandItem): SetupGap | null => {
    if (it.other) return null
    if (it.amount === null) return it.source === "sample" ? "sample size" : "pack size"
    if (!it.productHandle || !hasRecipe.has(it.productHandle)) return "recipe"
    return null
  }
  const blocked = new Set<string>()
  for (const it of items) if (gapOf(it)) blocked.add(`${it.source}:${it.sourceId}`)

  const ready: DemandItem[] = []
  const waiting = new Map<string, WaitingLine & { o: Set<string>; s: Set<string> }>()
  for (const it of items) {
    const src = `${it.source}:${it.sourceId}`
    if (!blocked.has(src)) {
      ready.push(it)
      continue
    }
    const gap = gapOf(it)
    // Items that are fine but sit in a blocked order wait too; they are shown under the gap that holds them.
    const label = it.other ? it.productTitle : `${plainName(it.productTitle)} — ${it.sizeLabel}`
    const reason: WaitReason = gap ?? "other items in its order"
    const key = `${label}|${reason}`
    const w =
      waiting.get(key) ??
      { label, gap: reason, productHandle: it.productHandle, qty: 0, orders: 0, samples: 0, o: new Set<string>(), s: new Set<string>() }
    w.qty += it.qty
    ;(it.source === "order" ? w.o : w.s).add(it.sourceId)
    w.orders = w.o.size
    w.samples = w.s.size
    waiting.set(key, w)
  }
  const waitingSources = Array.from(blocked)
  return {
    ready,
    waiting: Array.from(waiting.values())
      .map(({ o, s, ...rest }) => rest)
      .sort((x, y) => x.gap.localeCompare(y.gap) || x.label.localeCompare(y.label)),
    waitingOrders: waitingSources.filter((k) => k.startsWith("order:")).length,
    waitingSamples: waitingSources.filter((k) => k.startsWith("sample:")).length,
  }
}

/** "PranaJiva Herbal Body Ubtan" → "Herbal Body Ubtan". */
export function plainName(title: string): string {
  return title.replace(/^\s*prana\s?jiva\s+/i, "").trim() || title
}

/** Reads "100 g Jar", "250 g Refill", "100 mL", "1 kg" → amount in g or mL. */
export function parseSize(text: string | null | undefined): { amount: number; unit: Unit } | null {
  const m = (text ?? "").match(/(\d+(?:\.\d+)?)\s*(kg|g|gm|grams?|ml|l|litres?|liters?)\b/i)
  if (!m) return null
  const n = Number(m[1])
  if (!Number.isFinite(n) || n <= 0) return null
  const u = m[2].toLowerCase()
  if (u === "kg") return { amount: n * 1000, unit: "g" }
  if (u.startsWith("g")) return { amount: n, unit: "g" }
  if (u === "ml") return { amount: n, unit: "mL" }
  return { amount: n * 1000, unit: "mL" }
}

/** Rounds up to 1 decimal so a shopping list never comes out short. */
export function roundUp(n: number): number {
  const r = Math.ceil(n * 10 - 1e-9) / 10
  return r === 0 ? 0 : r // never "-0"
}

/** "2500 g" → "2.5 kg", "800 mL" → "800 mL". */
export function formatAmount(n: number, unit: Unit | null): string {
  if (unit === null) return String(n)
  const big = unit === "g" ? "kg" : "L"
  if (n >= 1000) return `${roundUp(n / 1000).toLocaleString("en-IN")} ${big}`
  return `${roundUp(n).toLocaleString("en-IN")} ${unit}`
}

/**
 * Products, raw materials and the shopping list for a set of READY items (see splitBySetup).
 * `reserved` is what open batches still need of each material; it is taken out of stock first, so
 * two batches never count on the same stock.
 */
export function buildPlan(
  items: DemandItem[],
  recipes: Recipe[],
  materials: RawMaterial[],
  reserved: Map<string, number> = new Map()
): Plan {
  const recipeOf = new Map(recipes.map((r) => [r.productHandle, r]))
  const materialOf = new Map(materials.map((m) => [m.id, m]))
  const products = new Map<string, ProductLine>()
  const others = new Map<string, OtherLine>()
  const needed = new Map<string, number>()
  const warnings = new Set<string>()
  const orders = new Set<string>()
  const samples = new Set<string>()

  for (const it of items) {
    ;(it.source === "order" ? orders : samples).add(it.sourceId)
    if (it.other) {
      const o = others.get(it.productTitle) ?? { label: it.productTitle, qty: 0 }
      o.qty += it.qty
      others.set(it.productTitle, o)
      continue
    }
    const key = `${it.productHandle ?? it.productTitle}|${it.amount ?? "?"}|${it.unit ?? ""}`
    const recipe = it.productHandle ? recipeOf.get(it.productHandle) : undefined
    const line =
      products.get(key) ??
      ({
        key,
        productHandle: it.productHandle,
        label: `${plainName(it.productTitle)} — ${it.sizeLabel}`,
        unit: it.unit,
        amountEach: it.amount,
        qty: 0,
        total: 0,
        hasRecipe: Boolean(recipe && recipe.items.length),
      } as ProductLine)
    line.qty += it.qty
    line.total += (it.amount ?? 0) * it.qty
    products.set(key, line)

    if (it.amount === null) {
      warnings.add(`Pack size unknown for ${plainName(it.productTitle)} (${it.sizeLabel}). Not counted in raw materials.`)
      continue
    }
    if (!recipe || !recipe.items.length) {
      warnings.add(`No recipe yet for ${plainName(it.productTitle)}. Add one under Recipes to include its raw materials.`)
      continue
    }
    const made = it.amount * it.qty * (1 + recipe.lossPercent / 100)
    for (const ri of recipe.items) {
      needed.set(ri.rawMaterialId, (needed.get(ri.rawMaterialId) ?? 0) + (made * ri.percent) / 100)
    }
  }

  for (const r of recipes) {
    const sum = r.items.reduce((a, b) => a + b.percent, 0)
    if (r.items.length && Math.abs(sum - 100) > 0.01) {
      warnings.add(`The recipe for ${r.productHandle} adds up to ${roundUp(sum)}%, not 100%.`)
    }
  }

  const materialLines: MaterialLine[] = []
  for (const [id, amount] of Array.from(needed.entries())) {
    const m = materialOf.get(id)
    if (!m) continue
    const need = roundUp(amount)
    const available = Math.max(0, m.inStock - (reserved.get(id) ?? 0))
    materialLines.push({
      rawMaterialId: id,
      label: m.name,
      unit: m.unit,
      needed: need,
      inStock: roundUp(available),
      toBuy: roundUp(Math.max(0, need - available)),
    })
  }
  materialLines.sort((a, b) => b.toBuy - a.toBuy || a.label.localeCompare(b.label))

  return {
    products: Array.from(products.values()).sort((a, b) => a.label.localeCompare(b.label)),
    materials: materialLines,
    others: Array.from(others.values()).sort((a, b) => a.label.localeCompare(b.label)),
    orders: orders.size,
    samples: samples.size,
    warnings: Array.from(warnings),
  }
}
