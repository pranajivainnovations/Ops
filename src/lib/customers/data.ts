import "server-only"

import { getDbPool } from "@/lib/db"
import { GENUINE_ORDER_SQL, IS_TEST_ORDER_SQL } from "@/lib/genuine-orders"
import { attachIntel } from "./intel-data"
import { BRAND_LABEL, type Brand, type Customer } from "./rules"

/**
 * Customers, read-only. Nothing here writes.
 *
 * One person is one row in public.customer: sign-in already resolves a mobile number to a single
 * account for both brands, so there is no second identity to build or keep in step.
 *
 * Deliberately never read: the Ritu tracker (the tracker schema), enquiry text, and cake prompts.
 */

const PHONE = `right(regexp_replace(COALESCE(c.phone, ''), '\\D', '', 'g'), 10)`

/**
 * State and district come from the pincode, not from what was typed: people write Uttar Pradesh as
 * "UP", "Uttarpradesh" and "UTTAR PRADESH". Newest order address first, then newest sample address.
 */
const CUSTOMERS_SQL = `
  WITH place AS (
    SELECT DISTINCT ON (customer_id) customer_id, pincode FROM (
      SELECT o.customer_id, o.address->>'postal_code' AS pincode, 0 AS rank, o.created_at FROM orders.orders o
      UNION ALL
      SELECT s.customer_id, s.pincode, 1, s.created_at FROM support.sample_requests s
    ) p WHERE customer_id IS NOT NULL AND pincode ~ '^[1-9][0-9]{5}$'
    ORDER BY customer_id, rank, created_at DESC
  ), geo AS (
    SELECT DISTINCT ON (d.pincode) d.pincode, initcap(d.district) AS district, initcap(d.state_name) AS state
      FROM baker_network.pincode_directory d WHERE d.pincode IN (SELECT pincode FROM place)
     ORDER BY d.pincode, d.id
  ), seen AS (
    SELECT DISTINCT mobile, CASE flow_key WHEN 'pranajiva_login' THEN 'pranajiva' ELSE 'crossfriend' END AS brand
      FROM crossfriend.otp_attempts WHERE verified_at IS NOT NULL AND flow_key IN ('pranajiva_login', 'ai_studio_login')
  )
  SELECT c.id, c.created_at, trim(concat_ws(' ', c.first_name, c.last_name)) AS name, ${PHONE} AS phone,
         CASE WHEN c.email ~ '^[0-9]{10}@(mobile\\.invalid|crossfriend\\.in|pranajiva\\.in)$' THEN '' ELSE COALESCE(c.email, '') END AS email,
         place.pincode, geo.district, geo.state,
         (EXISTS (SELECT 1 FROM seen WHERE seen.mobile = ${PHONE} AND seen.brand = 'pranajiva')
           OR EXISTS (SELECT 1 FROM orders.orders o WHERE o.customer_id = c.id AND o.brand = 'pranajiva')
           OR EXISTS (SELECT 1 FROM support.sample_requests s WHERE s.customer_id = c.id AND s.brand = 'pranajiva')) AS on_pranajiva,
         (EXISTS (SELECT 1 FROM seen WHERE seen.mobile = ${PHONE} AND seen.brand = 'crossfriend')
           OR EXISTS (SELECT 1 FROM orders.orders o WHERE o.customer_id = c.id AND o.brand = 'crossfriend')
           OR EXISTS (SELECT 1 FROM ai_studio.generations g WHERE g.customer_id = c.id)) AS on_crossfriend,
         (EXISTS (SELECT 1 FROM support.sample_requests s WHERE s.customer_id = c.id AND s.brand = 'pranajiva' AND s.marketing_opt_in)
           OR EXISTS (SELECT 1 FROM support.newsletter_subscribers n WHERE n.customer_id = c.id AND n.brand = 'pranajiva' AND n.unsubscribed_at IS NULL)) AS ok_pranajiva,
         (EXISTS (SELECT 1 FROM crossfriend.push_subscribers p WHERE p.customer_id = c.id AND p.consented_at IS NOT NULL AND p.revoked_at IS NULL AND p.failed_at IS NULL)
           OR EXISTS (SELECT 1 FROM support.newsletter_subscribers n WHERE n.customer_id = c.id AND n.brand = 'crossfriend' AND n.unsubscribed_at IS NULL)) AS ok_crossfriend
    FROM public.customer c
    LEFT JOIN place ON place.customer_id = c.id
    LEFT JOIN geo ON geo.pincode = place.pincode
   WHERE c.deleted_at IS NULL
   ORDER BY c.created_at DESC`

