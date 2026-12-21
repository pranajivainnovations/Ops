import { getDbPool } from "@/lib/db"
import { ist } from "@/lib/ist"
import { getOrder } from "@/lib/pranajiva/orders"

import {
  buildGuides,
  QR_TOKEN,
  EMPTY_SETTINGS,
  type CatalogueProduct,
  outstandingPaise,
  type InsertAudience,
  type InsertKind,
  type KitInsert,
  type KitItem,
  type KitRecord,
  type KitSettings,
} from "./print-kit"

/**
 * Print Kit — reading. Every query here is a SELECT; the kit never writes to an order or sample.
 *
 * Addresses come from the record itself — `orders.orders.address` is the snapshot taken when the
 * order was placed, and a sample request carries its own address columns — never from the customer
 * profile, so editing a profile later cannot change where an existing parcel goes. For the same
 * reason the delivery contact is the phone on that address, with no fallback to the profile.
 */

/** "PranaJiva Herbal Body Ubtan" → "Herbal Body Ubtan": the card is already on PranaJiva paper. */
export function plainName(title: string): string {
  return title.replace(/^\s*prana\s?jiva\s+/i, "").trim() || title
}

/** True once the migration has created the two kit tables. Until then the kit still prints, flagged. */
export async function printKitReady(): Promise<boolean> {
  try {
    const { rows } = await getDbPool().query<{ s: string | null; i: string | null }>(
      `SELECT to_regclass('pranajiva.print_kit_settings')::text AS s,
              to_regclass('pranajiva.print_kit_inserts')::text  AS i`
    )
    return Boolean(rows[0]?.s && rows[0]?.i)
  } catch {
    return false
  }
}

export const SETTINGS_SQL = `
  SELECT return_name, return_line1, return_line2, return_city, return_state, return_pincode,
         return_phone, upi_vpa, upi_payee_name, updated_by, updated_at
    FROM pranajiva.print_kit_settings WHERE brand = 'pranajiva'`

export const INSERTS_SQL = `
  SELECT id::text, kind, title, body, audience, product_handles, active, position,
         to_char(ends_on, 'YYYY-MM-DD') AS ends_on
    FROM pranajiva.print_kit_inserts
   ORDER BY position, title`

/* The writes, used by the settings screen's actions. Kept here beside the reads so one schema check
   (run inside a rolled-back transaction) covers every statement the kit uses. */
export const SAVE_SETTINGS_SQL = `
  INSERT INTO pranajiva.print_kit_settings
    (brand, return_name, return_line1, return_line2, return_city, return_state, return_pincode, return_phone,
     upi_vpa, upi_payee_name, updated_by, updated_at)
  VALUES ('pranajiva', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
  ON CONFLICT (brand) DO UPDATE SET
    return_name = EXCLUDED.return_name, return_line1 = EXCLUDED.return_line1,
    return_line2 = EXCLUDED.return_line2, return_city = EXCLUDED.return_city,
    return_state = EXCLUDED.return_state, return_pincode = EXCLUDED.return_pincode,
    return_phone = EXCLUDED.return_phone, upi_vpa = EXCLUDED.upi_vpa,
    upi_payee_name = EXCLUDED.upi_payee_name, updated_by = EXCLUDED.updated_by, updated_at = NOW()`

export const ADD_INSERT_SQL = `
  INSERT INTO pranajiva.print_kit_inserts
    (kind, title, body, audience, product_handles, active, position, ends_on, created_by, updated_by)
  VALUES ($1, $2, $3, $4, $5::text[], $6, $7, NULLIF($8, '')::date, $9, $9)
  RETURNING id::text`

export const UPDATE_INSERT_SQL = `
  UPDATE pranajiva.print_kit_inserts
     SET kind = $2, title = $3, body = $4, audience = $5, product_handles = $6::text[], active = $7,
         position = $8, ends_on = NULLIF($9, '')::date, updated_by = $10, updated_at = NOW()
   WHERE id = $1::uuid`

export const REMOVE_INSERT_SQL = `DELETE FROM pranajiva.print_kit_inserts WHERE id = $1::uuid`

export const ORDER_ITEMS_SQL = `
  SELECT i.ref_id, i.title, i.qty FROM orders.order_items i WHERE i.order_id = $1::uuid ORDER BY i.title`

export const SAMPLE_SQL = `
  SELECT s.id::text, s.name, s.phone, s.product_handle, s.address_line1, s.address_line2, s.landmark,
         s.city, s.state, s.pincode, s.status, s.created_at, p.title AS product_title,
         sc.ref AS campaign_ref,
         to_jsonb(s)->>'qr_token' AS qr_token
    FROM support.sample_requests s
    LEFT JOIN product p ON p.handle = s.product_handle AND p.deleted_at IS NULL
    LEFT JOIN support.sample_campaigns sc ON sc.id = s.campaign_id
   WHERE s.id = $1::uuid AND s.brand = 'pranajiva'`

/** Medusa variant → its product's handle and title, for matching usage cards. */
export const VARIANT_PRODUCTS_SQL = `
  SELECT v.id, p.handle, p.title
    FROM product_variant v JOIN product p ON p.id = v.product_id
   WHERE v.id = ANY($1::text[])`

/** The PranaJiva catalogue, for guide cards: a product's own directions, cautions and storage. */
export const CATALOGUE_SQL = `
  SELECT p.handle, p.title, p.metadata
    FROM product p
   WHERE p.deleted_at IS NULL AND p.metadata->>'brand' = 'pranajiva'`

async function catalogue(): Promise<CatalogueProduct[]> {
  const { rows } = await getDbPool().query(CATALOGUE_SQL)
  return rows.map((r) => ({ handle: r.handle, title: r.title, metadata: r.metadata ?? null }))
}

