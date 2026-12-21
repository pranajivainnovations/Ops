import "server-only"

import { getDbPool } from "@/lib/db"
import type { Joining, Permission, ScanRow, Source, Touch } from "./intel"
import type { Brand, Customer } from "./rules"

/**
 * Customer intelligence, read-only. Every table here may not exist yet (it arrives with a backend
 * migration), so each read checks first and an absent table reads as "nothing on record".
 */

const db = () => getDbPool()

async function present(names: string[]): Promise<Set<string>> {
  const { rows } = await db().query(`SELECT n FROM unnest($1::text[]) n WHERE to_regclass(n) IS NOT NULL`, [names])
  return new Set(rows.map((r) => r.n))
}

async function hasColumn(table: string, column: string): Promise<boolean> {
  const [schema, name] = table.split(".")
  const { rows } = await db().query(`SELECT 1 FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 AND column_name = $3`, [schema, name, column])
  return rows.length > 0
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null)

const src = (r: Record<string, unknown>, p: string): Source | null =>
  r[`${p}_class`]
    ? {
        cls: r[`${p}_class`] as Source["cls"],
        provider: (r[`${p}_provider`] as string) ?? null,
        host: (r[`${p}_host`] as string) ?? null,
        utmSource: (r[`${p}_utm_source`] as string) ?? null,
        medium: (r[`${p}_utm_medium`] as string) ?? null,
        content: (r[`${p}_utm_content`] as string) ?? null,
        at: iso(r[`${p}_landed_at`]),
      }
    : null

const SRC_COLS = (p: string, content = true) =>
  [`${p}_class`, `${p}_provider`, `${p}_host`, `${p}_utm_source`, `${p}_utm_medium`, `${p}_landed_at`, ...(content ? [`${p}_utm_content`] : [])].join(", ")

