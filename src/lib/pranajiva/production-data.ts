import type { PoolClient } from "pg"
import { getDbPool } from "@/lib/db"
import {
  buildPlan,
  parseSize,
  plainName,
  splitBySetup,
  type DemandItem,
  type Plan,
  type PlanOptions,
  type RawMaterial,
  type Recipe,
  type StockExtra,
  type Unit,
  type WaitingLine,
} from "./production"

/**
 * Production planning — loading and saving. OPS's own records (migration ProductionPlanning
 * 1733800000000), written directly like the print kit. Orders, samples and products are only read:
 * nothing here changes an order's or a sample's status.
 *
 * "Open" means an order that is placed, accepted or being made, and a sample request that is new or
 * approved — the ones that still need something made. Cancelled, out-for-delivery, delivered,
 * dispatched and rejected ones are left out.
 */

type Q = { query: PoolClient["query"] }

const OPEN_ORDER_STATUSES = ["placed", "accepted", "making"]
const OPEN_SAMPLE_STATUSES = ["new", "approved"]

export async function productionReady(): Promise<boolean> {
  try {
    const { rows } = await getDbPool().query<{ a: string | null; b: string | null }>(
      `SELECT to_regclass('pranajiva.production_batch_lines')::text AS a,
              to_regclass('pranajiva.recipe_items')::text AS b`
    )
    return Boolean(rows[0]?.a && rows[0]?.b)
  } catch {
    return false
  }
}

// ── Reads ──────────────────────────────────────────────────────────────────────

export async function getSampleSize(db: Q = getDbPool()): Promise<number | null> {
  const { rows } = await db.query(`SELECT sample_size FROM pranajiva.production_settings WHERE brand = 'pranajiva'`)
  const v = rows[0]?.sample_size
  return v === null || v === undefined ? null : Number(v)
}

export type MaterialWithCost = RawMaterial & {
  /** Paise per g, mL or piece; null = not entered (never taken as zero). */
  unitCostPaise: number | null
}

export async function listMaterials(db: Q = getDbPool()): Promise<MaterialWithCost[]> {
  /* unit_cost_paise arrives with the Offers & Stock migration; before it, every cost is unknown. */
  const { rows } = await db.query(
    `SELECT m.id::text, m.name, m.unit, m.in_stock, (to_jsonb(m)->>'unit_cost_paise')::numeric AS cost
       FROM pranajiva.raw_materials m ORDER BY lower(m.name)`
  )
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    unit: r.unit as Unit,
    inStock: Number(r.in_stock),
    unitCostPaise: r.cost === null || r.cost === undefined ? null : Number(r.cost),
  }))
}

/** Whether Stock tracking is on (Phase 1A). Off before the migration, or on any read failure. */
export async function stockTrackingOn(db: Q = getDbPool()): Promise<boolean> {
  try {
    const { rows } = await db.query(`SELECT enabled FROM pranajiva.feature_switches WHERE brand = 'pranajiva' AND key = 'stock'`)
    return rows[0]?.enabled === true
  } catch {
    return false
  }
}

export async function listRecipes(db: Q = getDbPool()): Promise<Recipe[]> {
  const { rows } = await db.query(
    `SELECT rp.product_handle, rp.loss_percent, ri.raw_material_id::text AS mid, ri.percent
       FROM pranajiva.recipe_products rp
       LEFT JOIN pranajiva.recipe_items ri ON ri.product_handle = rp.product_handle
      ORDER BY rp.product_handle, ri.percent DESC`
  )
  const out = new Map<string, Recipe>()
  for (const r of rows) {
    const rec: Recipe = out.get(r.product_handle) ?? {
      productHandle: r.product_handle,
      lossPercent: Number(r.loss_percent),
      items: [],
    }
    if (r.mid) rec.items.push({ rawMaterialId: r.mid, percent: Number(r.percent) })
    out.set(r.product_handle, rec)
  }
  return Array.from(out.values())
}

/**
 * Everything open that is not in a batch yet, as one line per product pack — free gifts included
 * (they are ordinary order lines at ₹0). `batched: true` gives the opposite: open orders that ARE in a
 * batch (used to work out which shelf stock is already promised). Samples only in the default mode.
 */
