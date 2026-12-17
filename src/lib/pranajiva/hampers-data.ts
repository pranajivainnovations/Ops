/**
 * PranaJiva gift hampers — reads and writes. Rules: hampers.ts. Tables (backend migration
 * 1733300000000): pranajiva.hamper_items, hamper_controls, hamper_changes. Every write logs its
 * before and after in hamper_changes in the same transaction.
 *
 * The hamper's own price and the packs' prices are read from the catalogue, never written here.
 * pranajiva.in reads the result through GET /store/pranajiva/hampers.
 */

import { getDbPool } from "@/lib/db"
import { BRAND_FILTER } from "@/lib/pranajiva/catalogue"
import { checkLines, normaliseLines, type LineInput, type PackOption } from "@/lib/pranajiva/hampers"

export interface Actor {
  id: string
  email: string | null
}

export class HamperError extends Error {}

export interface HamperRow {
  id: string
  handle: string
  title: string
  published: boolean
  pricePaise: number | null
  lines: LineInput[]
  showSavings: boolean
  checkedAt: string | null
  checkedBy: string | null
}

const INR_PRICE = (variant: string) => `(SELECT ma.amount FROM product_variant_money_amount pvma
    JOIN money_amount ma ON ma.id = pvma.money_amount_id AND ma.deleted_at IS NULL
   WHERE pvma.variant_id = ${variant} AND pvma.deleted_at IS NULL
     AND ma.currency_code = 'inr' AND ma.region_id IS NULL AND ma.price_list_id IS NULL
   LIMIT 1)`

export async function hampersReady(): Promise<boolean> {
  const { rows } = await getDbPool().query(`SELECT to_regclass('pranajiva.hamper_items')::text AS t`)
  return Boolean(rows[0]?.t)
}

/** Every gift hamper with its contents and savings setting. */
export async function loadHampers(): Promise<HamperRow[]> {
  const db = getDbPool()
  const { rows: hampers } = await db.query(
    `SELECT p.id, p.handle, p.title, p.status,
            ${INR_PRICE("hv.id")} AS price
       FROM product p
       JOIN product_collection pc ON pc.id = p.collection_id AND pc.handle = 'gift-hampers'
       LEFT JOIN LATERAL (SELECT v.id FROM product_variant v WHERE v.product_id = p.id AND v.deleted_at IS NULL
                           ORDER BY v.variant_rank NULLS LAST, v.created_at LIMIT 1) hv ON TRUE
      WHERE p.deleted_at IS NULL
      ORDER BY p.title`
  )
  const { rows: items } = await db.query(
    `SELECT hamper_product_id, kind, variant_id, label, quantity FROM pranajiva.hamper_items ORDER BY position, created_at`
  )
  const { rows: controls } = await db.query(`SELECT hamper_product_id, show_savings, checked_at, checked_by FROM pranajiva.hamper_controls`)
  const ctl = new Map(controls.map((c) => [c.hamper_product_id, c]))
  return hampers.map((h) => {
    const c = ctl.get(h.id)
    return {
      id: h.id,
      handle: h.handle,
      title: String(h.title ?? "").replace(/^PranaJiva\s+/i, ""),
      published: h.status === "published",
      pricePaise: h.price === null || h.price === undefined ? null : Number(h.price),
      lines: items
        .filter((i) => i.hamper_product_id === h.id)
        .map((i) => ({ kind: i.kind, variantId: i.variant_id, label: i.label, quantity: Number(i.quantity) })),
      showSavings: Boolean(c?.show_savings),
      checkedAt: c?.checked_at ? new Date(c.checked_at).toISOString() : null,
      checkedBy: c?.checked_by ?? null,
    }
  })
}

/** Every pack of every PranaJiva product that is not itself a hamper, with its live INR price. */
export async function packOptions(): Promise<PackOption[]> {
  const { rows } = await getDbPool().query(
    `SELECT v.id AS variant_id, p.title AS product_title, v.title AS variant_title, p.status,
            (v.manage_inventory IS FALSE OR v.allow_backorder IS TRUE OR COALESCE(v.inventory_quantity, 0) > 0) AS in_stock,
            ${INR_PRICE("v.id")} AS price
       FROM product p
       JOIN product_variant v ON v.product_id = p.id AND v.deleted_at IS NULL
       LEFT JOIN product_collection pc ON pc.id = p.collection_id
      WHERE p.deleted_at IS NULL AND ${BRAND_FILTER} AND COALESCE(pc.handle, '') <> 'gift-hampers'
      ORDER BY p.title, v.variant_rank NULLS LAST, v.created_at`
  )
  return rows.map((r) => ({
    variantId: r.variant_id,
    productTitle: String(r.product_title ?? "").replace(/^PranaJiva\s+/i, ""),
    variantTitle: String(r.variant_title ?? ""),
    unitPaise: r.price === null || r.price === undefined ? null : Number(r.price),
    published: r.status === "published",
    inStock: r.in_stock !== false,
  }))
}