/** Adds joining, sources, refunds, products, QR tokens and permissions to the loaded customers. */
export async function attachIntel(byId: Map<string, Customer>): Promise<void> {
  const have = await present(["crm.customer_joining", "crm.customer_touches", "crm.consent_current", "orders.order_attribution"])
  const intel = have.has("crm.customer_touches")
  const [joining, touches, perms, attribution, refunds, handles, tokens] = await Promise.all([
    have.has("crm.customer_joining")
      ? db().query(`SELECT customer_id, joining_brand, joining_confidence, joined_at, earliest_observed_brand, earliest_observed_evidence FROM crm.customer_joining`)
      : { rows: [] },
    intel
      ? db().query(`SELECT customer_id, brand, event, event_at, ${SRC_COLS("latest")}, ${SRC_COLS("first")}, ${SRC_COLS("assist")} FROM crm.customer_touches`)
      : { rows: [] },
    have.has("crm.consent_current") ? db().query(`SELECT customer_id, brand, channel, scope, allowed, occurred_at FROM crm.consent_current`) : { rows: [] },
    have.has("orders.order_attribution")
      ? (await hasColumn("orders.order_attribution", "first_class"))
        ? db().query(`SELECT order_id::text, ${SRC_COLS("primary")}, ${SRC_COLS("first")}, ${SRC_COLS("assist")} FROM orders.order_attribution`)
        : db().query(`SELECT order_id::text, ${SRC_COLS("primary", false)}, ${SRC_COLS("assist", false)} FROM orders.order_attribution`)
      : { rows: [] },
    db().query(`SELECT order_id::text, SUM(amount_paise)::bigint AS paise FROM orders.payment_entries WHERE kind = 'refund' GROUP BY 1`).catch(() => ({ rows: [] })),
    db()
      .query(
        `SELECT DISTINCT i.order_id::text, p.handle FROM orders.order_items i
           JOIN product_variant v ON v.id = i.ref_id JOIN product p ON p.id = v.product_id
          WHERE i.kind = 'catalogue'`
      )
      .catch(() => ({ rows: [] })),
    (await hasColumn("support.sample_requests", "qr_token"))
      ? db().query(`SELECT customer_id, product_handle, created_at, qr_token FROM support.sample_requests WHERE customer_id IS NOT NULL`)
      : { rows: [] },
  ])

  for (const r of joining.rows) {
    const c = byId.get(r.customer_id)
    if (c)
      c.joining = {
        brand: r.joining_brand ?? null,
        confidence: r.joining_confidence,
        at: iso(r.joined_at),
        earliestBrand: r.earliest_observed_brand ?? null,
        earliestEvidence: r.earliest_observed_evidence ?? null,
      } satisfies Joining
  }
  for (const r of touches.rows) {
    const c = byId.get(r.customer_id)
    if (!c) continue
    ;(c.touches ??= []).push({
      brand: r.brand,
      event: r.event,
      at: iso(r.event_at)!,
      latest: src(r, "latest") ?? { cls: "not_captured", provider: null },
      first: src(r, "first"),
      assist: src(r, "assist"),
    } satisfies Touch)
  }
  for (const r of perms.rows) {
    const c = byId.get(r.customer_id)
    if (c) (c.permissions ??= []).push({ brand: r.brand, channel: r.channel, scope: r.scope, allowed: r.allowed === true, since: iso(r.occurred_at)! } satisfies Permission)
  }
  const orders = new Map([...byId.values()].flatMap((c) => c.orders.map((o) => [o.id, o] as const)))
  for (const r of attribution.rows) {
    const o = orders.get(r.order_id)
    if (o) o.source = { primary: src(r, "primary") ?? { cls: "not_captured", provider: null }, first: src(r, "first"), assist: src(r, "assist") }
  }
  for (const r of refunds.rows) {
    const o = orders.get(r.order_id)
    if (o) o.refundedPaise = Number(r.paise)
  }
  for (const r of handles.rows) {
    const o = orders.get(r.order_id)
    if (o) (o.handles ??= []).push(r.handle)
  }
  for (const r of tokens.rows) {
    const s = byId.get(r.customer_id)?.samples.find((x) => x.productHandle === r.product_handle && x.createdAt === iso(r.created_at))
    if (s) s.qrToken = r.qr_token
  }
}

/** Every QR scan, with when its parcel left us (sample posted / order sent out). */
export async function qrScans(): Promise<{ scans: ScanRow[]; tokens: Set<string> }> {
  const have = await present(["crm.qr_scans"])
  if (!have.has("crm.qr_scans")) return { scans: [], tokens: new Set() }
  const { rows } = await db().query(`
    SELECT q.token, q.parcel_kind, q.scanned_at, q.automated, q.visitor_day_hash,
           COALESCE(s.dispatched_at, s.delivered_at,
             (SELECT min(e.at) FROM orders.order_events e WHERE e.order_id = o.id AND e.status IN ('out_for_delivery', 'delivered'))) AS dispatched_at
      FROM crm.qr_scans q
      LEFT JOIN support.sample_requests s ON q.parcel_kind = 'sample' AND s.qr_token = q.token
      LEFT JOIN orders.orders o ON q.parcel_kind = 'order' AND o.qr_token = q.token`)
  const { rows: all } = await db().query(`SELECT qr_token FROM support.sample_requests WHERE qr_token IS NOT NULL UNION SELECT qr_token FROM orders.orders WHERE qr_token IS NOT NULL`)
  return {
    scans: rows.map((r) => ({
      token: r.token,
      kind: r.parcel_kind,
      scannedAt: iso(r.scanned_at)!,
      dispatchedAt: iso(r.dispatched_at),
      automated: r.automated === true,
      visitorDayHash: r.visitor_day_hash ?? null,
    })),
    tokens: new Set(all.map((r) => r.qr_token)),
  }
}

export interface WordingVersion {
  version: string
  brand: Brand
  scope: "brand" | "cross_brand"
  en: string
  hi: string
  status: "draft" | "approved" | "retired"
  approvedBy: string | null
  approvedAt: string | null
}