const ORDERS_SQL = `
  SELECT o.id::text, o.display_id, o.customer_id, o.brand, o.created_at, o.payable_paise,
         ${IS_TEST_ORDER_SQL} AS test, ${GENUINE_ORDER_SQL} AS genuine
    FROM orders.orders o WHERE o.customer_id IS NOT NULL`

const SAMPLES_SQL = `
  SELECT customer_id, product_handle, created_at, dispatched_at, delivered_at,
         (released_at IS NOT NULL OR status IN ('rejected', 'cancelled')) AS released
    FROM support.sample_requests WHERE customer_id IS NOT NULL`

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null)

export async function loadCustomers(): Promise<Customer[]> {
  const db = getDbPool()
  const [people, orders, samples] = await Promise.all([db.query(CUSTOMERS_SQL), db.query(ORDERS_SQL), db.query(SAMPLES_SQL)])
  const byId = new Map<string, Customer>()
  for (const r of people.rows) {
    const brands: Brand[] = []
    if (r.on_crossfriend) brands.push("crossfriend")
    if (r.on_pranajiva) brands.push("pranajiva")
    byId.set(r.id, {
      id: r.id,
      joinedAt: iso(r.created_at)!,
      name: r.name ?? "",
      phone: /^\d{10}$/.test(r.phone) ? r.phone : "",
      email: r.email,
      brands,
      pincode: r.pincode ?? null,
      district: r.district ?? null,
      state: r.state ?? null,
      orders: [],
      samples: [],
      consent: { crossfriend: r.ok_crossfriend === true, pranajiva: r.ok_pranajiva === true },
    })
  }
  for (const o of orders.rows) {
    byId.get(o.customer_id)?.orders.push({
      id: o.id,
      displayId: Number(o.display_id),
      brand: o.brand,
      createdAt: iso(o.created_at)!,
      payablePaise: Number(o.payable_paise),
      test: o.test === true,
      genuine: o.genuine === true,
    })
  }
  for (const s of samples.rows) {
    byId.get(s.customer_id)?.samples.push({
      productHandle: s.product_handle,
      createdAt: iso(s.created_at)!,
      dispatchedAt: iso(s.dispatched_at),
      deliveredAt: iso(s.delivered_at),
      released: s.released === true,
    })
  }
  await attachIntel(byId)
  for (const c of byId.values()) {
    /* The permission record counts too: a yes on any channel (or the earlier form's tick) for a brand. */
    for (const p of c.permissions ?? []) if (p.allowed && p.scope === "brand") c.consent[p.brand] = true
  }
  return [...byId.values()]
}

export interface DashboardExtras {
  internalNumbers: Set<string>
  requests: number
  requestsOptedIn: number
  titles: Map<string, string>
}

export async function dashboardExtras(): Promise<DashboardExtras> {
  const db = getDbPool()
  const [nums, req, titles] = await Promise.all([
    db.query(`SELECT DISTINCT recipient_mobile AS m FROM orders.notify_rules WHERE recipient_mobile IS NOT NULL`),
    db.query(`SELECT count(*)::int AS n, count(*) FILTER (WHERE marketing_opt_in)::int AS yes FROM support.sample_requests`),
    db.query(`SELECT handle, title FROM public.product WHERE deleted_at IS NULL AND handle IN (SELECT product_handle FROM support.sample_requests)`),
  ])
  return {
    internalNumbers: new Set(nums.rows.map((r) => String(r.m).replace(/\D/g, "").slice(-10))),
    requests: req.rows[0].n,
    requestsOptedIn: req.rows[0].yes,
    titles: new Map(titles.rows.map((r) => [r.handle, String(r.title).replace(/^PranaJiva\s+/i, "")])),
  }
}

export interface TimelineItem {
  at: string
  what: string
  detail?: string
  brand: Brand | null
  href?: string
}

