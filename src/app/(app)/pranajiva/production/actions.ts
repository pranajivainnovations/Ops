"use server"

import { revalidatePath } from "next/cache"
import { getCurrentSession } from "@/lib/auth"
import { UNITS, type Unit } from "@/lib/pranajiva/production"
import {
  cancelBatch,
  deleteMaterial,
  deleteRecipe,
  saveMaterial,
  savePlanningSettings,
  saveRecipe,
  saveSampleSize,
  setLineDone,
  startBatch,
} from "@/lib/pranajiva/production-data"

/**
 * Production planning — the writes. Anyone signed in to OPS can use them (no OPS roles); who did
 * what is recorded. Nothing here changes an order, a sample or a product.
 */

interface Result {
  ok?: string
  error?: string
}

async function me(): Promise<string | null> {
  const s = await getCurrentSession()
  return s?.userId ? s.email : null
}

function refresh() {
  revalidatePath("/pranajiva/production")
  revalidatePath("/pranajiva/production/recipes")
}

function fail(e: unknown, fallback: string): Result {
  const msg = e instanceof Error ? e.message : ""
  if (/raw_materials_name_uq/.test(msg)) return { error: "A raw material with that name already exists." }
  if (/recipe_items_raw_material_id_fkey|violates foreign key/.test(msg)) {
    return { error: "That raw material is used in a recipe. Remove it from the recipe first." }
  }
  console.error("[production]", e)
  return { error: msg && msg.length < 140 && !/relation|column|syntax/.test(msg) ? msg : fallback }
}

function amount(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim())
  return Number.isFinite(n) ? n : null
}

/**
 * `forStock`: sizes to make for the shelf as well (Stock tracking on). Ignored while tracking is off.
 */
export async function startBatchAction(forStock: { variantId: string; qty: string }[] = []): Promise<Result> {
  const by = await me()
  if (!by) return { error: "Sign in again." }
  const extras: { variantId: string; qty: number; reason: "replenish" }[] = []
  for (const f of forStock) {
    if (!f.qty.trim()) continue
    const n = Number(f.qty.trim())
    if (!Number.isInteger(n) || n < 0 || n > 10000) return { error: "Make-for-stock amounts must be whole numbers from 0 to 10,000." }
    if (n > 0) extras.push({ variantId: f.variantId, qty: n, reason: "replenish" })
  }
  try {
    const r = await startBatch(by, extras)
    refresh()
    const held = r.waiting ? ` ${r.waiting} waiting for setup stay in the open list.` : ""
    const shelf = extras.length ? ` Plus ${extras.reduce((a, b) => a + b.qty, 0)} unit(s) for stock.` : ""
    return { ok: `Batch ${r.number} started: ${r.orders} order(s), ${r.samples} sample(s).${shelf}${held}` }
  } catch (e) {
    return fail(e, "Could not start a batch.")
  }
}

export async function toggleLineAction(lineId: string, done: boolean, received?: string): Promise<Result> {
  const by = await me()
  if (!by) return { error: "Sign in again." }
  let qty: number | undefined
  if (done && received !== undefined) {
    const n = amount(received)
    if (n === null || n < 0) return { error: "Received must be 0 or more." }
    qty = n
  }
  try {
    const r = await setLineDone(lineId, done, by, qty)
    refresh()
    if (r.completed) return { ok: `Batch ${r.completed} completed. Stock updated.` }
    return { ok: r.changed ? "Saved." : "Already saved." }
  } catch (e) {
    return fail(e, "Could not save that tick.")
  }
}

export async function cancelBatchAction(batchId: string): Promise<Result> {
  const by = await me()
  if (!by) return { error: "Sign in again." }
  try {
    await cancelBatch(batchId, by)
    refresh()
    return { ok: "Batch cancelled. Its orders and samples are back in the open list; anything received stays in stock." }
  } catch (e) {
    return fail(e, "Could not cancel the batch.")
  }
}

export async function saveSampleSizeAction(value: string): Promise<Result> {
  const by = await me()
  if (!by) return { error: "Sign in again." }
  const n = value.trim() === "" ? null : amount(value)
  if (n !== null && (n <= 0 || n > 10000)) return { error: "Enter a size between 0 and 10,000." }
  if (value.trim() !== "" && n === null) return { error: "Enter a number, like 20." }
  try {
    await saveSampleSize(n, by)
    refresh()
    return { ok: "Sample size saved." }
  } catch (e) {
    return fail(e, "Could not save the sample size.")
  }
}