export async function consentWording(): Promise<WordingVersion[] | null> {
  const have = await present(["crm.consent_wording"])
  if (!have.has("crm.consent_wording")) return null
  const { rows } = await db().query(`SELECT * FROM crm.consent_wording ORDER BY brand DESC, scope, created_at`)
  return rows.map((r) => ({ version: r.version, brand: r.brand, scope: r.scope, en: r.text_en, hi: r.text_hi, status: r.status, approvedBy: r.approved_by, approvedAt: iso(r.approved_at) }))
}

export interface ConsentEvent {
  brand: Brand
  channel: string
  scope: string
  action: "granted" | "withdrawn"
  source: string
  wording: string | null
  at: string
}

export async function consentHistory(customerId: string): Promise<ConsentEvent[]> {
  const have = await present(["crm.consent_events"])
  if (!have.has("crm.consent_events")) return []
  const { rows } = await db().query(
    `SELECT brand, channel, scope, action, source, COALESCE(wording_version, CASE WHEN legacy_wording IS NOT NULL THEN 'earlier form' END) AS wording, occurred_at
       FROM crm.consent_events WHERE customer_id = $1 ORDER BY occurred_at DESC, recorded_at DESC`,
    [customerId]
  )
  return rows.map((r) => ({ brand: r.brand, channel: r.channel, scope: r.scope, action: r.action, source: r.source, wording: r.wording, at: iso(r.occurred_at)! }))
}

/** When source capture started for sign-ups and samples (first row on record), for honest "not captured" notes. */
export async function captureSince(): Promise<string | null> {
  const have = await present(["crm.customer_touches"])
  if (!have.has("crm.customer_touches")) return null
  const { rows } = await db().query(`SELECT min(event_at) AS at FROM crm.customer_touches`)
  return iso(rows[0]?.at)
}

/**
 * Approve one draft of the permission wording. This is what publishes it: the storefronts show a
 * permission box only once a brand has approved wording. The version it replaces is retired in the
 * same transaction, so each brand and scope has at most one approved version. Approved text is never
 * edited: a change is a new version, so every recorded "yes" keeps the exact words it was given to.
 */
export async function approveWording(version: string, by: string): Promise<"approved" | "not_draft" | "missing"> {
  const client = await db().connect()
  try {
    await client.query("BEGIN")
    const { rows } = await client.query(`SELECT brand, scope, status FROM crm.consent_wording WHERE version = $1 FOR UPDATE`, [version])
    if (!rows.length) {
      await client.query("ROLLBACK")
      return "missing"
    }
    if (rows[0].status !== "draft") {
      await client.query("ROLLBACK")
      return "not_draft"
    }
    await client.query(`UPDATE crm.consent_wording SET status = 'retired' WHERE brand = $1 AND scope = $2 AND status = 'approved'`, [rows[0].brand, rows[0].scope])
    await client.query(`UPDATE crm.consent_wording SET status = 'approved', approved_by = $2, approved_at = now() WHERE version = $1`, [version, by])
    await client.query("COMMIT")
    return "approved"
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {})
    throw e
  } finally {
    client.release()
  }
}

/** How many customers currently allow each brand × channel × scope (the ledger's latest state). */
export async function permissionCounts(): Promise<Array<{ brand: Brand; channel: string; scope: string; allowed: number; withdrawn: number }> | null> {
  const have = await present(["crm.consent_current"])
  if (!have.has("crm.consent_current")) return null
  const { rows } = await db().query(
    `SELECT brand, channel, scope,
            count(*) FILTER (WHERE action = 'granted')::int AS allowed,
            count(*) FILTER (WHERE action = 'withdrawn')::int AS withdrawn
       FROM crm.consent_current GROUP BY 1, 2, 3 ORDER BY 1 DESC, 3, 2`
  )
  return rows
}
