/**
 * Customers: who counts as what. Pure functions, no database, so every number is unit-tested.
 *
 * A dashboard number and the list behind it use the same rule here (SEGMENTS), so clicking "3" can
 * never open a list of 4.
 *
 * To add later without reshaping this: sources and consent history become fields on Customer;
 * campaigns and cross-selling read a segment by its key.
 */

import type { Joining, OrderSource, Permission, Touch } from "./intel"

export type Brand = "crossfriend" | "pranajiva"
export const BRAND_LABEL: Record<Brand, string> = { crossfriend: "CrossFriend", pranajiva: "PranaJiva" }

export interface CustomerOrder {
  id: string
  displayId: number
  brand: Brand
  createdAt: string
  payablePaise: number
  /** Excluded as a test order in OPS. Never counted anywhere. */
  test: boolean
  /** Paid, not cancelled, not a test. */
  genuine: boolean
  /** Refunds recorded against it; net = payable minus this. */
  refundedPaise?: number
  /** Where the visit that placed it came from (orders.order_attribution); absent = not captured. */
  source?: OrderSource | null
  /** Catalogue products in it, by handle. */
  handles?: string[]
}

export interface CustomerSample {
  productHandle: string
  createdAt: string
  dispatchedAt: string | null
  deliveredAt: string | null
  /** Declined or cancelled. */
  released: boolean
  /** The parcel's printed QR token. */
  qrToken?: string | null
}

export interface Customer {
  id: string
  joinedAt: string
  name: string
  /** Ten digits, or "" for the few accounts without a number. */
  phone: string
  /** A real address only; the internal placeholder addresses are dropped when loading. */
  email: string
  /** Brands this person has signed in to, ordered from, or asked for a sample from. */
  brands: Brand[]
  pincode: string | null
  district: string | null
  state: string | null
  orders: CustomerOrder[]
  samples: CustomerSample[]
  /** Marketing permission, held separately for each brand. */
  consent: Record<Brand, boolean>
  /** How they joined, kept beyond the 90-day sign-in log (crm.customer_joining). */
  joining?: Joining | null
  /** Where their visits came from at registration and sample requests (crm.customer_touches). */
  touches?: Touch[]
  /** Current marketing permission per brand, channel and scope (crm.consent_current). */
  permissions?: Permission[]
}

const DAY = 86_400_000
const ms = (s: string) => new Date(s).getTime()
export const DORMANT_DAYS = 90

export const realOrders = (c: Customer) => c.orders.filter((o) => !o.test)
export const genuineOrders = (c: Customer) => c.orders.filter((o) => o.genuine).sort((a, b) => ms(a.createdAt) - ms(b.createdAt))
export const spentPaise = (c: Customer) => genuineOrders(c).reduce((n, o) => n + o.payablePaise, 0)

const liveSamples = (c: Customer) => c.samples.filter((s) => !s.released)

/** Their first genuine PranaJiva order came after a sample reached them. Same rule as the campaign report, without its time limit. */
export function sampleConverted(c: Customer): boolean {
  const first = genuineOrders(c).find((o) => o.brand === "pranajiva")
  return Boolean(first && liveSamples(c).some((s) => s.deliveredAt && ms(s.deliveredAt) < ms(first.createdAt)))
}

export interface Segment {
  label: string
  meaning: string
  is: (c: Customer, now: Date) => boolean
}

const define = <K extends string>(s: Record<K, Segment>) => s