export async function loadOpenDemand(db: Q = getDbPool(), opts: { batched?: boolean } = {}): Promise<DemandItem[]> {
  const sampleSize = await getSampleSize(db)
  const items: DemandItem[] = []

  const { rows: lines } = await db.query(
    `SELECT o.id::text AS order_id, oi.qty, oi.title AS line_title, oi.ref_id AS variant_id,
            v.title AS variant_title, p.id AS product_id, p.handle, p.title AS product_title
       FROM orders.orders o
       JOIN orders.order_items oi ON oi.order_id = o.id
       LEFT JOIN product_variant v ON v.id = oi.ref_id
       LEFT JOIN product p ON p.id = v.product_id
      WHERE o.brand = 'pranajiva'
        AND o.status = ANY($1::text[])
        AND oi.kind = 'catalogue'
        AND ${opts.batched ? "" : "NOT"} EXISTS (SELECT 1 FROM pranajiva.production_batch_sources s
                         WHERE s.kind = 'order' AND s.ref_id = o.id::text)`,
    [OPEN_ORDER_STATUSES]
  )

  // A hamper is made of other products: replace it with what is inside.
  const productIds = Array.from(new Set(lines.map((l) => l.product_id).filter(Boolean)))
  const contents = new Map<string, any[]>()
  if (productIds.length) {
    const { rows } = await db.query(
      `SELECT h.hamper_product_id, h.kind, h.label, h.quantity, h.variant_id,
              v.title AS variant_title, p.handle, p.title AS product_title
         FROM pranajiva.hamper_items h
         LEFT JOIN product_variant v ON v.id = h.variant_id
         LEFT JOIN product p ON p.id = v.product_id
        WHERE h.hamper_product_id = ANY($1::text[])
        ORDER BY h.position`,
      [productIds]
    )
    for (const r of rows) {
      const list = contents.get(r.hamper_product_id) ?? []
      list.push(r)
      contents.set(r.hamper_product_id, list)
    }
  }

  for (const l of lines) {
    const qty = Number(l.qty) || 0
    const inside = l.product_id ? contents.get(l.product_id) : undefined
    if (inside?.length) {
      for (const h of inside) {
        const count = qty * (Number(h.quantity) || 1)
        if (h.kind === "variant" && h.handle) {
          const size = parseSize(h.variant_title) ?? parseSize(h.label)
          items.push({
            source: "order",
            sourceId: l.order_id,
            variantId: h.variant_id ?? null,
            productHandle: h.handle,
            productTitle: h.product_title,
            amount: size?.amount ?? null,
            unit: size?.unit ?? null,
            sizeLabel: h.variant_title ?? h.label ?? "pack",
            qty: count,
          })
        } else {
          items.push({
            source: "order",
            sourceId: l.order_id,
            productHandle: null,
            productTitle: h.label || "Hamper item",
            amount: null,
            unit: null,
            sizeLabel: "",
            qty: count,
            other: true,
          })
        }
      }
      continue
    }
    const size = parseSize(l.variant_title) ?? parseSize(l.line_title)
    items.push({
      source: "order",
      sourceId: l.order_id,
      variantId: l.product_id ? l.variant_id : null,
      productHandle: l.handle ?? null,
      productTitle: l.product_title ?? l.line_title,
      amount: size?.amount ?? null,
      unit: size?.unit ?? null,
      sizeLabel: l.variant_title ?? l.line_title,
      qty,
    })
  }

  if (opts.batched) return items

  const { rows: samples } = await db.query(
    `SELECT s.id::text AS id, s.product_handle, p.title,
            (SELECT v.title FROM product_variant v
              WHERE v.product_id = p.id AND v.deleted_at IS NULL
              ORDER BY v.created_at LIMIT 1) AS first_variant
       FROM support.sample_requests s
       LEFT JOIN product p ON p.handle = s.product_handle AND p.deleted_at IS NULL
      WHERE s.brand = 'pranajiva'
        AND s.status = ANY($1::text[])
        AND NOT EXISTS (SELECT 1 FROM pranajiva.production_batch_sources b
                         WHERE b.kind = 'sample' AND b.ref_id = s.id::text)`,
    [OPEN_SAMPLE_STATUSES]
  )
  for (const s of samples) {
    // Same unit as the product's own packs (mL for an oil), at the one sample size set on the page.
    const unit = parseSize(s.first_variant)?.unit ?? "g"
    items.push({
      source: "sample",
      sourceId: s.id,
      productHandle: s.product_handle,
      productTitle: s.title ?? s.product_handle ?? "Sample",
      amount: sampleSize,
      unit: sampleSize === null ? null : unit,
      sizeLabel: sampleSize === null ? "free sample (size not set)" : `free sample, ${sampleSize} ${unit}`,
      qty: 1,
    })
  }
  return items
}

