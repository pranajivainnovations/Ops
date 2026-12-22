import type { PoolClient } from "pg"
import { getDbPool } from "@/lib/db"
import {
  buildPlan,
  parseSize,
  splitBySetup,
  type DemandItem,
  type Plan,
  type RawMaterial,
  type Recipe,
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

export async function listMaterials(db: Q = getDbPool()): Promise<RawMaterial[]> {
  const { rows } = await db.query(
    `SELECT id::text, name, unit, in_stock FROM pranajiva.raw_materials ORDER BY lower(name)`
  )
  return rows.map((r) => ({ id: r.id, name: r.name, unit: r.unit as Unit, inStock: Number(r.in_stock) }))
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

/** Everything open that is not in a batch yet, as one line per product pack. */
export async function loadOpenDemand(db: Q = getDbPool()): Promise<DemandItem[]> {
  const sampleSize = await getSampleSize(db)
  const items: DemandItem[] = []

  const { rows: lines } = await db.query(
    `SELECT o.id::text AS order_id, oi.qty, oi.title AS line_title,
            v.title AS variant_title, p.id AS product_id, p.handle, p.title AS product_title
       FROM orders.orders o
       JOIN orders.order_items oi ON oi.order_id = o.id
       LEFT JOIN product_variant v ON v.id = oi.ref_id
       LEFT JOIN product p ON p.id = v.product_id
      WHERE o.brand = 'pranajiva'
        AND o.status = ANY($1::text[])
        AND oi.kind = 'catalogue'
        AND NOT EXISTS (SELECT 1 FROM pranajiva.production_batch_sources s
                         WHERE s.kind = 'order' AND s.ref_id = o.id::text)`,
    [OPEN_ORDER_STATUSES]
  )

  // A hamper is made of other products: replace it with what is inside.
  const productIds = Array.from(new Set(lines.map((l) => l.product_id).filter(Boolean)))
  const contents = new Map<string, any[]>()
  if (productIds.length) {
    const { rows } = await db.query(
      `SELECT h.hamper_product_id, h.kind, h.label, h.quantity,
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
      productHandle: l.handle ?? null,
      productTitle: l.product_title ?? l.line_title,
      amount: size?.amount ?? null,
      unit: size?.unit ?? null,
      sizeLabel: l.variant_title ?? l.line_title,
      qty,
    })
  }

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
  sampleSize: number | null
  waiting: WaitingLine[]
  waitingOrders: number
  waitingSamples: number
}

async function computeLivePlan(db: Q): Promise<LivePlan & { readyItems: DemandItem[] }> {
  // One after another: inside startBatch these share a single transaction's connection.
  const items = await loadOpenDemand(db)
  const recipes = await listRecipes(db)
  const materials = await listMaterials(db)
  const sampleSize = await getSampleSize(db)
  const reserved = await listReserved(db)
  const split = splitBySetup(items, recipes)
  return {
    ...buildPlan(split.ready, recipes, materials, reserved),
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
      `SELECT id::text, batch_id::text, line_kind, label, unit, needed, in_stock_then, to_buy, received, done, done_by, done_at
         FROM pranajiva.production_batch_lines
        WHERE batch_id = ANY($1::uuid[])
        ORDER BY position, label`,
      [ids]
    )
    for (const r of rows) {
      const list = linesBy.get(r.batch_id) ?? []
      list.push({
        id: r.id,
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
export async function startBatch(by: string): Promise<{ number: number; orders: number; samples: number; waiting: number }> {
  return inTransaction(async (c) => {
    await c.query(`SELECT pg_advisory_xact_lock(hashtext('pranajiva-production-batch'))`)
    const plan = await computeLivePlan(c)
    const waiting = plan.waitingOrders + plan.waitingSamples
    if (!plan.readyItems.length) {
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
      await c.query(
        `INSERT INTO pranajiva.production_batch_lines (batch_id, line_kind, label, unit, needed, position)
         VALUES ($1, 'product', $2, 'pcs', $3, $4)`,
        [batchId, p.label, p.qty, 1000 + pos++]
      )
    }
    for (const o of plan.others) {
      await c.query(
        `INSERT INTO pranajiva.production_batch_lines (batch_id, line_kind, label, unit, needed, position)
         VALUES ($1, 'other', $2, 'pcs', $3, $4)`,
        [batchId, o.label, o.qty, 2000 + pos++]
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
      `SELECT line_kind, raw_material_id::text AS mid, to_buy, received, done
         FROM pranajiva.production_batch_lines WHERE id = $1::uuid FOR UPDATE`,
      [lineId]
    )
    const line = l[0]
    if (line.done === done) return { completed: null, changed: false }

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

export async function saveMaterial(
  input: { id?: string; name: string; unit: Unit; inStock: number },
  by: string
): Promise<void> {
  const db = getDbPool()
  if (input.id) {
    await db.query(
      `UPDATE pranajiva.raw_materials SET name = $2, unit = $3, in_stock = $4, updated_by = $5, updated_at = NOW()
        WHERE id = $1::uuid`,
      [input.id, input.name, input.unit, input.inStock, by]
    )
  } else {
    await db.query(
      `INSERT INTO pranajiva.raw_materials (name, unit, in_stock, created_by, updated_by) VALUES ($1, $2, $3, $4, $4)`,
      [input.name, input.unit, input.inStock, by]
    )
  }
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