export const SEGMENTS = define({
  all: { label: "All customers", meaning: "Everyone with an account", is: () => true },
  never_ordered: { label: "Never ordered", meaning: "Joined but has no order (test orders ignored)", is: (c) => realOrders(c).length === 0 },
  ordered: { label: "Placed an order", meaning: "At least one order, paid or not (test orders ignored)", is: (c) => realOrders(c).length > 0 },
  paying: { label: "Paying customers", meaning: "At least one paid order that was not cancelled or a test", is: (c) => genuineOrders(c).length > 0 },
  repeat: { label: "Repeat customers", meaning: "Two or more paid orders", is: (c) => genuineOrders(c).length > 1 },
  cross_brand: { label: "Bought from both brands", meaning: "A paid order from each brand", is: (c) => new Set(genuineOrders(c).map((o) => o.brand)).size > 1 },
  dormant: {
    label: "Dormant",
    meaning: `Last paid order was over ${DORMANT_DAYS} days ago`,
    is: (c, now) => {
      const last = genuineOrders(c).at(-1)
      return Boolean(last && now.getTime() - ms(last.createdAt) > DORMANT_DAYS * DAY)
    },
  },
  crossfriend_only: { label: "CrossFriend only", meaning: "Seen on CrossFriend, not PranaJiva", is: (c) => c.brands.length === 1 && c.brands[0] === "crossfriend" },
  pranajiva_only: { label: "PranaJiva only", meaning: "Seen on PranaJiva, not CrossFriend", is: (c) => c.brands.length === 1 && c.brands[0] === "pranajiva" },
  both_brands: { label: "Both brands", meaning: "Seen on both sites", is: (c) => c.brands.length === 2 },
  brand_unknown: { label: "Brand not captured", meaning: "No record of which site they used", is: (c) => c.brands.length === 0 },
  sample: { label: "Asked for a sample", meaning: "At least one free-sample request", is: (c) => c.samples.length > 0 },
  sample_posted: { label: "Sample posted", meaning: "A sample has been sent", is: (c) => liveSamples(c).some((s) => s.dispatchedAt || s.deliveredAt) },
  sample_delivered: { label: "Sample delivered", meaning: "A sample has arrived", is: (c) => liveSamples(c).some((s) => s.deliveredAt) },
  sample_converted: { label: "Bought after a sample", meaning: "First paid PranaJiva order came after a sample arrived", is: (c) => sampleConverted(c) },
  consent: { label: "Marketing permission", meaning: "Said yes to marketing from at least one brand", is: (c) => c.consent.crossfriend || c.consent.pranajiva },
})

export type SegmentKey = keyof typeof SEGMENTS
export const isSegment = (v: unknown): v is SegmentKey => typeof v === "string" && Object.prototype.hasOwnProperty.call(SEGMENTS, v)

// Filters

export interface Filters {
  /** Joining dates, IST calendar days, inclusive. */
  from: string | null
  to: string | null
  brand: Brand | null
}

export const istDay = (at: string | Date) => new Date(new Date(at).getTime() + 330 * 60_000).toISOString().slice(0, 10)

const realDay = (v: unknown): string | null => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null
}

export function readFilters(p: Record<string, string | string[] | undefined>): Filters {
  const from = realDay(p.from)
  const to = realDay(p.to)
  const brand = p.brand === "crossfriend" || p.brand === "pranajiva" ? p.brand : null
  return from && to && from > to ? { from: to, to: from, brand } : { from, to, brand }
}

/**
 * With a brand chosen: the people seen on that brand, and only that brand's orders and samples.
 * `brands` is kept whole, so "Both brands" still means both.
 */
export function applyFilters(all: Customer[], f: Filters): Customer[] {
  return all
    .filter((c) => {
      const day = istDay(c.joinedAt)
      return (!f.from || day >= f.from) && (!f.to || day <= f.to) && (!f.brand || c.brands.includes(f.brand))
    })
    .map((c) =>
      f.brand
        ? {
            ...c,
            orders: c.orders.filter((o) => o.brand === f.brand),
            samples: f.brand === "pranajiva" ? c.samples : [],
            consent: { crossfriend: f.brand === "crossfriend" && c.consent.crossfriend, pranajiva: f.brand === "pranajiva" && c.consent.pranajiva },
          }
        : c
    )
}

export const segment = (list: Customer[], key: SegmentKey, now: Date) => list.filter((c) => SEGMENTS[key].is(c, now))

/** Search by name, place, pincode, email, or any part of a mobile of three digits or more. */
export function search(list: Customer[], text: string): Customer[] {
  const t = text.trim().toLowerCase().slice(0, 100)
  if (!t) return list
  const digits = t.replace(/\D/g, "")
  if (digits.length >= 3 && /^[\d\s+()-]+$/.test(t)) {
    return list.filter((c) => c.pincode === digits || c.phone.includes(digits.length > 10 ? digits.slice(-10) : digits))
  }
  return list.filter((c) => [c.name, c.email, c.district, c.state].some((v) => v?.toLowerCase().includes(t)))
}

