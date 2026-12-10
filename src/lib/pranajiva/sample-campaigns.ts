import { getDbPool } from "@/lib/db"
import { buildReports, campaignCost, type CampaignReport, type CostReport, type ReportOrder, type ReportRequest } from "./sample-campaign-report"

/**
 * Controlled Free Samples — reading and changing campaigns from OPS.
 *
 * The storefront rules (state, dates, products, caps, one per verified mobile) are enforced by the
 * backend at request time. This file is the operator's side: set a campaign up, switch it on and
 * off, and read what it has cost and returned.
 *
 * Pausing is immediate because the backend reads the state inside the same locked transaction that
 * accepts a request. Requests already accepted are untouched by pausing or closing: they stay in the
 * samples queue and can be approved, printed, posted and delivered as normal.
 */

export type CampaignState = "active" | "paused" | "closed"

export interface Campaign {
  id: string
  name: string
  ref: string
  offerText: string
  state: CampaignState
  totalCap: number | null
  dailyCap: number | null
  startsOn: string | null
  endsOn: string | null
  windowDays: number
  costs: { samplePaise: number | null; packagingPaise: number | null; insertPaise: number | null; postagePaise: number | null }
  products: string[]
  activatedAt: string | null
  pausedAt: string | null
  closedAt: string | null
  updatedBy: string | null
  updatedAt: string
  /** Unreleased requests — the slots in use. */
  reserved: number
  reservedToday: number
}

export async function sampleCampaignsReady(): Promise<boolean> {
  try {
    const { rows } = await getDbPool().query(`SELECT to_regclass('support.sample_campaigns')::text AS t`)
    return Boolean(rows[0]?.t)
  } catch {
    return false
  }
}

export const CAMPAIGNS_SQL = `
  SELECT c.*, c.starts_on::text AS starts_on_t, c.ends_on::text AS ends_on_t,
         ARRAY(SELECT p.product_handle FROM support.sample_campaign_products p WHERE p.campaign_id = c.id ORDER BY 1) AS products,
         (SELECT count(*)::int FROM support.sample_requests r WHERE r.campaign_id = c.id AND r.released_at IS NULL) AS reserved,
         (SELECT count(*)::int FROM support.sample_requests r WHERE r.campaign_id = c.id AND r.released_at IS NULL
             AND (r.created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date) AS reserved_today
    FROM support.sample_campaigns c
   WHERE c.brand = 'pranajiva'
   ORDER BY CASE c.state WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END, c.created_at DESC`

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v))

export async function listCampaigns(): Promise<Campaign[]> {
  const { rows } = await getDbPool().query(CAMPAIGNS_SQL)
  return rows.map((r) => ({
    id: String(r.id),
    name: r.name,
    ref: r.ref,
    offerText: r.offer_text ?? "",
    state: r.state as CampaignState,
    totalCap: num(r.total_cap),
    dailyCap: num(r.daily_cap),
    startsOn: r.starts_on_t ?? null,
    endsOn: r.ends_on_t ?? null,
    windowDays: Number(r.window_days),
    costs: {
      samplePaise: num(r.sample_cost_paise),
      packagingPaise: num(r.packaging_cost_paise),
      insertPaise: num(r.insert_cost_paise),
      postagePaise: num(r.postage_cost_paise),
    },
    products: r.products ?? [],
    activatedAt: r.activated_at ? new Date(r.activated_at).toISOString() : null,
    pausedAt: r.paused_at ? new Date(r.paused_at).toISOString() : null,
    closedAt: r.closed_at ? new Date(r.closed_at).toISOString() : null,
    updatedBy: r.updated_by ?? null,
    updatedAt: new Date(r.updated_at).toISOString(),
    reserved: Number(r.reserved),
    reservedToday: Number(r.reserved_today),
  }))
}