/** What open batches still need of each raw material: reserved, so no other plan counts on it. */
export async function listReserved(db: Q = getDbPool()): Promise<Map<string, number>> {
  const { rows } = await db.query(
    `SELECT l.raw_material_id::text AS id, SUM(l.needed) AS n
       FROM pranajiva.production_batch_lines l
       JOIN pranajiva.production_batches b ON b.id = l.batch_id
      WHERE b.status = 'open' AND l.line_kind = 'material' AND l.raw_material_id IS NOT NULL
      GROUP BY 1`
  )
  return new Map(rows.map((r) => [r.id, Number(r.n)]))
}

export type LivePlan = Plan & {
  stockOn: boolean
  sampleSize: number | null
  waiting: WaitingLine[]
  waitingOrders: number
  waitingSamples: number
}

/**
 * Finished units on the shelf that no batched order is counting on, per size (Stock tracking on).
 *
 *   promised = units of open orders already in a batch − units still to be made for them
 *   free     = physical − promised (never below zero), counted (verified) sizes only
 *
 * Units an open batch has yet to make are not on the shelf yet, so they are not subtracted twice.
 */
export async function freeFinishedStock(db: Q): Promise<Map<string, number>> {
  const batched = await loadOpenDemand(db, { batched: true })
  const promised = new Map<string, number>()
  for (const it of batched) if (it.variantId && !it.other) promised.set(it.variantId, (promised.get(it.variantId) ?? 0) + it.qty)
  const { rows: notMade } = await db.query(
    `SELECT l.variant_id, SUM(l.needed)::numeric AS n
       FROM pranajiva.production_batch_lines l JOIN pranajiva.production_batches b ON b.id = l.batch_id
      WHERE b.status = 'open' AND l.line_kind = 'product' AND NOT l.done AND NOT l.for_stock AND l.variant_id IS NOT NULL
      GROUP BY 1`
  )
  for (const r of notMade) promised.set(r.variant_id, (promised.get(r.variant_id) ?? 0) - Number(r.n))
  /* Only counted (verified) sizes: an unverified opening figure may not be on the shelf, and using it
     would hide real manufacturing and buying needs. Unverified sizes count as 0 here until counted. */
  const { rows } = await db.query(
    `SELECT v.id, CASE WHEN vc.stock_verified THEN GREATEST(COALESCE(v.inventory_quantity, 0), 0) ELSE 0 END AS q
       FROM product_variant v JOIN product p ON p.id = v.product_id
       LEFT JOIN product_collection pc ON pc.id = p.collection_id
       LEFT JOIN pranajiva.variant_controls vc ON vc.variant_id = v.id
      WHERE v.deleted_at IS NULL AND (p.metadata->>'brand' = 'pranajiva' OR pc.metadata->>'brand' = 'pranajiva')`
  )
  const free = new Map<string, number>()
  for (const r of rows) free.set(r.id, Math.max(0, Number(r.q) - Math.max(0, promised.get(r.id) ?? 0)))
  return free
}

/** Packaging items per unit, per size. Empty before the migration. */
export async function listPackaging(db: Q): Promise<Map<string, { rawMaterialId: string; qtyPerUnit: number }[]>> {
  const out = new Map<string, { rawMaterialId: string; qtyPerUnit: number }[]>()
  const exists = await db.query(`SELECT to_regclass('pranajiva.variant_packaging')::text AS t`)
  if (!exists.rows[0]?.t) return out
  const { rows } = await db.query(`SELECT variant_id, raw_material_id::text AS mid, qty_per_unit FROM pranajiva.variant_packaging`)
  for (const r of rows) {
    const list = out.get(r.variant_id) ?? []
    list.push({ rawMaterialId: r.mid, qtyPerUnit: Number(r.qty_per_unit) })
    out.set(r.variant_id, list)
  }
  return out
}

/** Resolve make-for-stock requests into plan extras (title, size, pack amount). */
export async function resolveExtras(db: Q, wanted: { variantId: string; qty: number }[]): Promise<StockExtra[]> {
  const ok = wanted.filter((w) => w.variantId && Number.isInteger(w.qty) && w.qty > 0 && w.qty <= 10000)
  if (!ok.length) return []
  const { rows } = await db.query(
    `SELECT v.id, v.title AS variant_title, p.handle, p.title AS product_title
       FROM product_variant v JOIN product p ON p.id = v.product_id
      WHERE v.id = ANY($1::text[]) AND v.deleted_at IS NULL`,
    [ok.map((w) => w.variantId)]
  )
  const by = new Map(rows.map((r) => [r.id, r]))
  return ok.flatMap((w) => {
    const r = by.get(w.variantId)
    if (!r) return []
    const size = parseSize(r.variant_title)
    return [{ variantId: w.variantId, productHandle: r.handle, productTitle: r.product_title, sizeLabel: r.variant_title, amount: size?.amount ?? null, unit: size?.unit ?? null, qty: w.qty }]
  })
}

