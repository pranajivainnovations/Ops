import { getDbPool } from "@/lib/db"
import { plainName } from "./production"

/**
 * Promotions & Offers — reads for OPS. Every change goes through the backend
 * (/ops/pranajiva/offers), which checks permissions, validates rules and keeps the audit log.
 * The rules format and validator live in the backend's services/offers/catalogue.ts.
 */

export const SITE_URL = () => (process.env.PRANAJIVA_SITE_URL || "https://pranajiva.in").replace(/\/+$/, "")

export interface CampaignRow {
  id: string
  ref: string
  name: string
  title: string
  description: string
  terms: string
  status: "draft" | "live" | "paused" | "ended"
  startsAt: string | null
  endsAt: string | null
  priority: number
  combinable: boolean
  requireSignIn: boolean
  prepaidOnly: boolean
  totalLimit: number | null
  perCustomerLimit: number | null
  giftAllocation: number | null
  showHome: boolean
  showListing: boolean
  showProduct: boolean
  showCart: boolean
  showLanding: boolean
  utmCampaign: string | null
  estShippingPaise: number | null
  discountBudgetPaise: number | null
  seoIndexable: boolean
  /** Phase 3: automatic, or only for carts holding one of its codes or links. */
  access: "automatic" | "code"
  /** Phase 3: listed in the Google Merchant Center promotions feed while it qualifies. */
  merchantPromotion: boolean
  draftRules: unknown
  liveRules: unknown
  liveVersion: number | null
  marginOverrideBy: string | null
  marginOverrideNote: string | null
  createdBy: string
  updatedBy: string | null
  updatedAt: string
}

export async function offersReady(): Promise<boolean> {
  try {
    const { rows } = await getDbPool().query(`SELECT to_regclass('offers.campaigns')::text AS t`)
    return Boolean(rows[0]?.t)
  } catch {
    return false
  }
}

const SELECT = `SELECT c.*, v.rules AS live_rules, v.version AS live_version
                  FROM offers.campaigns c LEFT JOIN offers.campaign_versions v ON v.id = c.live_version_id`

function toRow(r: any): CampaignRow {
  const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null)
  return {
    id: r.id,
    ref: r.ref,
    name: r.name,
    title: r.title,
    description: r.description,
    terms: r.terms,
    status: r.status,
    startsAt: iso(r.starts_at),
    endsAt: iso(r.ends_at),
    priority: Number(r.priority),
    combinable: r.combinable,
    requireSignIn: r.require_sign_in,
    prepaidOnly: r.prepaid_only,
    totalLimit: r.total_limit,
    perCustomerLimit: r.per_customer_limit,
    giftAllocation: r.gift_allocation,
    showHome: r.show_home,
    showListing: r.show_listing,
    showProduct: r.show_product,
    showCart: r.show_cart,
    showLanding: r.show_landing,
    utmCampaign: r.utm_campaign,
    estShippingPaise: r.est_shipping_paise,
    discountBudgetPaise: r.discount_budget_paise === null || r.discount_budget_paise === undefined ? null : Number(r.discount_budget_paise),
    seoIndexable: r.seo_indexable === true,
    /* Before the Phase 3 migration these columns are absent: every campaign reads as automatic, off Google. */
    access: r.access === "code" ? "code" : "automatic",
    merchantPromotion: r.merchant_promotion === true,
    draftRules: r.draft_rules,
    liveRules: r.live_rules ?? null,
    liveVersion: r.live_version === null || r.live_version === undefined ? null : Number(r.live_version),
    marginOverrideBy: r.margin_override_by,
    marginOverrideNote: r.margin_override_note,
    createdBy: r.created_by,
    updatedBy: r.updated_by,
    updatedAt: iso(r.updated_at)!,
  }
}

/** The high-discount warning level (basis points), 30% until changed. Internal: OPS only. */
export async function highDiscountWarnBps(): Promise<number> {
  try {
    const { rows } = await getDbPool().query(`SELECT high_discount_warn_bps FROM offers.settings WHERE brand = 'pranajiva'`)
    const n = Number(rows[0]?.high_discount_warn_bps)
    return Number.isInteger(n) && n > 0 ? n : 3000
  } catch {
    return 3000
  }
}

export async function listCampaigns(): Promise<CampaignRow[]> {
  const { rows } = await getDbPool().query(
    `${SELECT} WHERE c.brand = 'pranajiva'
      ORDER BY CASE c.status WHEN 'live' THEN 0 WHEN 'paused' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END, c.updated_at DESC`
  )
  return rows.map(toRow)
}

export async function getCampaign(id: string): Promise<CampaignRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { rows } = await getDbPool().query(`${SELECT} WHERE c.id = $1::uuid`, [id])
  return rows[0] ? toRow(rows[0]) : null
}

export async function campaignEvents(id: string): Promise<{ event: string; detail: string | null; actor: string; at: string }[]> {
  const { rows } = await getDbPool().query(
    `SELECT event, detail, actor, created_at FROM offers.campaign_events WHERE campaign_id = $1::uuid ORDER BY created_at DESC, id DESC LIMIT 50`,
    [id]
  )
  return rows.map((r) => ({ event: r.event, detail: r.detail, actor: r.actor, at: new Date(r.created_at).toISOString() }))
}

/**
 * Plain-language status for the list. Stored: draft / live / paused / ended. Dates are shown as
 * scheduled or expired; the backend's report gives the exact status including "exhausted".
 */
