"use server"

import { revalidatePath } from "next/cache"
import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"
import { getDbPool } from "@/lib/db"

/**
 * Stock page writes. Every one goes through the backend, which checks the person's permission
 * (stock.adjust, or features.manage for the switches) and records it in the audit log. None of them
 * can stop a customer ordering.
 */

interface Result {
  ok?: string
  error?: string
}

async function post(action: string, body: Record<string, unknown>, done: string): Promise<Result> {
  const s = await getCurrentSession()
  if (!s?.userId) return { error: "Sign in again." }
  const r = await callBackend("/ops/pranajiva/stock", { ...body, action, actorEmail: s.email })
  if (r.error) return { error: r.error }
  revalidatePath("/pranajiva/stock")
  revalidatePath("/pranajiva/production")
  return { ok: done }
}

function whole(v: string): number | null {
  const n = Number(v.trim())
  return v.trim() !== "" && Number.isInteger(n) ? n : null
}

/** Rupees typed on screen → paise, or null for blank ("not known"). undefined = invalid. */
function paise(v: string): number | null | undefined {
  if (!v.trim()) return null
  const n = Number(v.trim())
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? Math.round(n * 100) : undefined
}

export async function setSwitchAction(key: "offers" | "stock", enabled: boolean): Promise<Result> {
  return post("switch", { key, enabled }, `${key === "stock" ? "Stock tracking" : "Offers"} switched ${enabled ? "on" : "off"}.`)
}

export async function saveCountsAction(countId: string, counts: { variantId: string; counted: string }[], note: string): Promise<Result> {
  const clean: { variantId: string; counted: number }[] = []
  for (const c of counts) {
    if (!c.counted.trim()) continue
    const n = whole(c.counted)
    if (n === null || n < 0) return { error: "Counted amounts must be whole numbers, 0 or more." }
    clean.push({ variantId: c.variantId, counted: n })
  }
  if (!clean.length) return { error: "Enter at least one counted amount." }
  return post("counts", { countId, counts: clean, note: note.trim() || null }, `${clean.length} size(s) counted and marked verified.`)
}

export async function adjustAction(variantId: string, delta: string, reason: string, requestId: string): Promise<Result> {
  const n = whole(delta)
  if (n === null || n === 0) return { error: "Enter a whole number to add (e.g. 5) or remove (e.g. -2)." }
  if (reason.trim().length < 5) return { error: "Give a reason (at least 5 characters)." }
  return post("adjust", { variantId, delta: n, reason: reason.trim(), requestId }, "Stock adjusted.")
}

export async function saveControlsAction(
  variantId: string,
  c: {
    promotionOnly: boolean
    salePaused: boolean
    targetStock: string
    lowStockThreshold: string
    processing: string
    overhead: string
    wastagePercent: string
  }
): Promise<Result> {
  const level = (v: string) => (v.trim() === "" ? null : whole(v))
  const target = level(c.targetStock)
  const low = level(c.lowStockThreshold)
  if ((c.targetStock.trim() && (target === null || target < 0)) || (c.lowStockThreshold.trim() && (low === null || low < 0))) {
    return { error: "Stock levels must be whole numbers, or blank." }
  }
  const proc = paise(c.processing)
  const over = paise(c.overhead)
  if (proc === undefined || over === undefined) return { error: "Processing and overhead must be rupee amounts, or blank." }
  let waste: number | null = null
  if (c.wastagePercent.trim()) {
    waste = Number(c.wastagePercent.trim())
    if (!Number.isFinite(waste) || waste < 0 || waste >= 100) return { error: "Wastage must be 0 to 99%." }
  }
  return post(
    "controls",
    {
      variantId,
      controls: {
        promotionOnly: c.promotionOnly,
        salePaused: c.salePaused,
        targetStock: target,
        lowStockThreshold: low,
        processingPaise: proc,
        overheadPaise: over,
        wastagePercent: waste,
      },
    },
    "Saved."
  )
}

export async function savePackagingAction(variantId: string, items: { rawMaterialId: string; role: string; qty: string }[]): Promise<Result> {
  const clean: { rawMaterialId: string; role: string; qtyPerUnit: number }[] = []
  for (const it of items) {
    if (!it.rawMaterialId) continue
    const n = Number(it.qty.trim())
    if (!Number.isFinite(n) || n <= 0 || n > 100) return { error: "Each packaging item needs an amount per unit, like 1." }
    clean.push({ rawMaterialId: it.rawMaterialId, role: it.role, qtyPerUnit: n })
  }
  return post("packaging", { variantId, items: clean }, "Packaging saved.")
}

export async function recordReturnAction(input: {
  orderNumber: string
  variantId: string
  qty: string
  outcome: string
  note: string
  resolvesId?: string
  orderId?: string
}): Promise<Result> {
  const qty = whole(input.qty)
  if (qty === null || qty <= 0) return { error: "Enter how many units came back." }
  let orderId = input.orderId ?? ""
  if (!orderId) {
    const num = input.orderNumber.trim().replace(/^#/, "")
    if (!/^\d+$/.test(num)) return { error: "Enter the order number, like 1094." }
    const { rows } = await getDbPool().query(
      `SELECT id::text FROM orders.orders WHERE brand = 'pranajiva' AND display_id::text = $1 LIMIT 1`,
      [num]
    )
    if (!rows.length) return { error: `No PranaJiva order #${num}.` }
    orderId = rows[0].id
  }
  return post(
    "return",
    { orderId, variantId: input.variantId, qty, outcome: input.outcome, note: input.note.trim() || null, resolvesId: input.resolvesId ?? null },
    input.outcome === "restock" ? "Recorded. Units are back on the shelf." : "Recorded. Shelf stock unchanged."
  )
}
