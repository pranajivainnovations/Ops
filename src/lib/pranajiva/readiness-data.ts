/**
 * Reads behind the readiness panel: the storefront's Merchant feed report, and the priority and
 * save-hold decisions in pranajiva.product_controls (backend migration CatalogueControls1732700000000).
 *
 * ── The feed report ───────────────────────────────────────────────────────────────────────────
 * The report is built on request and fetches every product page, so OPS keeps the last good copy for
 * ten minutes instead of asking on every screen view. When a fetch fails the last good copy is shown
 * as stale; with no copy at all the evidence is "unavailable". Neither reads as a pass
 * (lib/pranajiva/readiness.ts).
 *
 * ── Priority writes ───────────────────────────────────────────────────────────────────────────
 * Priority is OPS's own decision about a product, not a product fact, so it is written here
 * directly (the print-kit settings precedent) and never through the product record: a product save
 * would move the sitemap date and resubmit the page to Bing.
 */

import { getDbPool } from "@/lib/db"
import { BRAND_FILTER } from "@/lib/pranajiva/catalogue"
import {
  DEFAULT_PRIORITY,
  parseFeedReport,
  parsePriority,
  type FeedEvidence,
  type FeedReport,
  type Priority,
  type ReadinessProduct,
} from "@/lib/pranajiva/readiness"

const SITE_URL = (process.env.PRANAJIVA_SITE_URL || "https://pranajiva.in").replace(/\/+$/, "")
export const FEED_REPORT_URL = `${SITE_URL}/feeds/google-shopping-report.json`
const REUSE_FOR_MS = 10 * 60 * 1000
const TIMEOUT_MS = 30 * 1000

let lastGood: { report: FeedReport; fetchedAt: number } | null = null

export async function loadFeedEvidence(): Promise<FeedEvidence> {
  if (lastGood && Date.now() - lastGood.fetchedAt < REUSE_FOR_MS) return { state: "fresh", report: lastGood.report }
  let reason: string
  try {
    const res = await fetch(FEED_REPORT_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "PranaJiva OPS readiness" },
    })
    if (res.ok) {
      const report = parseFeedReport(await res.json())
      if (report) {
        lastGood = { report, fetchedAt: Date.now() }
        return { state: "fresh", report }
      }
      reason = "the report was not in the expected shape"
    } else {
      reason = `the report answered HTTP ${res.status}`
    }
  } catch (e) {
    reason = e instanceof Error && e.name === "TimeoutError" ? "the report took longer than 30 seconds" : "the storefront could not be reached"
  }
  return lastGood ? { state: "stale", report: lastGood.report, reason } : { state: "unavailable", reason }
}

export interface ProductControls {
  priority: Priority
  /** False when the product has no row and P3 is the default. */
  prioritySet: boolean
  prioritySetBy: string | null
  prioritySetAt: string | null
  saveHold: string | null
}

/** Controls for every product id given. `null` means the migration has not been applied: holds are unknown. */
export async function loadControls(productIds: string[]): Promise<Map<string, ProductControls> | null> {
  const db = getDbPool()
  const { rows: ready } = await db.query<{ t: string | null }>(`SELECT to_regclass('pranajiva.product_controls')::text AS t`)
  if (!ready[0]?.t) return null
  const { rows } = await db.query(
    `SELECT product_id, priority, priority_set_by, priority_set_at, save_hold
       FROM pranajiva.product_controls WHERE product_id = ANY($1::text[])`,
    [productIds]
  )
  const map = new Map<string, ProductControls>()
  for (const id of productIds) {
    const r = rows.find((x) => x.product_id === id)
    map.set(id, {
      priority: parsePriority(r?.priority) ?? DEFAULT_PRIORITY,
      prioritySet: Boolean(r),
      prioritySetBy: r?.priority_set_by ?? null,
      prioritySetAt: r?.priority_set_at ? new Date(r.priority_set_at).toISOString() : null,
      saveHold: r?.save_hold ?? null,
    })
  }
  return map
}

/** Records a priority and its history in one transaction. Returns false when nothing changed. */
export async function savePriority(productId: string, priority: Priority, who: string): Promise<boolean> {
  const client = await getDbPool().connect()
  try {
    await client.query("BEGIN")
    const { rows } = await client.query(
      `SELECT priority FROM pranajiva.product_controls WHERE product_id = $1 FOR UPDATE`,
      [productId]
    )
    const from = (rows[0]?.priority as string | undefined) ?? null
    if ((from ?? DEFAULT_PRIORITY) === priority && from !== null) {
      await client.query("ROLLBACK")
      return false
    }
    await client.query(
      `INSERT INTO pranajiva.product_controls (product_id, priority, priority_set_by, priority_set_at, updated_at)
       VALUES ($1, $2, $3, NOW(), NOW())
       ON CONFLICT (product_id) DO UPDATE
         SET priority = EXCLUDED.priority, priority_set_by = EXCLUDED.priority_set_by,
             priority_set_at = NOW(), updated_at = NOW()`,
      [productId, priority, who]
    )
    await client.query(
      `INSERT INTO pranajiva.product_priority_history (product_id, from_priority, to_priority, changed_by)
       VALUES ($1, $2, $3, $4)`,
      [productId, from, priority, who]
    )
    await client.query("COMMIT")
    return true
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {})
    throw e
  } finally {
    client.release()
  }
}

/** Every brand product with what the readiness rules read, for the catalogue summary. */
export async function loadReadinessProducts(): Promise<ReadinessProduct[]> {
  const db = getDbPool()
  const { rows } = await db.query(
    `SELECT p.id, p.handle, p.status, p.description, p.metadata,
            COALESCE((
              SELECT json_agg(json_build_object(
                       'id', pv.id, 'title', pv.title, 'sku', pv.sku, 'weight', pv.weight,
                       'price', (SELECT ma.amount
                                   FROM product_variant_money_amount pvma
                                   JOIN money_amount ma ON ma.id = pvma.money_amount_id
                                  WHERE pvma.variant_id = pv.id AND pvma.deleted_at IS NULL
                                    AND ma.currency_code = 'inr' AND ma.deleted_at IS NULL
                                    AND ma.price_list_id IS NULL
                                  LIMIT 1))
                     ORDER BY pv.variant_rank NULLS LAST, pv.created_at)
                FROM product_variant pv
               WHERE pv.product_id = p.id AND pv.deleted_at IS NULL), '[]'::json) AS variants
       FROM product p
      WHERE p.deleted_at IS NULL AND ${BRAND_FILTER}`
  )
  return rows.map((r) => ({
    id: r.id,
    handle: r.handle,
    status: r.status,
    description: r.description,
    metadata: (r.metadata ?? {}) as Record<string, unknown>,
    variants: (r.variants as { id: string; title: string | null; sku: string | null; weight: unknown; price: unknown }[]).map((v) => ({
      id: v.id,
      title: v.title,
      sku: v.sku,
      pricePaise: typeof v.price === "number" ? v.price : v.price == null ? null : Number(v.price),
      weightGrams: typeof v.weight === "number" && v.weight > 0 ? v.weight : null,
    })),
  }))
}