export async function saveMaterialAction(input: {
  id?: string
  name: string
  unit: string
  inStock: string
  /** ₹ per kg (g), per litre (mL) or per piece (pcs). Absent = leave the cost alone; "" = not known. */
  cost?: string
}): Promise<Result> {
  const by = await me()
  if (!by) return { error: "Sign in again." }
  const name = input.name.trim()
  if (!name) return { error: "Enter a name." }
  if (!UNITS.includes(input.unit as Unit)) return { error: "Unit must be g, mL or pcs." }
  const stock = input.inStock.trim() === "" ? 0 : amount(input.inStock)
  if (stock === null || stock < 0) return { error: "Stock must be 0 or more." }
  if (input.unit === "pcs" && !Number.isInteger(stock)) return { error: "Pieces must be a whole number." }
  let unitCostPaise: number | null | undefined
  if (input.cost !== undefined) {
    if (input.cost.trim() === "") unitCostPaise = null
    else {
      const rupees = amount(input.cost)
      if (rupees === null || rupees < 0 || rupees > 10_000_000) return { error: "Cost must be a rupee amount of 0 or more." }
      // Stored per g, mL or piece, in paise (fractions allowed): ₹/kg ÷ 1000 × 100.
      unitCostPaise = input.unit === "pcs" ? rupees * 100 : rupees / 10
    }
  }
  try {
    await saveMaterial({ id: input.id, name, unit: input.unit as Unit, inStock: stock, unitCostPaise }, by)
    refresh()
    return { ok: "Saved." }
  } catch (e) {
    return fail(e, "Could not save the raw material.")
  }
}

export async function deleteMaterialAction(id: string): Promise<Result> {
  const by = await me()
  if (!by) return { error: "Sign in again." }
  try {
    await deleteMaterial(id)
    refresh()
    return { ok: "Removed." }
  } catch (e) {
    return fail(e, "Could not remove the raw material.")
  }
}

export async function saveRecipeAction(input: {
  productHandle: string
  lossPercent: string
  items: { rawMaterialId: string; percent: string }[]
}): Promise<Result> {
  const by = await me()
  if (!by) return { error: "Sign in again." }
  if (!input.productHandle) return { error: "Choose a product." }
  const loss = input.lossPercent.trim() === "" ? 0 : amount(input.lossPercent)
  if (loss === null || loss < 0 || loss >= 100) return { error: "Process loss must be from 0 to 99%." }
  const items: { rawMaterialId: string; percent: number }[] = []
  const seen = new Set<string>()
  for (const it of input.items) {
    if (!it.rawMaterialId && !it.percent.trim()) continue
    const p = amount(it.percent)
    if (!it.rawMaterialId) return { error: "Choose a raw material on every line." }
    if (p === null || p <= 0 || p > 100) return { error: "Each % must be more than 0 and at most 100." }
    if (seen.has(it.rawMaterialId)) return { error: "A raw material appears twice." }
    seen.add(it.rawMaterialId)
    items.push({ rawMaterialId: it.rawMaterialId, percent: p })
  }
  if (!items.length) return { error: "Add at least one raw material." }
  const sum = items.reduce((a, b) => a + b.percent, 0)
  if (Math.abs(sum - 100) > 0.01) return { error: `The % add up to ${Math.round(sum * 100) / 100}. They must add up to 100.` }
  try {
    await saveRecipe({ productHandle: input.productHandle, lossPercent: loss, items }, by)
    refresh()
    return { ok: "Recipe saved." }
  } catch (e) {
    return fail(e, "Could not save the recipe.")
  }
}

export async function deleteRecipeAction(productHandle: string): Promise<Result> {
  const by = await me()
  if (!by) return { error: "Sign in again." }
  try {
    await deleteRecipe(productHandle)
    refresh()
    return { ok: "Recipe removed." }
  } catch (e) {
    return fail(e, "Could not remove the recipe.")
  }
}

export async function savePlanningSettingsAction(input: { capacity: string; targetDays: string }): Promise<Result> {
  const by = await me()
  if (!by) return { error: "Sign in again." }
  const read = (v: string, max: number): number | null | "bad" => {
    if (!v.trim()) return null
    const n = Number(v.trim())
    return Number.isInteger(n) && n > 0 && n <= max ? n : "bad"
  }
  const capacity = read(input.capacity, 100000)
  const days = read(input.targetDays, 60)
  if (capacity === "bad") return { error: "Daily capacity must be a whole number of units, or blank." }
  if (days === "bad") return { error: "Dispatch target must be 1 to 60 days, or blank." }
  try {
    await savePlanningSettings({ dailyCapacityUnits: capacity, fulfilmentTargetDays: days }, by)
    refresh()
    return { ok: "Saved." }
  } catch (e) {
    return fail(e, "Could not save. Is the stock migration applied?")
  }
}
