import type { PoolClient } from "pg"
import { getDbPool } from "@/lib/db"
import { listMaterials, loadLivePlan, loadOpenDemand, getPlanningSettings, stockTrackingOn } from "./production-data"
import { plainName } from "./production"

/**
 * Finished-goods stock (Phase 1A) — reads for the OPS Stock page. Writes go through the backend
 * (/ops/pranajiva/stock), which checks permissions and keeps the audit log.
 *
 * Nothing here limits what a customer can order. Physical stock is what is on the shelf and never
 * goes below zero; anything ordered beyond it is outstanding demand, shown as a warning to make more.
 */

type Q = { query: PoolClient["query"] }

export type Level = "warning" | "critical"

export interface StockWarning {
  level: Level
  area:
    | "finished"
    | "raw material"
    | "packaging"
    | "backlog"
    | "capacity"
    | "unverified"
    | "discrepancy"
    | "missing cost"
    | "margin"
    | "delay"
  text: string
}

export interface CostEstimate {
  known: boolean
  totalPaise: number | null
  partialPaise: number | null
  missing: string[]
}

export interface StockRow {
  variantId: string
  productTitle: string
  sizeLabel: string
  label: string
  pricePaise: number | null
  physical: number
  /** Units in open orders not yet handed to the courier. */
  outstanding: number
  /** Ordered beyond what is on the shelf: to be made. */
  shortage: number
  verified: boolean
  verifiedQty: number | null
  verifiedBy: string | null
  verifiedAt: string | null
  promotionOnly: boolean
  salePaused: boolean
  targetStock: number | null
  lowStockThreshold: number | null
  processingPaise: number | null
  overheadPaise: number | null
  wastagePercent: number | null
  packaging: { rawMaterialId: string; role: string; qtyPerUnit: number }[]
  cost: CostEstimate
}

export async function stockReady(): Promise<boolean> {
  try {
    const { rows } = await getDbPool().query(
      `SELECT to_regclass('pranajiva.stock_movements')::text AS a, to_regclass('pranajiva.variant_controls')::text AS b,
              to_regclass('ops_auth.permission_grants')::text AS c`
    )
    return Boolean(rows[0]?.a && rows[0]?.b && rows[0]?.c)
  } catch {
    return false
  }
}

export async function getSwitches(db: Q = getDbPool()): Promise<{ offers: boolean; stock: boolean; updatedBy: Record<string, string | null> }> {
  const { rows } = await db.query(`SELECT key, enabled, updated_by FROM pranajiva.feature_switches WHERE brand = 'pranajiva'`)
  const on = (k: string) => rows.find((r) => r.key === k)?.enabled === true
  return {
    offers: on("offers"),
    stock: on("stock"),
    updatedBy: Object.fromEntries(rows.map((r) => [r.key, r.updated_by ?? null])),
  }
}

export async function myPermissions(email: string, db: Q = getDbPool()): Promise<Set<string>> {
  try {
    const { rows } = await db.query(
      `SELECT permission FROM ops_auth.permission_grants WHERE email = lower(btrim($1)) AND revoked_at IS NULL`,
      [email]
    )
    return new Set(rows.map((r) => r.permission))
  } catch {
    return new Set()
  }
}

const INR_PRICE = `(SELECT ma.amount FROM product_variant_money_amount pvma
    JOIN money_amount ma ON ma.id = pvma.money_amount_id AND ma.deleted_at IS NULL
   WHERE pvma.variant_id = v.id AND pvma.deleted_at IS NULL
     AND ma.currency_code = 'inr' AND ma.region_id IS NULL AND ma.price_list_id IS NULL
   LIMIT 1)`