export async function getKitSettings(): Promise<(KitSettings & { updatedBy: string | null; updatedAt: string | null }) | null> {
  if (!(await printKitReady())) return null
  const { rows } = await getDbPool().query(SETTINGS_SQL)
  const r = rows[0]
  if (!r) return { ...EMPTY_SETTINGS, updatedBy: null, updatedAt: null }
  return {
    returnName: r.return_name ?? "",
    returnLine1: r.return_line1 ?? "",
    returnLine2: r.return_line2 ?? "",
    returnCity: r.return_city ?? "",
    returnState: r.return_state ?? "",
    returnPincode: r.return_pincode ?? "",
    returnPhone: r.return_phone ?? "",
    upiVpa: r.upi_vpa ?? "",
    upiPayeeName: r.upi_payee_name ?? "",
    updatedBy: r.updated_by ?? null,
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
  }
}

export async function listKitInserts(): Promise<KitInsert[]> {
  if (!(await printKitReady())) return []
  const { rows } = await getDbPool().query(INSERTS_SQL)
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind as InsertKind,
    title: r.title,
    body: r.body,
    audience: r.audience as InsertAudience,
    productHandles: r.product_handles ?? [],
    active: Boolean(r.active),
    position: Number(r.position),
    endsOn: r.ends_on ?? null,
  }))
}

/** The order as a kit record, or null if it is not a PranaJiva order. */
export async function orderKitRecord(id: string): Promise<KitRecord | null> {
  const order = await getOrder(id)
  if (!order) return null

  const { rows: raw } = await getDbPool().query(ORDER_ITEMS_SQL, [order.id])
  const ids = raw.map((r) => r.ref_id).filter(Boolean)
  const byVariant = new Map<string, { handle: string; title: string }>()
  if (ids.length) {
    const { rows } = await getDbPool().query(VARIANT_PRODUCTS_SQL, [ids])
    for (const r of rows) byVariant.set(r.id, { handle: r.handle, title: plainName(r.title) })
  }

  const items: KitItem[] = raw.map((r) => {
    const p = byVariant.get(r.ref_id)
    return { title: r.title, qty: Number(r.qty), handle: p?.handle ?? null, productTitle: p?.title ?? null }
  })

  const { rows: tok } = await getDbPool().query(`SELECT to_jsonb(o)->>'qr_token' AS t FROM orders.orders o WHERE o.id = $1`, [order.id])
  const { guides, gaps } = buildGuides(items, await catalogue(), "order", undefined, tok[0]?.t ?? null)

  const a = order.address ?? {}
  const ref = `#${order.displayId}`
  return {
    kind: "order",
    ref,
    refLabel: `Order ${ref}`,
    dateLabel: ist(order.createdAt, "long"),
    recipient: {
      name: [a.first_name, a.last_name].filter(Boolean).join(" ").trim(),
      line1: a.address_1 ?? "",
      line2: a.address_2 ?? "",
      landmark: "",
      city: a.city ?? "",
      state: a.province ?? "",
      pincode: a.postal_code ?? "",
      phone: a.phone ?? "",
    },
    items,
    guides,
    guideGaps: gaps,
    dueInPaise: outstandingPaise(order),
    blocked: order.status === "cancelled" ? "This order is cancelled. There is nothing to pack." : null,
  }
}

/** The sample request as a kit record. Kits are for approved (and already posted, for reprints) requests. */
/**
 * The full-size product link printed on a campaign sample's slip (and as a QR). Tagged with the
 * campaign reference only — no request id, name or number — so it identifies the campaign, not the
 * person.
 */
export function sampleFullSize(handle: string, title: string | null, campaignRef: string, token?: string | null) {
  const q = new URLSearchParams({ utm_source: "sample", utm_medium: "print_kit", utm_campaign: campaignRef })
  return {
    /* With the parcel's token: counted, then forwarded to this same page and tags (+ utm_content). */
    url: token && QR_TOKEN.test(token) ? `https://pranajiva.in/k/${token}/${encodeURIComponent(handle)}?l=full` : `https://pranajiva.in/shop/${encodeURIComponent(handle)}?${q.toString()}`,
    productName: title ? plainName(title) : handle,
    campaignRef,
  }
}

export async function sampleKitRecord(id: string): Promise<KitRecord | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { rows } = await getDbPool().query(SAMPLE_SQL, [id])
  const s = rows[0]
  if (!s) return null

  const ref = `S-${s.id.replace(/-/g, "").slice(0, 8).toUpperCase()}`
  const { guides, gaps } = buildGuides([{ handle: s.product_handle }], await catalogue(), "sample", s.campaign_ref ?? undefined, s.qr_token)
  return {
    kind: "sample",
    ref,
    refLabel: `Sample ${ref}`,
    dateLabel: ist(new Date(s.created_at).toISOString(), "long"),
    recipient: {
      name: s.name ?? "",
      line1: s.address_line1 ?? "",
      line2: s.address_line2 ?? "",
      landmark: s.landmark ?? "",
      city: s.city ?? "",
      state: s.state ?? "",
      pincode: s.pincode ?? "",
      phone: s.phone ?? "",
    },
    items: [
      {
        title: `${s.product_title ?? s.product_handle} — free sample`,
        qty: 1,
        handle: s.product_handle,
        productTitle: s.product_title ? plainName(s.product_title) : null,
      },
    ],
    guides,
    guideGaps: gaps,
    dueInPaise: 0,
    fullSize: s.campaign_ref ? sampleFullSize(s.product_handle, s.product_title, s.campaign_ref, s.qr_token) : null,
    blocked:
      s.status === "approved" || s.status === "dispatched"
        ? null
        : s.status === "rejected"
          ? "This sample request was declined. There is nothing to pack."
          : "Approve this sample request before printing its kit.",
  }
}
