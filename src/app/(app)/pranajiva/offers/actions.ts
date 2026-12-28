"use server"

import { revalidatePath } from "next/cache"
import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"
import { ubtanTemplate } from "@/lib/pranajiva/offers-data"

/**
 * Offer writes and checks, all through the backend (permissions, validation, audit). Creating and
 * editing drafts needs only an OPS account; publishing, pausing, resuming and ending need
 * offers.publish; publishing past a negative margin also needs offers.margin_override and a reason.
 * A discount at or above the high-discount warning level is confirmed by the publisher (no permission).
 */

interface Result<T = unknown> {
  ok?: string
  error?: string
  data?: T
}

async function call<T>(action: string, body: Record<string, unknown>): Promise<Result<T>> {
  const s = await getCurrentSession()
  if (!s?.userId) return { error: "Sign in again." }
  const r = await callBackend<T>("/ops/pranajiva/offers", { ...body, action, actorEmail: s.email })
  if (r.error) return { error: r.error }
  return { data: r.data as T }
}

function refresh(id?: string) {
  revalidatePath("/pranajiva/offers")
  if (id) revalidatePath(`/pranajiva/offers/${id}`)
}

export interface SettingsInput {
  name: string
  title: string
  description: string
  terms: string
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
  /** Most money the campaign may take off across all orders; null = no budget. */
  discountBudgetPaise: number | null
  /** Whether its public page may be indexed. Off for short, private or targeted offers. */
  seoIndexable: boolean
}

export async function createCampaignAction(ref: string, name: string): Promise<Result<{ id: string }>> {
  const r = await call<{ id: string }>("create", { ref: ref.trim().toLowerCase(), settings: { name: name.trim() } })
  if (r.data) refresh()
  return r.data ? { ok: "Draft created.", data: r.data } : r
}

/** The approved first campaign, as a DRAFT only. Never published from here. */
export async function createUbtanDraftAction(): Promise<Result<{ id: string; notes: string[] }>> {
  const t = await ubtanTemplate()
  const r = await call<{ id: string }>("create", {
    ref: "ubtan-free-refill",
    settings: {
      name: "Ubtan 100 g — free 250 g refill",
      title: "Free 250 g Ubtan refill",
      description: "Buy Herbal Body Ubtan 100 g and get the 250 g refill free.",
      terms: "One free refill per order. Applied automatically at checkout. Cannot be combined with other offers. While the offer runs.",
      combinable: false,
      requireSignIn: false,
      prepaidOnly: false,
      showHome: false,
      showListing: true,
      showProduct: true,
      showCart: true,
      showLanding: true,
      utmCampaign: "ubtan-free-refill",
    },
    rules: {
      conditions: [{ type: "product_in_cart", variantIds: t.buy, productHandles: [], pillarIds: [], subgroupIds: [], minQty: 1 }],
      reward: { type: "free_items", items: t.gift ? [{ variantId: t.gift, qty: 1 }] : [], choice: "all", per: "order", maxPerOrder: 1 },
    },
  })
  if (r.data) refresh()
  return r.data ? { ok: "Draft created. Nothing is live.", data: { id: r.data.id, notes: t.notes } } : { error: r.error }
}

export async function saveCampaignAction(id: string, settings: SettingsInput, rules: unknown): Promise<Result> {
  const r = await call("save", { id, settings, rules })
  if (r.error) return r
  refresh(id)
  return { ok: "Saved." }
}

export interface MarginResult {
  problems: string[]
  margin: {
    marginPaise: number | null
    revenuePaise: number | null
    discountPaise: number
    discountBps: number | null
    highDiscount: boolean
    highDiscountWarnBps: number
    productCostPaise: number | null
    giftCostPaise: number | null
    giftListPaise: number
    shippingPaise: number | null
    level: "ok" | "warning" | "critical"
    messages: string[]
  } | null
}

export async function marginAction(rules: unknown, estShippingPaise: number | null): Promise<Result<MarginResult>> {
  return call<MarginResult>("margin", { rules, estShippingPaise })
}

export async function simulateAction(
  id: string,
  items: { variantId: string; qty: number }[],
  signedIn: boolean,
  paymentMethod: "cod" | "razorpay" | null,
  deliveryPaise: number | null = null
): Promise<Result<any>> {
  return call("simulate", { id, items, signedIn, paymentMethod, deliveryPaise })
}

export async function publishAction(id: string, overrideNote: string, acknowledgeHighDiscount = false): Promise<Result<{ version: number }>> {
  const r = await call<{ version: number }>("publish", { id, overrideNote: overrideNote.trim() || null, acknowledgeHighDiscount })
  if (r.error) return r
  refresh(id)
  return { ok: `Published as version ${r.data?.version}.`, data: r.data }
}

export async function statusAction(id: string, to: "pause" | "resume" | "end"): Promise<Result> {
  const r = await call(to, { id })
  if (r.error) return r
  refresh(id)
  return { ok: to === "pause" ? "Paused." : to === "resume" ? "Resumed." : "Ended." }
}

export async function reportAction(id: string): Promise<Result<Record<string, unknown>>> {
  return call<Record<string, unknown>>("report", { id })
}

export async function offerSettingsAction(): Promise<Result<{ highDiscountWarnBps: number }>> {
  return call<{ highDiscountWarnBps: number }>("settings", {})
}

/** The high-discount warning level, in whole percent. Needs "Publish offers". */
export async function saveOfferSettingsAction(warnPercent: number): Promise<Result<{ highDiscountWarnBps: number }>> {
  const r = await call<{ highDiscountWarnBps: number }>("save_settings", { highDiscountWarnBps: Math.round(warnPercent * 100) })
  if (r.error) return r
  refresh()
  return { ok: `Saved. Discounts of ${warnPercent}% or more are flagged.`, data: r.data }
}
