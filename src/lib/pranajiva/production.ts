/**
 * Production planning — the arithmetic. No database here; production-data.ts loads the rows.
 *
 * Open orders and free samples become "products to make" (product × pack size × count). Products
 * with an internal recipe become raw materials: amount of product × (1 + process loss %) × recipe %.
 * Stock is subtracted to give what to buy. 1 g and 1 mL are treated as the same amount, so a recipe
 * is "% of the product by weight (or volume, for oils)".
 *
 * Phase 1A (24 Dec 2026), only when Stock tracking is on:
 *   - finished units already on the shelf and not promised to a batched order are used first, so a
 *     pack is never made twice for the same demand ("from stock");
 *   - packaging items (jars, labels, boxes — raw materials counted in pieces) are needed per unit
 *     made, from the size's packaging list;
 *   - extra units can be made for stock (replenishment, buffer, an upcoming campaign).
 * With it off, the plan is exactly what it was.
 */

export type Unit = "g" | "mL" | "pcs"
/** Units a raw material can be counted in. Recipes use g / mL; packaging items use pieces. */
export const UNITS: Unit[] = ["g", "mL", "pcs"]

/** One thing to make: a product in a pack size, from an order, a hamper or a sample. */
export interface DemandItem {
  source: "order" | "sample"
  sourceId: string
  /** The catalogue size, for orders (paid lines, free gifts and hamper contents). Samples have none. */
  variantId?: string | null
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
  variantId: string | null
  productHandle: string | null
  label: string
  unit: Unit | null
  amountEach: number | null
  /** Units to make (demand less what comes from stock, plus any made for stock). */
  qty: number
  total: number
  hasRecipe: boolean
  /** Units of the demand met from finished stock already on the shelf (Stock tracking on). */
  fromStock: number
  /** Units made for stock rather than for an order. */
  forStock: number
}

/** Extra units to make for stock (Stock tracking on). */
export interface StockExtra {
  variantId: string
  productHandle: string
  productTitle: string
  sizeLabel: string
  amount: number | null
  unit: Unit | null
  qty: number
}