/** Every PranaJiva size with its shelf stock, open demand, controls and cost estimate. */
export async function listStock(db: Q = getDbPool()): Promise<StockRow[]> {
  const { rows } = await db.query(
    `SELECT v.id, v.title AS size, p.title AS product, ${INR_PRICE} AS price,
            GREATEST(COALESCE(v.inventory_quantity, 0), 0) AS physical,
            vc.promotion_only, vc.sale_paused, vc.target_stock, vc.low_stock_threshold, vc.stock_verified,
            vc.verified_qty, vc.verified_by, vc.verified_at, vc.processing_paise, vc.overhead_paise, vc.wastage_percent,
            pranajiva.estimate_unit_cost(v.id) AS cost
       FROM product_variant v JOIN product p ON p.id = v.product_id
       LEFT JOIN product_collection pc ON pc.id = p.collection_id
       LEFT JOIN pranajiva.variant_controls vc ON vc.variant_id = v.id
      WHERE v.deleted_at IS NULL AND p.deleted_at IS NULL
        AND (p.metadata->>'brand' = 'pranajiva' OR pc.metadata->>'brand' = 'pranajiva')
      ORDER BY lower(p.title), v.variant_rank NULLS LAST, v.created_at`
  )
  const { rows: pack } = await db.query(
    `SELECT variant_id, raw_material_id::text AS mid, role, qty_per_unit FROM pranajiva.variant_packaging ORDER BY role`
  )
  const packaging = new Map<string, StockRow["packaging"]>()
  for (const r of pack) {
    const list = packaging.get(r.variant_id) ?? []
    list.push({ rawMaterialId: r.mid, role: r.role, qtyPerUnit: Number(r.qty_per_unit) })
    packaging.set(r.variant_id, list)
  }
  const outstanding = await outstandingUnits(db)
  const num = (x: unknown) => (x === null || x === undefined ? null : Number(x))

  return rows.map((r) => {
    const physical = Number(r.physical)
    const out = outstanding.get(r.id) ?? 0
    const c = r.cost ?? {}
    return {
      variantId: r.id,
      productTitle: plainName(r.product),
      sizeLabel: r.size ?? "",
      label: `${plainName(r.product)} — ${r.size ?? ""}`,
      pricePaise: num(r.price),
      physical,
      outstanding: out,
      shortage: Math.max(0, out - physical),
      verified: r.stock_verified === true,
      verifiedQty: num(r.verified_qty),
      verifiedBy: r.verified_by ?? null,
      verifiedAt: r.verified_at ? new Date(r.verified_at).toISOString() : null,
      promotionOnly: r.promotion_only === true,
      salePaused: r.sale_paused === true,
      targetStock: num(r.target_stock),
      lowStockThreshold: num(r.low_stock_threshold),
      processingPaise: num(r.processing_paise),
      overheadPaise: num(r.overhead_paise),
      wastagePercent: num(r.wastage_percent),
      packaging: packaging.get(r.id) ?? [],
      cost: {
        known: c.known === true,
        totalPaise: num(c.totalPaise),
        partialPaise: num(c.partialPaise),
        missing: Array.isArray(c.missing) ? c.missing : [],
      },
    }
  })
}

/** Units per size in open orders (batched or not) — not yet handed to the courier. */
async function outstandingUnits(db: Q): Promise<Map<string, number>> {
  const [a, b] = [await loadOpenDemand(db), await loadOpenDemand(db, { batched: true })]
  const out = new Map<string, number>()
  for (const it of [...a, ...b]) {
    if (it.source !== "order" || it.other || !it.variantId) continue
    out.set(it.variantId, (out.get(it.variantId) ?? 0) + it.qty)
  }
  return out
}

export interface Movement {
  id: string
  label: string
  delta: number
  before: number
  after: number
  reason: string
  source: string | null
  discrepancy: number
  note: string | null
  actor: string
  at: string
}