export interface CampaignInput {
  name: string
  ref: string
  offerText: string
  totalCap: number | null
  dailyCap: number | null
  startsOn: string | null
  endsOn: string | null
  windowDays: number
  samplePaise: number | null
  packagingPaise: number | null
  insertPaise: number | null
  postagePaise: number | null
  products: string[]
}

export const INSERT_CAMPAIGN_SQL = `
  INSERT INTO support.sample_campaigns
    (name, ref, offer_text, state, total_cap, daily_cap, starts_on, ends_on, window_days,
     sample_cost_paise, packaging_cost_paise, insert_cost_paise, postage_cost_paise, created_by, updated_by)
  VALUES ($1, $2, $3, 'paused', $4, $5, $6::date, $7::date, $8, $9, $10, $11, $12, $13, $13)
  RETURNING id::text`

export const UPDATE_CAMPAIGN_SQL = `
  UPDATE support.sample_campaigns
     SET name = $2, ref = $3, offer_text = $4, total_cap = $5, daily_cap = $6, starts_on = $7::date, ends_on = $8::date,
         window_days = $9, sample_cost_paise = $10, packaging_cost_paise = $11, insert_cost_paise = $12,
         postage_cost_paise = $13, updated_by = $14, updated_at = NOW()
   WHERE id = $1::uuid AND brand = 'pranajiva'`

/** Create (id null) or update a campaign and its product list, in one transaction. New ones start paused. */
export async function saveCampaign(id: string | null, c: CampaignInput, by: string): Promise<string> {
  const client = await getDbPool().connect()
  try {
    await client.query("BEGIN")
    const common = [c.offerText, c.totalCap, c.dailyCap, c.startsOn, c.endsOn, c.windowDays, c.samplePaise, c.packagingPaise, c.insertPaise, c.postagePaise]
    let campaignId = id
    if (campaignId) {
      const { rowCount } = await client.query(UPDATE_CAMPAIGN_SQL, [campaignId, c.name, c.ref, ...common, by])
      if (!rowCount) throw new Error("not found")
    } else {
      const { rows } = await client.query(INSERT_CAMPAIGN_SQL, [c.name, c.ref, ...common, by])
      campaignId = rows[0].id as string
    }
    await client.query(`DELETE FROM support.sample_campaign_products WHERE campaign_id = $1::uuid`, [campaignId])
    if (c.products.length) {
      await client.query(
        `INSERT INTO support.sample_campaign_products (campaign_id, product_handle) SELECT $1::uuid, unnest($2::text[])`,
        [campaignId, c.products]
      )
    }
    await client.query("COMMIT")
    return campaignId!
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw e
  } finally {
    client.release()
  }
}

export type CampaignMove = "activate" | "pause" | "resume" | "close"

/** Allowed from → to. "activate" is the first switch-on; "resume" every one after a pause. */
export const SET_STATE_SQL = `
  UPDATE support.sample_campaigns
     SET state = $2::text,
         activated_at = CASE WHEN $2::text = 'active' THEN COALESCE(activated_at, NOW()) ELSE activated_at END,
         paused_at    = CASE WHEN $2::text = 'paused' THEN NOW() ELSE paused_at END,
         closed_at    = CASE WHEN $2::text = 'closed' THEN NOW() ELSE closed_at END,
         updated_by = $3, updated_at = NOW()
   WHERE id = $1::uuid AND brand = 'pranajiva' AND state = ANY($4::text[])
   RETURNING id`

export async function setCampaignState(id: string, move: CampaignMove, by: string): Promise<boolean> {
  const [to, from] =
    move === "pause" ? ["paused", ["active"]] : move === "close" ? ["closed", ["active", "paused"]] : ["active", ["paused"]]
  const { rowCount } = await getDbPool().query(SET_STATE_SQL, [id, to, by, from])
  return Boolean(rowCount)
}

// ── Reports ──────────────────────────────────────────────────────────────────────────────────