export interface PlanOptions {
  /** Finished units on the shelf and free to use, per size. Absent = Stock tracking off. */
  freeStock?: Map<string, number>
  /** Packaging items per unit of a size. */
  packaging?: Map<string, { rawMaterialId: string; qtyPerUnit: number }[]>
  extras?: StockExtra[]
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
export function roundUp(n: number, unit?: Unit | null): number {
  if (unit === "pcs") return Math.ceil(n - 1e-9) || 0
  const r = Math.ceil(n * 10 - 1e-9) / 10
  return r === 0 ? 0 : r // never "-0"
}

/** "2500 g" → "2.5 kg", "800 mL" → "800 mL". */
export function formatAmount(n: number, unit: Unit | null): string {
  if (unit === null) return String(n)
  if (unit === "pcs") return `${roundUp(n, "pcs").toLocaleString("en-IN")} pcs`
  const big = unit === "g" ? "kg" : "L"
  if (n >= 1000) return `${roundUp(n / 1000).toLocaleString("en-IN")} ${big}`
  return `${roundUp(n).toLocaleString("en-IN")} ${unit}`
}

/**
 * Products, raw materials and the shopping list for a set of READY items (see splitBySetup).
 * `reserved` is what open batches still need of each material; it is taken out of stock first, so
 * two batches never count on the same stock. With Stock tracking on (options.freeStock), a size's
 * demand is met from free finished stock first and only the rest is made.
 */
export function buildPlan(
  items: DemandItem[],
  recipes: Recipe[],
  materials: RawMaterial[],
  reserved: Map<string, number> = new Map(),
  options: PlanOptions = {}
): Plan {
  const recipeOf = new Map(recipes.map((r) => [r.productHandle, r]))
  const materialOf = new Map(materials.map((m) => [m.id, m]))
  const products = new Map<string, ProductLine>()
  const others = new Map<string, OtherLine>()
  const needed = new Map<string, number>()
  const warnings = new Set<string>()
  const orders = new Set<string>()
  const samples = new Set<string>()

  const lineFor = (key: string, init: () => ProductLine) => {
    const line = products.get(key) ?? init()
    products.set(key, line)
    return line
  }
  const keyOf = (variantId: string | null | undefined, handle: string | null, title: string, amount: number | null, unit: Unit | null) =>
    variantId ? `v:${variantId}` : `${handle ?? title}|${amount ?? "?"}|${unit ?? ""}`

  for (const it of items) {
    ;(it.source === "order" ? orders : samples).add(it.sourceId)
    if (it.other) {
      const o = others.get(it.productTitle) ?? { label: it.productTitle, qty: 0 }
      o.qty += it.qty
      others.set(it.productTitle, o)
      continue
    }
    const recipe = it.productHandle ? recipeOf.get(it.productHandle) : undefined
    const line = lineFor(keyOf(it.variantId, it.productHandle, it.productTitle, it.amount, it.unit), () => ({
      key: keyOf(it.variantId, it.productHandle, it.productTitle, it.amount, it.unit),
      variantId: it.variantId ?? null,
      productHandle: it.productHandle,
      label: `${plainName(it.productTitle)} — ${it.sizeLabel}`,
      unit: it.unit,
      amountEach: it.amount,
      qty: 0,
      total: 0,
      hasRecipe: Boolean(recipe && recipe.items.length),
      fromStock: 0,
      forStock: 0,
    }))
    line.qty += it.qty
    if (it.amount === null) warnings.add(`Pack size unknown for ${plainName(it.productTitle)} (${it.sizeLabel}). Not counted in raw materials.`)
    else if (!recipe || !recipe.items.length) warnings.add(`No recipe yet for ${plainName(it.productTitle)}. Add one under Recipes to include its raw materials.`)
  }

  /* Free finished stock first (Stock tracking on). Shared across lines of the same size. */
  if (options.freeStock) {
    const free = new Map(options.freeStock)
    for (const line of Array.from(products.values())) {
      if (!line.variantId) continue
      const use = Math.min(line.qty, Math.max(0, free.get(line.variantId) ?? 0))
      line.fromStock = use
      line.qty -= use
      free.set(line.variantId, (free.get(line.variantId) ?? 0) - use)
    }
  }

  for (const x of options.extras ?? []) {
    if (!(x.qty > 0)) continue
    const recipe = recipeOf.get(x.productHandle)
    const line = lineFor(`v:${x.variantId}`, () => ({
      key: `v:${x.variantId}`,
      variantId: x.variantId,
      productHandle: x.productHandle,
      label: `${plainName(x.productTitle)} — ${x.sizeLabel}`,
      unit: x.unit,
      amountEach: x.amount,
      qty: 0,
      total: 0,
      hasRecipe: Boolean(recipe && recipe.items.length),
      fromStock: 0,
      forStock: 0,
    }))
    line.qty += x.qty
    line.forStock += x.qty
  }

  for (const line of Array.from(products.values())) {
    line.total = (line.amountEach ?? 0) * line.qty
    if (line.qty <= 0) continue
    const recipe = line.productHandle ? recipeOf.get(line.productHandle) : undefined
    if (line.amountEach !== null && recipe && recipe.items.length) {
      const made = line.amountEach * line.qty * (1 + recipe.lossPercent / 100)
      for (const ri of recipe.items) {
        needed.set(ri.rawMaterialId, (needed.get(ri.rawMaterialId) ?? 0) + (made * ri.percent) / 100)
      }
    }
    for (const p of (line.variantId && options.packaging?.get(line.variantId)) || []) {
      needed.set(p.rawMaterialId, (needed.get(p.rawMaterialId) ?? 0) + p.qtyPerUnit * line.qty)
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
    const need = roundUp(amount, m.unit)
    const available = Math.max(0, m.inStock - (reserved.get(id) ?? 0))
    materialLines.push({
      rawMaterialId: id,
      label: m.name,
      unit: m.unit,
      needed: need,
      inStock: roundUp(available, m.unit),
      toBuy: roundUp(Math.max(0, need - available), m.unit),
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