export async function listMovements(limit = 60, db: Q = getDbPool()): Promise<Movement[]> {
  const { rows } = await db.query(
    `SELECT m.id::text, m.delta, m.physical_before, m.physical_after, m.reason, m.source_kind, m.source_id,
            m.discrepancy, m.note, m.actor, m.created_at, v.title AS size, p.title AS product
       FROM pranajiva.stock_movements m
       LEFT JOIN product_variant v ON v.id = m.variant_id LEFT JOIN product p ON p.id = v.product_id
      ORDER BY m.created_at DESC, m.id DESC LIMIT $1`,
    [limit]
  )
  return rows.map((r) => ({
    id: r.id,
    label: `${plainName(r.product ?? "?")} — ${r.size ?? ""}`,
    delta: Number(r.delta),
    before: Number(r.physical_before),
    after: Number(r.physical_after),
    reason: r.reason,
    source: r.source_kind ? `${r.source_kind}${r.source_id ? ` ${String(r.source_id).slice(0, 8)}` : ""}` : null,
    discrepancy: Number(r.discrepancy),
    note: r.note ?? null,
    actor: r.actor,
    at: new Date(r.created_at).toISOString(),
  }))
}

export interface QuarantineEntry {
  id: string
  orderId: string
  orderNumber: string | null
  variantId: string
  label: string
  /** Still undecided out of this entry. */
  qty: number
  note: string | null
  at: string
}

export async function listQuarantine(db: Q = getDbPool()): Promise<QuarantineEntry[]> {
  const { rows } = await db.query(
    `SELECT r.id::text, r.order_id::text, r.variant_id, r.qty - COALESCE((SELECT SUM(x.qty) FROM pranajiva.stock_returns x WHERE x.resolves_id = r.id), 0) AS left_qty,
            r.note, r.created_at, v.title AS size, p.title AS product, (to_jsonb(o)->>'display_id') AS number
       FROM pranajiva.stock_returns r
       LEFT JOIN orders.orders o ON o.id = r.order_id
       LEFT JOIN product_variant v ON v.id = r.variant_id LEFT JOIN product p ON p.id = v.product_id
      WHERE r.outcome = 'quarantine'
      ORDER BY r.created_at`
  )
  return rows
    .filter((r) => Number(r.left_qty) > 0)
    .map((r) => ({
      id: r.id,
      orderId: r.order_id,
      orderNumber: r.number ?? null,
      variantId: r.variant_id,
      label: `${plainName(r.product ?? "?")} — ${r.size ?? ""}`,
      qty: Number(r.left_qty),
      note: r.note ?? null,
      at: new Date(r.created_at).toISOString(),
    }))
}

/**
 * Everything worth a look, at two levels. Warnings never block an order — they say what to make,
 * buy, count or price.
 */