export async function recentHamperChanges(limit = 20): Promise<{ at: string; hamper: string; summary: string; actor: string }[]> {
  const { rows } = await getDbPool().query(
    `SELECT c.created_at, c.summary, c.actor_email, p.title
       FROM pranajiva.hamper_changes c LEFT JOIN product p ON p.id = c.hamper_product_id
      ORDER BY c.created_at DESC LIMIT $1`,
    [limit]
  )
  return rows.map((r) => ({
    at: new Date(r.created_at).toISOString(),
    hamper: String(r.title ?? "").replace(/^PranaJiva\s+/i, ""),
    summary: r.summary,
    actor: r.actor_email ?? "",
  }))
}

async function hamperExists(id: string): Promise<string> {
  const { rows } = await getDbPool().query(
    `SELECT p.title FROM product p JOIN product_collection pc ON pc.id = p.collection_id AND pc.handle = 'gift-hampers'
      WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [id]
  )
  if (!rows[0]) throw new HamperError("That hamper no longer exists.")
  return String(rows[0].title ?? "").replace(/^PranaJiva\s+/i, "")
}

/**
 * Replaces a hamper's contents. Changing the contents switches the saving off again, because the
 * person who approved it approved the old contents.
 */
export async function saveContents(hamperId: string, raw: unknown, by: Actor): Promise<string> {
  const title = await hamperExists(hamperId)
  const lines = normaliseLines(raw)
  const problems = checkLines(lines, await packOptions())
  if (problems.length) throw new HamperError(problems.join(" "))

  const client = await getDbPool().connect()
  try {
    await client.query("BEGIN")
    const { rows: before } = await client.query(
      `SELECT kind, variant_id AS "variantId", label, quantity FROM pranajiva.hamper_items WHERE hamper_product_id = $1 ORDER BY position, created_at FOR UPDATE`,
      [hamperId]
    )
    if (JSON.stringify(before) === JSON.stringify(lines)) {
      await client.query("ROLLBACK")
      return "No change."
    }
    await client.query(`DELETE FROM pranajiva.hamper_items WHERE hamper_product_id = $1`, [hamperId])
    for (const [i, l] of lines.entries()) {
      await client.query(
        `INSERT INTO pranajiva.hamper_items (hamper_product_id, position, kind, variant_id, label, quantity)
         VALUES ($1, $2, $3, $4, COALESCE(NULLIF($5, ''), (SELECT p.title || ' — ' || v.title FROM product_variant v JOIN product p ON p.id = v.product_id WHERE v.id = $4)), $6)`,
        [hamperId, i + 1, l.kind, l.variantId, l.label, l.quantity]
      )
    }
    const { rowCount: wasOn } = await client.query(
      `UPDATE pranajiva.hamper_controls SET show_savings = FALSE, updated_at = NOW() WHERE hamper_product_id = $1 AND show_savings`,
      [hamperId]
    )
    await client.query(
      `INSERT INTO pranajiva.hamper_changes (hamper_product_id, action, summary, before, after, actor_id, actor_email)
       VALUES ($1, 'contents', $2, $3, $4, $5, $6)`,
      [hamperId, `Contents changed (${lines.length} lines)${wasOn ? "; saving switched off until checked again" : ""}.`,
        JSON.stringify(before), JSON.stringify(lines), by.id, by.email]
    )
    await client.query("COMMIT")
    return `${title}: contents saved.${wasOn ? " The saving was switched off — check the contents and switch it on again." : ""}`
  } catch (e) {
    await client.query("ROLLBACK")
    throw e
  } finally {
    client.release()
  }
}

/** Switches the "bought separately" saving on or off. On records who checked the contents. */
export async function setShowSavings(hamperId: string, show: boolean, by: Actor): Promise<string> {
  const title = await hamperExists(hamperId)
  const client = await getDbPool().connect()
  try {
    await client.query("BEGIN")
    await client.query(
      `INSERT INTO pranajiva.hamper_controls (hamper_product_id, show_savings, checked_at, checked_by, updated_at)
       VALUES ($1, $2, CASE WHEN $2 THEN NOW() END, CASE WHEN $2 THEN $3 END, NOW())
       ON CONFLICT (hamper_product_id) DO UPDATE SET show_savings = $2,
         checked_at = CASE WHEN $2 THEN NOW() ELSE pranajiva.hamper_controls.checked_at END,
         checked_by = CASE WHEN $2 THEN $3 ELSE pranajiva.hamper_controls.checked_by END,
         updated_at = NOW()`,
      [hamperId, show, by.email]
    )
    await client.query(
      `INSERT INTO pranajiva.hamper_changes (hamper_product_id, action, summary, before, after, actor_id, actor_email)
       VALUES ($1, 'savings', $2, NULL, $3, $4, $5)`,
      [hamperId, show ? "Saving switched on after checking the contents." : "Saving switched off.", JSON.stringify({ showSavings: show }), by.id, by.email]
    )
    await client.query("COMMIT")
  } catch (e) {
    await client.query("ROLLBACK")
    throw e
  } finally {
    client.release()
  }
  return show
    ? `${title}: the saving will show on pranajiva.in within five minutes, whenever every safeguard holds.`
    : `${title}: the saving is hidden.`
}