export function shownStatus(c: CampaignRow, now = new Date()): string {
  if (c.status !== "live") return c.status
  if (c.startsAt && new Date(c.startsAt) > now) return "scheduled"
  if (c.endsAt && new Date(c.endsAt) <= now) return "expired"
  return "live"
}

export interface Pickers {
  variants: { id: string; label: string; pricePaise: number | null; promotionOnly: boolean }[]
  products: { handle: string; title: string }[]
  pillars: { id: string; name: string }[]
  subgroups: { id: string; name: string }[]
}

export async function loadPickers(): Promise<Pickers> {
  const db = getDbPool()
  const { rows: v } = await db.query(
    `SELECT v.id, v.title AS size, p.title AS product, p.handle,
            (SELECT ma.amount FROM product_variant_money_amount pvma
               JOIN money_amount ma ON ma.id = pvma.money_amount_id AND ma.deleted_at IS NULL
              WHERE pvma.variant_id = v.id AND pvma.deleted_at IS NULL
                AND ma.currency_code = 'inr' AND ma.region_id IS NULL AND ma.price_list_id IS NULL LIMIT 1) AS price,
            COALESCE((to_jsonb(vc)->>'promotion_only')::boolean, FALSE) AS promo
       FROM product_variant v JOIN product p ON p.id = v.product_id
       LEFT JOIN product_collection pc ON pc.id = p.collection_id
       LEFT JOIN pranajiva.variant_controls vc ON vc.variant_id = v.id
      WHERE v.deleted_at IS NULL AND p.deleted_at IS NULL
        AND (p.metadata->>'brand' = 'pranajiva' OR pc.metadata->>'brand' = 'pranajiva')
      ORDER BY lower(p.title), v.variant_rank NULLS LAST, v.created_at`
  )
  const products = new Map<string, string>()
  for (const r of v) products.set(r.handle, plainName(r.product))
  const pillars = await db.query(`SELECT id::text, name FROM pranajiva.taxonomy_pillars WHERE is_active ORDER BY display_order, name`).catch(() => ({ rows: [] as any[] }))
  const subgroups = await db.query(`SELECT id::text, name FROM pranajiva.taxonomy_subgroups WHERE is_active ORDER BY display_order, name`).catch(() => ({ rows: [] as any[] }))
  return {
    variants: v.map((r) => ({
      id: r.id,
      label: `${plainName(r.product)} — ${r.size ?? ""}`,
      pricePaise: r.price === null ? null : Number(r.price),
      promotionOnly: r.promo === true,
    })),
    products: Array.from(products.entries()).map(([handle, title]) => ({ handle, title })),
    pillars: pillars.rows.map((r) => ({ id: r.id, name: r.name })),
    subgroups: subgroups.rows.map((r) => ({ id: r.id, name: r.name })),
  }
}

/**
 * The share link for a campaign: its landing page with UTM tags, so orders that came through it are
 * attributed (the report matches utm_campaign).
 */
export function shareLink(c: { ref: string; utmCampaign: string | null }): string {
  const q = new URLSearchParams({ utm_source: "share", utm_medium: "offer", utm_campaign: c.utmCampaign || c.ref })
  return `${SITE_URL()}/offers/${c.ref}?${q.toString()}`
}

/**
 * The first campaign the owner approved (24 Dec 2026): buy Herbal Body Ubtan 100 g Jar, get the 250 g
 * Refill free, once per order, not combinable. Sizes are fixed by variant id, never matched by name
 * (name matching once caught Palash Body Ubtan too). Only creates a DRAFT, and only when someone clicks.
 */
export const UBTAN_OFFER_VARIANTS = {
  buy: ["variant_01M41YFCQNH74DBGS1WVAM22WM"], // PranaJiva Herbal Body Ubtan — 100 g Jar
  gift: "variant_01M41YFCVR2TDBRJZGKH1V96Q3", // PranaJiva Herbal Body Ubtan — 250 g Refill
}

export async function ubtanTemplate(): Promise<{ buy: string[]; gift: string | null; notes: string[] }> {
  const wanted = [...UBTAN_OFFER_VARIANTS.buy, UBTAN_OFFER_VARIANTS.gift]
  const { rows } = await getDbPool().query(
    `SELECT v.id FROM product_variant v JOIN product p ON p.id = v.product_id
      WHERE v.id = ANY($1::text[]) AND v.deleted_at IS NULL AND p.deleted_at IS NULL`,
    [wanted]
  )
  const live = new Set(rows.map((r) => r.id as string))
  const buy = UBTAN_OFFER_VARIANTS.buy.filter((id) => live.has(id))
  const gift = live.has(UBTAN_OFFER_VARIANTS.gift) ? UBTAN_OFFER_VARIANTS.gift : null
  const notes: string[] = []
  if (!buy.length) notes.push("The Herbal Body Ubtan 100 g Jar no longer exists — pick the size under “Buys a product”.")
  if (!gift) notes.push("The Herbal Body Ubtan 250 g Refill no longer exists — pick it under “Free items”.")
  return { buy, gift, notes }
}

/** Offers an Instagram campaign may link to: every campaign that has not ended (and none before Offers exist). */
export async function offersForInstagram(): Promise<{ id: string; name: string; status: string }[]> {
  if (!(await offersReady())) return []
  return (await listCampaigns()).filter((c) => c.status !== "ended").map((c) => ({ id: c.id, name: c.name, status: c.status }))
}