const ORDER_STATUS: Record<string, string> = {
  accepted: "accepted",
  making: "being made",
  out_for_delivery: "sent out",
  delivered: "delivered",
  cancelled: "cancelled",
  paid: "paid",
}
const rupees = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`

export async function customerTimeline(c: Customer): Promise<TimelineItem[]> {
  const db = getDbPool()
  const [signIns, orders, events, samples, credit, emails, asks, cakes] = await Promise.all([
    db.query(
      `SELECT verified_at AS at, flow_key FROM crossfriend.otp_attempts
        WHERE mobile = $1 AND $1 <> '' AND verified_at IS NOT NULL ORDER BY verified_at DESC LIMIT 100`,
      [c.phone]
    ),
    db.query(
      `SELECT o.id::text, o.display_id, o.brand, o.created_at AS at, o.payable_paise, o.payment_method, ${IS_TEST_ORDER_SQL} AS test,
              (SELECT string_agg(i.title || CASE WHEN i.qty > 1 THEN ' × ' || i.qty ELSE '' END, ', ') FROM orders.order_items i WHERE i.order_id = o.id) AS items
         FROM orders.orders o WHERE o.customer_id = $1`,
      [c.id]
    ),
    db.query(
      `SELECT o.id::text, o.display_id, o.brand, e.status, e.at FROM orders.order_events e JOIN orders.orders o ON o.id = e.order_id
        WHERE o.customer_id = $1 AND e.status <> 'placed'`,
      [c.id]
    ),
    db.query(
      `SELECT product_handle, status, created_at, dispatched_at, delivered_at, cancelled_at, released_at FROM support.sample_requests WHERE customer_id = $1`,
      [c.id]
    ),
    db.query(`SELECT entry_type, amount_paise, brand, created_at AS at FROM wallet.entries WHERE customer_id = $1`, [c.id]),
    db.query(`SELECT brand, created_at AS at, unsubscribed_at FROM support.newsletter_subscribers WHERE customer_id = $1`, [c.id]),
    db.query(`SELECT brand, created_at AS at FROM support.enquiries WHERE customer_id = $1`, [c.id]),
    db.query(
      `SELECT max(created_at) AS at, count(*)::int AS n FROM ai_studio.generations WHERE customer_id = $1 GROUP BY (created_at AT TIME ZONE 'Asia/Kolkata')::date`,
      [c.id]
    ),
  ])

  const out: TimelineItem[] = [{ at: c.joinedAt, what: "Joined", brand: null }]
  const add = (at: unknown, what: string, brand: Brand | null, detail?: string | null, href?: string) => {
    const t = iso(at)
    if (t) out.push({ at: t, what, brand, detail: detail || undefined, href })
  }
  const orderLink = (brand: string, id: string) => (brand === "pranajiva" ? `/pranajiva/orders/${id}` : "/orders/live")

  for (const r of signIns.rows) {
    const b: Brand = r.flow_key === "pranajiva_login" ? "pranajiva" : "crossfriend"
    add(r.at, `Signed in to ${BRAND_LABEL[b]}`, b)
  }
  for (const r of orders.rows) {
    const money = `${rupees(Number(r.payable_paise))}, ${r.payment_method === "cod" ? "cash on delivery" : "online payment"}`
    add(r.at, `Placed order #${r.display_id}${r.test ? " (test order)" : ""}`, r.brand, r.items ? `${money} · ${r.items}` : money, orderLink(r.brand, r.id))
  }
  for (const r of events.rows) {
    add(r.at, `Order #${r.display_id} ${ORDER_STATUS[r.status] ?? r.status.replace(/_/g, " ")}`, r.brand, null, orderLink(r.brand, r.id))
  }
  for (const r of samples.rows) {
    add(r.created_at, "Asked for a free sample", "pranajiva", r.product_handle.replace(/-/g, " "))
    add(r.dispatched_at, "Sample posted", "pranajiva")
    add(r.delivered_at, "Sample delivered", "pranajiva")
    add(r.cancelled_at ?? r.released_at, r.status === "rejected" ? "Sample declined" : "Sample cancelled", "pranajiva")
  }
  for (const r of credit.rows) add(r.at, `Wallet: ${String(r.entry_type).replace(/_/g, " ")}`, r.brand ?? null, rupees(Number(r.amount_paise)))
  for (const r of emails.rows) {
    add(r.at, "Signed up for emails", r.brand)
    add(r.unsubscribed_at, "Stopped emails", r.brand)
  }
  for (const r of asks.rows) add(r.at, "Sent an enquiry", r.brand)
  for (const r of cakes.rows) add(r.at, `Made ${r.n} AI cake design${r.n === 1 ? "" : "s"}`, "crossfriend")

  return out.sort((a, b) => b.at.localeCompare(a.at))
}