export const REPORT_REQUESTS_SQL = `
  SELECT r.id::text, r.campaign_id::text, r.product_handle, r.phone, r.customer_id, r.created_at,
         r.dispatched_at, r.delivered_at, r.released_at, c.window_days
    FROM support.sample_requests r
    JOIN support.sample_campaigns c ON c.id = r.campaign_id
   WHERE r.brand = 'pranajiva' AND r.campaign_id IS NOT NULL`

/**
 * Genuine paid PranaJiva orders for the recipients' identities: payment confirmed, not cancelled,
 * not excluded as a test order in OPS. Identity is the ordering customer's verified mobile
 * (customer.phone, set at OTP sign-in) or their customer id — never the typed delivery phone.
 */
export const REPORT_ORDERS_SQL = `
  WITH ids AS (
    SELECT DISTINCT phone, customer_id FROM support.sample_requests WHERE campaign_id IS NOT NULL
  )
  SELECT o.id::text, o.created_at, o.customer_id,
         NULLIF(right(regexp_replace(COALESCE(cu.phone, ''), '\\D', '', 'g'), 10), '') AS phone,
         ARRAY(SELECT DISTINCT p.handle FROM orders.order_items i
                 JOIN product_variant v ON v.id = i.ref_id JOIN product p ON p.id = v.product_id
                WHERE i.order_id = o.id) AS handles
    FROM orders.orders o
    LEFT JOIN customer cu ON cu.id = o.customer_id
   WHERE o.brand = 'pranajiva'
     AND o.payment_status = 'paid'
     AND o.status <> 'cancelled'
     AND NOT EXISTS (
       SELECT 1 FROM seo.order_exclusions e JOIN seo.sites s ON s.id = e.site_id
        WHERE s.slug = 'pranajiva' AND e.order_id = o.id AND e.restored_at IS NULL)
     AND (o.customer_id IN (SELECT customer_id FROM ids WHERE customer_id IS NOT NULL)
          OR right(regexp_replace(COALESCE(cu.phone, ''), '\\D', '', 'g'), 10) IN (SELECT phone FROM ids))`

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null)

export async function campaignReports(campaigns: Campaign[], now = new Date()): Promise<Map<string, CampaignReport & { cost: CostReport }>> {
  const db = getDbPool()
  const [{ rows: rq }, { rows: od }] = await Promise.all([db.query(REPORT_REQUESTS_SQL), db.query(REPORT_ORDERS_SQL)])
  const requests: ReportRequest[] = rq.map((r) => ({
    id: r.id,
    campaignId: r.campaign_id,
    productHandle: r.product_handle,
    phone: r.phone,
    customerId: r.customer_id,
    createdAt: iso(r.created_at)!,
    dispatchedAt: iso(r.dispatched_at),
    deliveredAt: iso(r.delivered_at),
    releasedAt: iso(r.released_at),
    windowDays: Number(r.window_days),
  }))
  const orders: ReportOrder[] = od.map((o) => ({
    id: o.id,
    createdAt: iso(o.created_at)!,
    customerId: o.customer_id,
    phone: o.phone,
    handles: o.handles ?? [],
  }))
  const reports = buildReports(requests, orders, now)
  const out = new Map<string, CampaignReport & { cost: CostReport }>()
  for (const c of campaigns) {
    const rep = reports.get(c.id) ?? { campaignId: c.id, byProduct: [], total: emptyTotal(), newCustomers: 0 }
    out.set(c.id, { ...rep, cost: campaignCost(c.costs, rep.total.dispatched, rep.newCustomers) })
  }
  return out
}

function emptyTotal() {
  return {
    productHandle: "all",
    accepted: 0,
    released: 0,
    dispatched: 0,
    delivered: 0,
    newRecipients: 0,
    existingRecipients: 0,
    convertedAny: 0,
    convertedSampled: 0,
    stillInWindow: 0,
    existingRepurchased: 0,
  }
}