// Breakdowns

export interface Count {
  key: string
  count: number
}

const ranked = (m: Map<string, number>): Count[] =>
  [...m].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))

export function countBy(list: Customer[], of: (c: Customer) => string | null): { rows: Count[]; unknown: number } {
  const m = new Map<string, number>()
  let unknown = 0
  for (const c of list) {
    const k = of(c)
    if (k) m.set(k, (m.get(k) ?? 0) + 1)
    else unknown++
  }
  return { rows: ranked(m), unknown }
}

/** Customers per product asked for. One person asking for two products counts under each. */
export function sampleDemand(list: Customer[]): Count[] {
  const m = new Map<string, number>()
  for (const c of list) for (const h of new Set(c.samples.map((s) => s.productHandle))) m.set(h, (m.get(h) ?? 0) + 1)
  return ranked(m)
}

export interface TrendBar {
  from: string
  to: string
  count: number
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)

/** New customers per day, or per week (Monday start) when the range is longer than 45 days. Empty periods are kept. */
export function trend(list: Customer[], f: Filters, now: Date): { by: "day" | "week"; bars: TrendBar[] } {
  const days = list.map((c) => istDay(c.joinedAt)).sort()
  const start = f.from ?? days[0]
  const today = istDay(now)
  const end = f.to && f.to < today ? f.to : today
  if (!start || start > end) return { by: "day", bars: [] }
  const span = (Date.parse(end) - Date.parse(start)) / DAY + 1
  const by = span > 45 ? "week" : "day"
  const monday = (d: string) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7))
  const bars: TrendBar[] = []
  for (let d = by === "week" ? monday(start) : start; d <= end; d = addDays(d, by === "week" ? 7 : 1)) {
    const last = by === "week" ? addDays(d, 6) : d
    const from = d < start ? start : d
    const to = last > end ? end : last
    bars.push({ from, to, count: days.filter((x) => x >= from && x <= to).length })
  }
  return { by, bars }
}

// Sample to purchase

export const CONVERSION_DAYS = [7, 15, 30, 60] as const

export interface ConversionLine {
  days: number
  /** New customers whose sample arrived at least this many days ago: the only fair base for a rate. */
  due: number
  bought: number
  /** Arrived more recently, so still inside the period. */
  waiting: number
}

/** People who had already bought before asking for a sample are left out: the sample did not win them. */
export function sampleConversion(list: Customer[], now: Date): ConversionLine[] {
  const people = list.flatMap((c) => {
    const got = liveSamples(c).filter((s) => s.deliveredAt)
    if (!got.length) return []
    const first = genuineOrders(c).find((o) => o.brand === "pranajiva")
    const asked = Math.min(...c.samples.map((s) => ms(s.createdAt)))
    if (first && ms(first.createdAt) < asked) return []
    const arrived = Math.min(...got.map((s) => ms(s.deliveredAt!)))
    return [{ arrived, bought: first && ms(first.createdAt) > arrived ? ms(first.createdAt) : null }]
  })
  return CONVERSION_DAYS.map((days) => {
    const due = people.filter((p) => now.getTime() - p.arrived >= days * DAY)
    return {
      days,
      due: due.length,
      bought: due.filter((p) => p.bought !== null && p.bought - p.arrived <= days * DAY).length,
      waiting: people.length - due.length,
    }
  })
}

// Orders a person should look at

/** Likely test orders nobody has excluded yet. A suggestion only: they still count until a person excludes them. */
export function ordersToCheck(all: Customer[], internalNumbers: Set<string>): Array<CustomerOrder & { customerId: string; why: string }> {
  return all
    .flatMap((c) => {
      const why = internalNumbers.has(c.phone)
        ? "Placed from the number that receives your internal alerts"
        : c.orders.some((o) => o.test)
          ? "Same customer as an order already excluded as a test"
          : null
      return why ? realOrders(c).map((o) => ({ ...o, customerId: c.id, why })) : []
    })
    .sort((a, b) => a.displayId - b.displayId)
}