async function computeLivePlan(db: Q, extras: StockExtra[] = []): Promise<LivePlan & { readyItems: DemandItem[] }> {
  // One after another: inside startBatch these share a single transaction's connection.
  const items = await loadOpenDemand(db)
  const recipes = await listRecipes(db)
  const materials = await listMaterials(db)
  const sampleSize = await getSampleSize(db)
  const reserved = await listReserved(db)
  const split = splitBySetup(items, recipes)
  const stockOn = await stockTrackingOn(db)
  const options: PlanOptions = { packaging: await listPackaging(db) }
  if (stockOn) {
    options.freeStock = await freeFinishedStock(db)
    options.extras = extras
  }
  return {
    ...buildPlan(split.ready, recipes, materials, reserved, options),
    stockOn,
    sampleSize,
    waiting: split.waiting,
    waitingOrders: split.waitingOrders,
    waitingSamples: split.waitingSamples,
    readyItems: split.ready,
  }
}

export async function loadLivePlan(): Promise<LivePlan> {
  const { readyItems, ...plan } = await computeLivePlan(getDbPool())
  return plan
}

export interface BatchLine {
  id: string
  variantId: string | null
  forStock: boolean
  fromStock: number
  kind: "material" | "product" | "other"
  label: string
  unit: string
  needed: number
  inStockThen: number
  toBuy: number
  received: number
  done: boolean
  doneBy: string | null
  doneAt: string | null
}

export interface Batch {
  id: string
  number: number
  status: "open" | "completed"
  createdBy: string | null
  createdAt: string
  completedAt: string | null
  completedBy: string | null
  cancelledAt: string | null
  orders: number
  samples: number
  lines: BatchLine[]
}

export async function listBatches(): Promise<{ open: Batch[]; recent: Batch[] }> {
  /* Cancelled batches are kept as records (and show in recent), but their orders and samples are
     freed, so the source counts below are what the batch covered while it was open. */
  const db = getDbPool()
  const { rows: batches } = await db.query(
    `SELECT b.id::text, b.number, b.status, b.created_by, b.created_at, b.completed_at, b.completed_by, b.cancelled_at,
            (SELECT count(*) FROM pranajiva.production_batch_sources s WHERE s.batch_id = b.id AND s.kind = 'order')::int AS orders,
            (SELECT count(*) FROM pranajiva.production_batch_sources s WHERE s.batch_id = b.id AND s.kind = 'sample')::int AS samples
       FROM pranajiva.production_batches b
      WHERE b.status = 'open' OR COALESCE(b.completed_at, b.cancelled_at) > NOW() - INTERVAL '60 days'
      ORDER BY b.number DESC
      LIMIT 20`
  )
  const ids = batches.map((b) => b.id)
  const linesBy = new Map<string, BatchLine[]>()
  if (ids.length) {
    const { rows } = await db.query(
      `SELECT l.id::text, l.batch_id::text, l.line_kind, l.label, l.unit, l.needed, l.in_stock_then, l.to_buy, l.received,
              l.done, l.done_by, l.done_at, to_jsonb(l)->>'variant_id' AS variant_id,
              COALESCE((to_jsonb(l)->>'for_stock')::boolean, false) AS for_stock, COALESCE((to_jsonb(l)->>'from_stock')::int, 0) AS from_stock
         FROM pranajiva.production_batch_lines l
        WHERE l.batch_id = ANY($1::uuid[])
        ORDER BY l.position, l.label`,
      [ids]
    )
    for (const r of rows) {
      const list = linesBy.get(r.batch_id) ?? []
      list.push({
        id: r.id,
        variantId: r.variant_id ?? null,
        forStock: r.for_stock,
        fromStock: Number(r.from_stock),
        kind: r.line_kind,
        label: r.label,
        unit: r.unit,
        needed: Number(r.needed),
        inStockThen: Number(r.in_stock_then),
        toBuy: Number(r.to_buy),
        received: Number(r.received),
        done: r.done,
        doneBy: r.done_by,
        doneAt: r.done_at,
      })
      linesBy.set(r.batch_id, list)
    }
  }
  const all: Batch[] = batches.map((b) => ({
    id: b.id,
    number: b.number,
    status: b.status,
    createdBy: b.created_by,
    createdAt: b.created_at,
    completedAt: b.completed_at,
    completedBy: b.completed_by,
    cancelledAt: b.cancelled_at,
    orders: b.orders,
    samples: b.samples,
    lines: linesBy.get(b.id) ?? [],
  }))
  return { open: all.filter((b) => b.status === "open"), recent: all.filter((b) => b.status !== "open").slice(0, 5) }
}