export async function stockWarnings(rows: StockRow[], db: Q = getDbPool()): Promise<StockWarning[]> {
  const out: StockWarning[] = []
  const stockOn = await stockTrackingOn(db)
  const sell = rows.filter((r) => !r.promotionOnly)

  // Finished goods.
  for (const r of rows) {
    if (r.shortage > 0) {
      out.push({ level: "critical", area: "finished", text: `${r.label}: ${r.outstanding} ordered, ${r.physical} on the shelf — make ${r.shortage}.` })
    } else if (r.lowStockThreshold !== null && r.physical - r.outstanding <= r.lowStockThreshold) {
      out.push({ level: "warning", area: "finished", text: `${r.label}: ${Math.max(0, r.physical - r.outstanding)} free on the shelf (low-stock level ${r.lowStockThreshold}).` })
    }
  }

  // Raw materials and packaging for what is open and not yet batched.
  const plan = await loadLivePlan()
  const mats = await listMaterials(db)
  const unitOf = new Map(mats.map((m) => [m.id, m.unit]))
  for (const m of plan.materials) {
    if (m.toBuy <= 0) continue
    const isPack = unitOf.get(m.rawMaterialId) === "pcs"
    out.push({
      level: m.inStock <= 0 ? "critical" : "warning",
      area: isPack ? "packaging" : "raw material",
      text: `${m.label}: need ${m.needed} ${m.unit}, have ${m.inStock} — buy ${m.toBuy} ${m.unit}.`,
    })
  }

  // Backlog and capacity.
  const settings = await getPlanningSettings(db)
  const { rows: openBatch } = await db.query(
    `SELECT COALESCE(SUM(l.needed), 0) AS n FROM pranajiva.production_batch_lines l
       JOIN pranajiva.production_batches b ON b.id = l.batch_id
      WHERE b.status = 'open' AND l.line_kind = 'product' AND NOT l.done`
  )
  const toMake = plan.products.reduce((a, p) => a + p.qty, 0) + Number(openBatch[0]?.n ?? 0)
  if (toMake > 0) {
    if (settings.dailyCapacityUnits) {
      const days = Math.ceil(toMake / settings.dailyCapacityUnits)
      const target = settings.fulfilmentTargetDays
      const level: Level | null = target ? (days > target ? "critical" : days >= Math.max(1, Math.ceil(target * 0.7)) ? "warning" : null) : null
      if (level) out.push({ level, area: "capacity", text: `${toMake} unit(s) to make ≈ ${days} day(s) at ${settings.dailyCapacityUnits}/day; target is ${target} day(s).` })
      else out.push({ level: "warning", area: "backlog", text: `${toMake} unit(s) waiting to be made (≈ ${days} day(s)).` })
    } else {
      out.push({ level: "warning", area: "backlog", text: `${toMake} unit(s) waiting to be made. Set daily capacity on the Production page to see days.` })
    }
  }

  // Orders open longer than the dispatch target (COD or paid; unpaid online orders are not counted).
  const target = settings.fulfilmentTargetDays
  if (target) {
    const { rows: late } = await db.query(
      `SELECT COUNT(*)::int AS n, MIN(o.created_at) AS oldest FROM orders.orders o
        WHERE o.brand = 'pranajiva' AND o.status IN ('placed', 'accepted', 'making')
          AND (o.payment_status = 'paid' OR (to_jsonb(o)->>'payment_method') = 'cod')
          AND o.created_at < NOW() - make_interval(days => $1)`,
      [target]
    )
    const n = Number(late[0]?.n ?? 0)
    if (n) out.push({ level: "critical", area: "delay", text: `${n} order(s) open longer than ${target} day(s) and not yet with the courier.` })
  }

  // Unverified opening stock.
  const unverified = sell.filter((r) => !r.verified)
  if (unverified.length) {
    out.push({
      level: stockOn ? "critical" : "warning",
      area: "unverified",
      text: `${unverified.length} size(s) have stock figures nobody has counted yet. Count them below before relying on them.`,
    })
  }

  // Dispatches that found fewer units on the shelf than went out (last 30 days).
  const { rows: gaps } = await db.query(
    `SELECT COUNT(*)::int AS n, COALESCE(SUM(discrepancy), 0)::int AS units FROM pranajiva.stock_movements
      WHERE discrepancy > 0 AND created_at > NOW() - INTERVAL '30 days'`
  )
  if (Number(gaps[0]?.n)) {
    out.push({ level: "critical", area: "discrepancy", text: `${gaps[0].units} unit(s) went out that the shelf figure did not have (${gaps[0].n} dispatch(es), last 30 days). Recount those sizes.` })
  }

  // Costs and margins.
  const noCost = sell.filter((r) => !r.cost.known)
  if (noCost.length) out.push({ level: "warning", area: "missing cost", text: `${noCost.length} size(s) have an incomplete cost (missing: ${summariseMissing(noCost)}).` })
  for (const r of sell) {
    if (r.cost.known && r.pricePaise !== null && r.cost.totalPaise !== null && r.cost.totalPaise > r.pricePaise) {
      out.push({ level: "critical", area: "margin", text: `${r.label}: costs ₹${rupees(r.cost.totalPaise)} to make, sells for ₹${rupees(r.pricePaise)}.` })
    }
  }

  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "critical" ? -1 : 1))
}

function summariseMissing(rows: StockRow[]): string {
  const count = new Map<string, number>()
  for (const r of rows) for (const m of r.cost.missing) count.set(m, (count.get(m) ?? 0) + 1)
  return Array.from(count.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k} ×${n}`)
    .join(", ")
}

export function rupees(paise: number): string {
  return (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })
}