// ── Writes ─────────────────────────────────────────────────────────────────────

async function inTransaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await getDbPool().connect()
  try {
    await client.query("BEGIN")
    const out = await fn(client)
    await client.query("COMMIT")
    return out
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {})
    throw e
  } finally {
    client.release()
  }
}

/**
 * Freezes every READY open order and sample (see splitBySetup) into a new batch. Recomputed here,
 * inside the transaction and under a lock, so two people pressing Start at once cannot claim the
 * same orders: the second waits, then sees the first one's claims and takes only what is left. The
 * (kind, ref_id) primary key on production_batch_sources is the backstop.
 */
export async function startBatch(
  by: string,
  forStock: { variantId: string; qty: number; reason: "replenish" | "buffer" | "campaign" }[] = []
): Promise<{ number: number; orders: number; samples: number; waiting: number }> {
  return inTransaction(async (c) => {
    await c.query(`SELECT pg_advisory_xact_lock(hashtext('pranajiva-production-batch'))`)
    const extras = await resolveExtras(c, forStock)
    const plan = await computeLivePlan(c, extras)
    const waiting = plan.waitingOrders + plan.waitingSamples
    if (!plan.readyItems.length && !(plan.stockOn && extras.length)) {
      throw new Error(
        waiting
          ? `Nothing is ready for a batch: ${waiting} order(s)/sample(s) are waiting for setup (see the list).`
          : "Nothing open to put in a batch."
      )
    }

    const { rows } = await c.query(
      `INSERT INTO pranajiva.production_batches (created_by, sample_size) VALUES ($1, $2) RETURNING id, number`,
      [by, plan.sampleSize]
    )
    const batchId = rows[0].id
    const sources = new Map<string, "order" | "sample">()
    for (const i of plan.readyItems) sources.set(`${i.source}:${i.sourceId}`, i.source)
    for (const [key, kind] of Array.from(sources.entries())) {
      await c.query(
        `INSERT INTO pranajiva.production_batch_sources (batch_id, kind, ref_id) VALUES ($1, $2, $3)`,
        [batchId, kind, key.slice(kind.length + 1)]
      )
    }
    let pos = 0
    for (const m of plan.materials) {
      await c.query(
        `INSERT INTO pranajiva.production_batch_lines
           (batch_id, line_kind, raw_material_id, label, unit, needed, in_stock_then, to_buy, position)
         VALUES ($1, 'material', $2, $3, $4, $5, $6, $7, $8)`,
        [batchId, m.rawMaterialId, m.label, m.unit, m.needed, m.inStock, m.toBuy, pos++]
      )
    }
    for (const p of plan.products) {
      if (!plan.stockOn) {
        await c.query(
          `INSERT INTO pranajiva.production_batch_lines (batch_id, line_kind, label, unit, needed, position)
           VALUES ($1, 'product', $2, 'pcs', $3, $4)`,
          [batchId, p.label, p.qty, 1000 + pos++]
        )
        continue
      }
      /* Stock tracking on: orders' units and for-stock units are separate lines, so the shelf count
         knows which made units are already promised. A line met wholly from stock is kept as a
         record (ticked), so the batch says where those units came from. */
      const forOrders = p.qty - p.forStock
      if (forOrders > 0 || p.fromStock > 0) {
        await c.query(
          `INSERT INTO pranajiva.production_batch_lines
             (batch_id, line_kind, label, unit, needed, position, variant_id, from_stock, done, done_by, done_at)
           VALUES ($1, 'product', $2, 'pcs', $3, $4, $5, $6, $7, CASE WHEN $7 THEN $8 END, CASE WHEN $7 THEN NOW() END)`,
          [batchId, p.fromStock && forOrders <= 0 ? `${p.label} (from stock)` : p.label, Math.max(0, forOrders), 1000 + pos++, p.variantId, p.fromStock, forOrders <= 0, by]
        )
      }
      if (p.forStock > 0) {
        await c.query(
          `INSERT INTO pranajiva.production_batch_lines (batch_id, line_kind, label, unit, needed, position, variant_id, for_stock)
           VALUES ($1, 'product', $2, 'pcs', $3, $4, $5, TRUE)`,
          [batchId, `${p.label} — for stock`, p.forStock, 1000 + pos++, p.variantId]
        )
      }
    }
    for (const x of forStock) {
      if (!extras.some((e) => e.variantId === x.variantId) || !plan.stockOn) continue
      await c.query(
        `INSERT INTO pranajiva.production_batch_extras (batch_id, variant_id, qty, reason, created_by) VALUES ($1, $2, $3, $4, $5)`,
        [batchId, x.variantId, x.qty, x.reason, by]
      )
    }
    for (const o of plan.others) {
      await c.query(
        `INSERT INTO pranajiva.production_batch_lines (batch_id, line_kind, label, unit, needed, position)
         VALUES ($1, 'other', $2, 'pcs', $3, $4)`,
        [batchId, o.label, o.qty, 2000 + pos++]
      )
    }
    /* Everything already met from stock and nothing to buy: the batch is complete as it starts. */
    const { rows: open } = await c.query(
      `SELECT count(*)::int AS n FROM pranajiva.production_batch_lines WHERE batch_id = $1 AND NOT done`,
      [batchId]
    )
    if (open[0].n === 0) {
      await c.query(
        `UPDATE pranajiva.production_batches SET status = 'completed', completed_at = NOW(), completed_by = $2 WHERE id = $1`,
        [batchId, by]
      )
    }
    return { number: rows[0].number, orders: plan.orders, samples: plan.samples, waiting }
  })
}

/**
 * Ticks or unticks one line of an open batch.
 *
 * - A raw material line records the quantity actually received (default: the amount to buy) and adds
 *   it to stock straight away, so a purchase is accounted for even if the batch is cancelled later.
 *   Unticking takes that same quantity back out.
 * - Repeating a tick changes nothing: the line row is locked and only a real change is applied.
 * - When the last line is ticked the batch completes and what it used is deducted from stock. That
 *   happens exactly once: the batch row is locked and only an open batch can complete; a repeated
 *   final tick on a completed batch is a no-op.
 */
export async function setLineDone(
  lineId: string,
  done: boolean,
  by: string,
  received?: number
): Promise<{ completed: number | null; changed: boolean }> {
  return inTransaction(async (c) => {
    const { rows: b } = await c.query(
      `SELECT b.id::text, b.number, b.status
         FROM pranajiva.production_batches b
        WHERE b.id = (SELECT batch_id FROM pranajiva.production_batch_lines WHERE id = $1::uuid)
          FOR UPDATE`,
      [lineId]
    )
    const batch = b[0]
    if (!batch) throw new Error("That line no longer exists.")
    if (batch.status === "completed" && done) return { completed: null, changed: false }
    if (batch.status !== "open") throw new Error(`This batch is already ${batch.status}.`)

    const { rows: l } = await c.query(
      `SELECT l.line_kind, l.raw_material_id::text AS mid, l.to_buy, l.received, l.done, l.needed,
              to_jsonb(l)->>'variant_id' AS variant_id
         FROM pranajiva.production_batch_lines l WHERE l.id = $1::uuid FOR UPDATE`,
      [lineId]
    )
    const line = l[0]
    if (line.done === done) return { completed: null, changed: false }

    /* Made and packed (Stock tracking on): the units join physical stock now, once per tick. An
       untick takes them back out, unless they have already left (dispatched) — then it is refused. */
    if (line.line_kind === "product" && line.variant_id && Number(line.needed) > 0 && (await stockTrackingOn(c))) {
      const { rows: seq } = await c.query(
        `SELECT count(*)::int AS n FROM pranajiva.stock_movements WHERE source_kind = 'batch_line' AND source_id = $1`,
        [lineId]
      )
      try {
        await c.query(`SAVEPOINT made`)
        await c.query(`SELECT pranajiva.stock_move($1, $2, 'production', 'batch_line', $3, $4, $5, $6)`, [
          line.variant_id,
          done ? Number(line.needed) : -Number(line.needed),
          lineId,
          `production:${lineId}:${seq[0].n}`,
          done ? `Batch ${batch.number}: made` : `Batch ${batch.number}: tick undone`,
          by,
        ])
        await c.query(`RELEASE SAVEPOINT made`)
      } catch (e: any) {
        await c.query(`ROLLBACK TO SAVEPOINT made`)
        if (e?.code === "23514") throw new Error("Those units have already left stock (dispatched), so the tick cannot be undone. Correct stock on the Stock page instead.")
        throw e
      }
    }

    let qty = 0
    if (line.line_kind === "material" && line.mid) {
      if (done) {
        qty = received ?? Number(line.to_buy)
        if (!Number.isFinite(qty) || qty < 0) throw new Error("Received quantity must be 0 or more.")
        await c.query(
          `UPDATE pranajiva.raw_materials SET in_stock = in_stock + $2, updated_by = $3, updated_at = NOW() WHERE id = $1::uuid`,
          [line.mid, qty, by]
        )
      } else {
        await c.query(
          `UPDATE pranajiva.raw_materials SET in_stock = GREATEST(in_stock - $2, 0), updated_by = $3, updated_at = NOW() WHERE id = $1::uuid`,
          [line.mid, Number(line.received), by]
        )
      }
    }
    // Tick and received quantity change together (a line holds a receipt only while ticked).
    await c.query(
      `UPDATE pranajiva.production_batch_lines
          SET done = $2, received = $4,
              done_by = CASE WHEN $2 THEN $3 ELSE NULL END, done_at = CASE WHEN $2 THEN NOW() ELSE NULL END
        WHERE id = $1::uuid`,
      [lineId, done, by, done ? qty : 0]
    )

    const { rows: left } = await c.query(
      `SELECT count(*)::int AS n FROM pranajiva.production_batch_lines WHERE batch_id = $1::uuid AND NOT done`,
      [batch.id]
    )
    if (left[0].n > 0) return { completed: null, changed: true }

    // Last line: take what the batch used out of stock, once. Receipts are already in stock.
    await c.query(
      `UPDATE pranajiva.raw_materials m
          SET in_stock = GREATEST(m.in_stock - u.used, 0), updated_by = $2, updated_at = NOW()
         FROM (SELECT raw_material_id, SUM(needed) AS used
                 FROM pranajiva.production_batch_lines
                WHERE batch_id = $1::uuid AND line_kind = 'material' AND raw_material_id IS NOT NULL
                GROUP BY raw_material_id) u
        WHERE u.raw_material_id = m.id`,
      [batch.id, by]
    )
    await c.query(
      `UPDATE pranajiva.production_batches SET status = 'completed', completed_at = NOW(), completed_by = $2
        WHERE id = $1::uuid AND status = 'open'`,
      [batch.id, by]
    )
    return { completed: batch.number, changed: true }
  })
}

/**
 * Cancels an open batch. Its orders and samples go back to the open list; the batch and its lines
 * stay as a record. Stock is left as it is, including anything already received for it.
 */
export async function cancelBatch(batchId: string, by: string): Promise<void> {
  await inTransaction(async (c) => {
    const { rowCount } = await c.query(
      `UPDATE pranajiva.production_batches SET status = 'cancelled', cancelled_at = NOW(), cancelled_by = $2
        WHERE id = $1::uuid AND status = 'open'`,
      [batchId, by]
    )
    if (!rowCount) throw new Error("Only an open batch can be cancelled.")
    await c.query(`DELETE FROM pranajiva.production_batch_sources WHERE batch_id = $1::uuid`, [batchId])
  })
}

export async function saveSampleSize(size: number | null, by: string): Promise<void> {
  await getDbPool().query(
    `INSERT INTO pranajiva.production_settings (brand, sample_size, updated_by, updated_at)
     VALUES ('pranajiva', $1, $2, NOW())
     ON CONFLICT (brand) DO UPDATE SET sample_size = EXCLUDED.sample_size, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [size, by]
  )
}

/**
 * `unitCostPaise` is per g, mL or piece (the screen takes ₹ per kg, L or piece and converts).
 * undefined leaves the cost as it is; null clears it to "not known".
 */
export async function saveMaterial(
  input: { id?: string; name: string; unit: Unit; inStock: number; unitCostPaise?: number | null },
  by: string
): Promise<void> {
  const db = getDbPool()
  let id = input.id
  if (id) {
    await db.query(
      `UPDATE pranajiva.raw_materials SET name = $2, unit = $3, in_stock = $4, updated_by = $5, updated_at = NOW()
        WHERE id = $1::uuid`,
      [id, input.name, input.unit, input.inStock, by]
    )
  } else {
    const { rows } = await db.query(
      `INSERT INTO pranajiva.raw_materials (name, unit, in_stock, created_by, updated_by) VALUES ($1, $2, $3, $4, $4) RETURNING id::text`,
      [input.name, input.unit, input.inStock, by]
    )
    id = rows[0].id
  }
  if (input.unitCostPaise !== undefined) {
    await db.query(
      `UPDATE pranajiva.raw_materials SET unit_cost_paise = $2, cost_updated_by = $3, cost_updated_at = NOW() WHERE id = $1::uuid`,
      [id, input.unitCostPaise, by]
    )
  }
}

export interface PlanningSettings {
  dailyCapacityUnits: number | null
  fulfilmentTargetDays: number | null
}

export async function getPlanningSettings(db: Q = getDbPool()): Promise<PlanningSettings> {
  try {
    const { rows } = await db.query(
      `SELECT daily_capacity_units, fulfilment_target_days FROM pranajiva.production_settings WHERE brand = 'pranajiva'`
    )
    return {
      dailyCapacityUnits: rows[0]?.daily_capacity_units ?? null,
      fulfilmentTargetDays: rows[0]?.fulfilment_target_days ?? null,
    }
  } catch {
    return { dailyCapacityUnits: null, fulfilmentTargetDays: null }
  }
}

export async function savePlanningSettings(input: PlanningSettings, by: string): Promise<void> {
  await getDbPool().query(
    `INSERT INTO pranajiva.production_settings (brand, daily_capacity_units, fulfilment_target_days, updated_by, updated_at)
     VALUES ('pranajiva', $1, $2, $3, NOW())
     ON CONFLICT (brand) DO UPDATE SET daily_capacity_units = EXCLUDED.daily_capacity_units,
       fulfilment_target_days = EXCLUDED.fulfilment_target_days, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [input.dailyCapacityUnits, input.fulfilmentTargetDays, by]
  )
}

/** Sizes below their target stock (Stock tracking on), as suggestions for making for stock. */
export async function belowTarget(db: Q = getDbPool()): Promise<{ variantId: string; label: string; physical: number; free: number; target: number; suggest: number }[]> {
  if (!(await stockTrackingOn(db))) return []
  const free = await freeFinishedStock(db)
  const { rows } = await db.query(
    `SELECT vc.variant_id, vc.target_stock, v.title AS variant_title, p.title AS product_title,
            GREATEST(COALESCE(v.inventory_quantity, 0), 0) AS physical
       FROM pranajiva.variant_controls vc JOIN product_variant v ON v.id = vc.variant_id JOIN product p ON p.id = v.product_id
      WHERE vc.target_stock IS NOT NULL AND vc.target_stock > 0 AND v.deleted_at IS NULL`
  )
  return rows
    .map((r) => {
      const f = free.get(r.variant_id) ?? 0
      return { variantId: r.variant_id, label: `${plainName(r.product_title)} — ${r.variant_title}`, physical: Number(r.physical), free: f, target: Number(r.target_stock), suggest: Math.max(0, Number(r.target_stock) - f) }
    })
    .filter((r) => r.suggest > 0)
    .sort((a, b) => a.label.localeCompare(b.label))
}

export async function deleteMaterial(id: string): Promise<void> {
  await getDbPool().query(`DELETE FROM pranajiva.raw_materials WHERE id = $1::uuid`, [id])
}

export async function saveRecipe(
  input: { productHandle: string; lossPercent: number; items: { rawMaterialId: string; percent: number }[] },
  by: string
): Promise<void> {
  await inTransaction(async (c) => {
    await c.query(
      `INSERT INTO pranajiva.recipe_products (product_handle, loss_percent, updated_by, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (product_handle) DO UPDATE SET loss_percent = EXCLUDED.loss_percent, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [input.productHandle, input.lossPercent, by]
    )
    await c.query(`DELETE FROM pranajiva.recipe_items WHERE product_handle = $1`, [input.productHandle])
    for (const it of input.items) {
      await c.query(
        `INSERT INTO pranajiva.recipe_items (product_handle, raw_material_id, percent) VALUES ($1, $2::uuid, $3)`,
        [input.productHandle, it.rawMaterialId, it.percent]
      )
    }
  })
}

export async function deleteRecipe(productHandle: string): Promise<void> {
  await getDbPool().query(`DELETE FROM pranajiva.recipe_products WHERE product_handle = $1`, [productHandle])
}
