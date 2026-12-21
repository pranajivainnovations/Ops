/**
 * Customer intelligence (owner brief, 22 Dec 2026): where customers come from, what each channel earns,
 * how samples convert, and who can hear about the other brand. Pure functions, no database.
 *
 * Counting rules, so totals never double up:
 *   - Revenue by ORDER SOURCE puts each genuine order once, under the visit that placed it.
 *   - Revenue by ACQUISITION puts each customer once, under how they first came (or the visit that
 *     signed them up, with the "visit that did it" model). Both add up to the same total.
 *   - Assists are shown beside the totals, never added to them.
 *   - Direct (consent, no source), Unknown (consent, source not knowable) and Not captured (no consent,
 *     or before capture began) are kept apart and never guessed.
 */
import type { Brand, Customer, CustomerOrder } from "./rules"

/* Same as rules.ts BRAND_LABEL and genuineOrders. Repeated because node's test runner (type stripping)
   cannot load an extensionless sibling module; intel.test.mts checks the two stay identical. */
export const BRAND_LABEL: Record<Brand, string> = { crossfriend: "CrossFriend", pranajiva: "PranaJiva" }
export const genuineOrders = (c: Customer) => c.orders.filter((o) => o.genuine).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

export type SourceClass = "ai" | "search" | "social" | "email" | "qr" | "campaign" | "referral" | "direct" | "internal" | "unknown" | "not_captured"

export interface Source {
  cls: SourceClass
  provider: string | null
  host?: string | null
  utmSource?: string | null
  medium?: string | null
  content?: string | null
  at?: string | null
}

export interface Touch {
  brand: Brand
  event: "registration" | "sample_request"
  at: string
  latest: Source
  first: Source | null
  assist: Source | null
}

export interface OrderSource {
  primary: Source
  first: Source | null
  assist: Source | null
}

export interface Permission {
  brand: Brand
  channel: "whatsapp" | "sms" | "email" | "push" | "unspecified"
  scope: "brand" | "cross_brand"
  allowed: boolean
  since: string
}

export interface Joining {
  brand: Brand | null
  confidence: "confirmed" | "earliest_observed" | "unknown"
  at: string | null
  earliestBrand: Brand | null
  earliestEvidence: string | null
}

const DAY = 86_400_000
const ms = (s: string) => new Date(s).getTime()

export const NOT_CAPTURED: Source = { cls: "not_captured", provider: null }

const CLASS_LABEL: Record<SourceClass, string> = {
  ai: "AI assistant",
  search: "Search",
  social: "Social",
  email: "Email",
  qr: "Printed QR code",
  campaign: "Campaign link",
  referral: "Other website",
  direct: "Direct",
  internal: "Internal / test",
  unknown: "Unknown",
  not_captured: "Not captured",
}

/** One channel per named source: "ChatGPT", "Google", "Instagram", "Printed QR code", "Direct"… */
export function channelKey(s: Source): string {
  if (s.cls === "campaign") return `campaign:${s.utmSource ?? s.provider ?? ""}`
  if (s.cls === "referral") return `referral:${s.host ?? s.provider ?? ""}`
  if (s.cls === "ai" || s.cls === "search" || s.cls === "social" || s.cls === "email") return `${s.cls}:${s.provider ?? ""}`
  return s.cls
}

export function channelLabel(key: string): string {
  const at = key.indexOf(":")
  const cls = (at < 0 ? key : key.slice(0, at)) as SourceClass
  const name = at < 0 ? undefined : key.slice(at + 1)
  if (cls === "campaign") return `Campaign: ${name || "unnamed"}`
  if (cls === "referral") return name ? `Website: ${name}` : "Other website"
  if (name) return name === "WhatsApp" ? "WhatsApp" : name
  return CLASS_LABEL[cls] ?? key
}

export const channelGroup = (key: string): SourceClass => key.split(":")[0] as SourceClass

/** Paid when the link says so (utm_medium). Nothing is paid by default: there is no ad spend on record. */
const PAID_MEDIUMS = ["cpc", "ppc", "paid", "paid_social", "paidsocial", "ads", "display", "cpm", "sponsored"]
export function organicOrPaid(s: Source): "paid" | "organic" | "unattributed" {
  if (s.cls === "not_captured" || s.cls === "unknown" || s.cls === "internal") return "unattributed"
  return s.medium && PAID_MEDIUMS.includes(s.medium) ? "paid" : "organic"
}

// How a customer was acquired

export type Model = "first" | "latest"

const touchesFor = (c: Customer, brand: Brand | null) =>
  (c.touches ?? []).filter((t) => !brand || t.brand === brand).sort((a, b) => ms(a.at) - ms(b.at))

/**
 * The customer's acquisition source for a brand (or either brand): their registration on it, else
 * their first sample request. "first" = the first visit that browser noted with consent (up to 90 days
 * before); "latest" = the visit that signed them up. Never overwritten by later activity.
 */
export function acquisitionSource(c: Customer, brand: Brand | null, model: Model = "first"): Source {
  const list = touchesFor(c, brand)
  const t = list.find((x) => x.event === "registration") ?? list[0]
  if (!t) return NOT_CAPTURED
  return model === "first" && t.first ? t.first : t.latest
}

export interface ChannelRow {
  key: string
  label: string
  group: SourceClass
  customers: number
  registrations: number
  samples: number
  buyers: number
  netPaise: number
}

export const orderNet = (o: CustomerOrder) => o.payablePaise - (o.refundedPaise ?? 0)

/** Customers per acquisition channel, with what they went on to do. Every customer once. */
export function acquisitionByChannel(list: Customer[], brand: Brand | null, model: Model = "first"): ChannelRow[] {
  const m = new Map<string, ChannelRow>()
  for (const c of list) {
    const key = channelKey(acquisitionSource(c, brand, model))
    const row = m.get(key) ?? { key, label: channelLabel(key), group: channelGroup(key), customers: 0, registrations: 0, samples: 0, buyers: 0, netPaise: 0 }
    row.customers++
    if (touchesFor(c, brand).some((t) => t.event === "registration")) row.registrations++
    if (c.samples.length) row.samples++
    const paid = genuineOrders(c).filter((o) => !brand || o.brand === brand)
    if (paid.length) row.buyers++
    row.netPaise += paid.reduce((n, o) => n + orderNet(o), 0)
    m.set(key, row)
  }
  return [...m.values()].sort((a, b) => b.customers - a.customers || b.netPaise - a.netPaise || a.label.localeCompare(b.label))
}

export interface OrderChannelRow {
  key: string
  label: string
  group: SourceClass
  orders: number
  netPaise: number
  firstPurchases: number
  assists: number
}

/** Genuine orders per source of the visit that placed them. Every order once; assists listed apart. */
export function revenueByOrderSource(list: Customer[], brand: Brand | null): { rows: OrderChannelRow[]; orders: number; netPaise: number } {
  const m = new Map<string, OrderChannelRow>()
  const row = (key: string) => {
    const r = m.get(key) ?? { key, label: channelLabel(key), group: channelGroup(key), orders: 0, netPaise: 0, firstPurchases: 0, assists: 0 }
    m.set(key, r)
    return r
  }
  let orders = 0
  let netPaise = 0
  for (const c of list) {
    const paid = genuineOrders(c).filter((o) => !brand || o.brand === brand)
    paid.forEach((o, i) => {
      const r = row(channelKey(o.source?.primary ?? NOT_CAPTURED))
      r.orders++
      r.netPaise += orderNet(o)
      if (i === 0) r.firstPurchases++
      orders++
      netPaise += orderNet(o)
      if (o.source?.assist) row(channelKey(o.source.assist)).assists++
    })
  }
  return { rows: [...m.values()].filter((r) => r.orders || r.assists).sort((a, b) => b.netPaise - a.netPaise || b.orders - a.orders), orders, netPaise }
}

export type Period = "day" | "week" | "month"

const istDay = (at: string) => new Date(ms(at) + 330 * 60_000).toISOString().slice(0, 10)
export function periodOf(at: string, by: Period): string {
  const d = istDay(at)
  if (by === "day") return d
  if (by === "month") return d.slice(0, 7)
  const dt = new Date(`${d}T00:00:00Z`)
  return new Date(dt.getTime() - ((dt.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10)
}

/** New customers per period, split by their acquisition channel group. */
export function acquisitionTrend(list: Customer[], brand: Brand | null, by: Period, model: Model = "first") {
  const m = new Map<string, Map<SourceClass, number>>()
  for (const c of list) {
    const p = periodOf(c.joinedAt, by)
    const g = acquisitionSource(c, brand, model).cls
    const inner = m.get(p) ?? new Map<SourceClass, number>()
    inner.set(g, (inner.get(g) ?? 0) + 1)
    m.set(p, inner)
  }
  return [...m.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, inner]) => ({ period, total: [...inner.values()].reduce((a, b) => a + b, 0), by: Object.fromEntries(inner) as Partial<Record<SourceClass, number>> }))
}

// Revenue health

export interface RevenueSummary {
  customers: number
  buyers: number
  repeatBuyers: number
  orders: number
  netPaise: number
  aovPaise: number | null
  firstPurchaseRate: number | null
  repeatRate: number | null
}

export function revenueSummary(list: Customer[], brand: Brand | null): RevenueSummary {
  let buyers = 0
  let repeatBuyers = 0
  let orders = 0
  let netPaise = 0
  for (const c of list) {
    const paid = genuineOrders(c).filter((o) => !brand || o.brand === brand)
    if (paid.length) buyers++
    if (paid.length > 1) repeatBuyers++
    orders += paid.length
    netPaise += paid.reduce((n, o) => n + orderNet(o), 0)
  }
  return {
    customers: list.length,
    buyers,
    repeatBuyers,
    orders,
    netPaise,
    aovPaise: orders ? Math.round(netPaise / orders) : null,
    firstPurchaseRate: list.length ? buyers / list.length : null,
    repeatRate: buyers ? repeatBuyers / buyers : null,
  }
}

// Time to first purchase

export const TTFP_BUCKETS = [
  { key: "same_day", label: "Same day", max: 1 },
  { key: "week", label: "1 to 7 days", max: 8 },
  { key: "month", label: "8 to 30 days", max: 31 },
  { key: "quarter", label: "31 to 90 days", max: 91 },
  { key: "later", label: "Over 90 days", max: Infinity },
] as const

/** Days from joining to the first genuine order (and from a sample arriving, for sample customers). */
export function timeToFirstPurchase(list: Customer[], brand: Brand | null) {
  const fromJoin: number[] = []
  const fromSample: number[] = []
  for (const c of list) {
    const first = genuineOrders(c).find((o) => !brand || o.brand === brand)
    if (!first) continue
    fromJoin.push(Math.max(0, (ms(first.createdAt) - ms(c.joinedAt)) / DAY))
    const arrived = c.samples.filter((s) => s.deliveredAt && !s.released && ms(s.deliveredAt) < ms(first.createdAt)).map((s) => ms(s.deliveredAt!))
    if (arrived.length) fromSample.push((ms(first.createdAt) - Math.min(...arrived)) / DAY)
  }
  const bucket = (xs: number[]) => TTFP_BUCKETS.map((b, i) => ({ ...b, count: xs.filter((d) => d < b.max && d >= (i ? TTFP_BUCKETS[i - 1].max : 0)).length }))
  const median = (xs: number[]) => {
    if (!xs.length) return null
    const s = [...xs].sort((a, b) => a - b)
    const mid = Math.floor(s.length / 2)
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
  }
  return { buyers: fromJoin.length, buckets: bucket(fromJoin), medianDays: median(fromJoin), afterSample: { buyers: fromSample.length, medianDays: median(fromSample) } }
}

// Samples and printed QR codes

export function sampleFunnel(list: Customer[]) {
  let requested = 0
  let posted = 0
  let delivered = 0
  let bought = 0
  let netPaise = 0
  for (const c of list) {
    const live = c.samples.filter((s) => !s.released)
    requested += c.samples.length
    posted += live.filter((s) => s.dispatchedAt || s.deliveredAt).length
    delivered += live.filter((s) => s.deliveredAt).length
    const arrived = live.filter((s) => s.deliveredAt).map((s) => ms(s.deliveredAt!))
    if (!arrived.length) continue
    const first = Math.min(...arrived)
    const after = genuineOrders(c).filter((o) => o.brand === "pranajiva" && ms(o.createdAt) > first)
    const before = genuineOrders(c).some((o) => o.brand === "pranajiva" && ms(o.createdAt) <= first)
    if (after.length && !before) {
      bought++
      netPaise += after.reduce((n, o) => n + orderNet(o), 0)
    }
  }
  return { requested, posted, delivered, bought, netPaise }
}

export interface ScanRow {
  token: string
  kind: "sample" | "order"
  scannedAt: string
  /** When the parcel left us. Scans before it are our own printing and testing. */
  dispatchedAt: string | null
  automated: boolean
  visitorDayHash: string | null
}

/**
 * Printed QR engagement, counted from the scan log alone (no consent needed, nothing about the person).
 * Excluded and shown apart: link previews, crawlers and scripts; scans before the parcel was posted.
 */
export function qrEngagement(scans: ScanRow[], parcelsPosted: number) {
  const automated = scans.filter((s) => s.automated).length
  const internal = scans.filter((s) => !s.automated && (!s.dispatchedAt || ms(s.scannedAt) < ms(s.dispatchedAt))).length
  const real = scans.filter((s) => !s.automated && s.dispatchedAt && ms(s.scannedAt) >= ms(s.dispatchedAt))
  const unique = new Set(real.map((s) => (s.visitorDayHash ? `${s.token}|${s.visitorDayHash}` : `${s.token}|${s.scannedAt}`))).size
  const parcels = new Set(real.map((s) => s.token)).size
  return { scans: real.length, estimatedUnique: unique, repeat: real.length - unique, parcelsScanned: parcels, parcelsPosted, automated, internal }
}

/** Genuine orders whose visit (with consent) carried a parcel's QR token: purchases after a scan. */
export function purchasesAfterScan(list: Customer[], tokens: Set<string>) {
  let orders = 0
  let netPaise = 0
  for (const c of list)
    for (const o of genuineOrders(c)) {
      const s = o.source
      if ([s?.primary, s?.first, s?.assist].some((x) => x?.content && tokens.has(x.content))) {
        orders++
        netPaise += orderNet(o)
      }
    }
  return { orders, netPaise }
}

// Cross-selling

export const CHANNELS = ["whatsapp", "sms", "email", "push"] as const
export const CHANNEL_LABEL: Record<(typeof CHANNELS)[number], string> = { whatsapp: "WhatsApp", sms: "SMS", email: "Email", push: "Notifications" }

const other = (b: Brand): Brand => (b === "crossfriend" ? "pranajiva" : "crossfriend")
const allows = (c: Customer, brand: Brand, channel: string, scope: "brand" | "cross_brand") =>
  (c.permissions ?? []).some((p) => p.brand === brand && p.channel === channel && p.scope === scope && p.allowed)

/**
 * May `target` brand tell this customer about an offer on `channel`? Yes if they said yes to that
 * brand on that channel, or said yes to the other brand's "offers from our sister brand" on it.
 * The legacy sample tick (channel not stated) counts for no channel.
 */
export const mayContact = (c: Customer, target: Brand, channel: string) => allows(c, target, channel, "brand") || allows(c, other(target), channel, "cross_brand")

export function crossSell(list: Customer[]) {
  const bought = (c: Customer) => new Set(genuineOrders(c).map((o) => o.brand))
  const groups = {
    crossfriend_only: list.filter((c) => { const b = bought(c); return b.has("crossfriend") && !b.has("pranajiva") }),
    pranajiva_only: list.filter((c) => { const b = bought(c); return b.has("pranajiva") && !b.has("crossfriend") }),
    both: list.filter((c) => bought(c).size === 2),
  }
  /** For each brand: people who have not bought from it and whom it may contact, per channel. */
  const audiences = (["crossfriend", "pranajiva"] as Brand[]).map((target) => {
    const prospects = list.filter((c) => !bought(c).has(target))
    const buyersOfOther = prospects.filter((c) => bought(c).has(other(target)))
    return {
      target,
      label: `Not yet bought from ${BRAND_LABEL[target]}`,
      prospects: prospects.length,
      buyersOfOther: buyersOfOther.length,
      byChannel: CHANNELS.map((ch) => ({ channel: ch, all: prospects.filter((c) => mayContact(c, target, ch)).length, buyersOfOther: buyersOfOther.filter((c) => mayContact(c, target, ch)).length })),
    }
  })
  return { groups, audiences }
}

/** PranaJiva buyers due a refill: last genuine order 30 to 90 days ago, nothing since. */
export function refillDue(list: Customer[], now: Date, from = 30, to = 90) {
  return list.filter((c) => {
    const last = genuineOrders(c).filter((o) => o.brand === "pranajiva").at(-1)
    if (!last) return false
    const days = (now.getTime() - ms(last.createdAt)) / DAY
    return days >= from && days <= to
  })
}

/** Products bought together, by genuine order. Product names only: nothing about why someone bought. */
export function boughtTogether(list: Customer[]) {
  const pairs = new Map<string, number>()
  for (const c of list)
    for (const o of genuineOrders(c)) {
      const h = [...new Set(o.handles ?? [])].sort()
      for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) pairs.set(`${h[i]}|${h[j]}`, (pairs.get(`${h[i]}|${h[j]}`) ?? 0) + 1)
    }
  return [...pairs.entries()].map(([k, n]) => ({ a: k.split("|")[0], b: k.split("|")[1], orders: n })).sort((x, y) => y.orders - x.orders)
}

// One customer's journey

export const JOURNEY = ["discovery", "registration", "sample_request", "sample_delivery", "qr", "first_purchase", "repeat_purchase", "cross_brand"] as const
export type Stage = (typeof JOURNEY)[number]
export const STAGE_LABEL: Record<Stage, string> = {
  discovery: "Discovery",
  registration: "Registration",
  sample_request: "Sample request",
  sample_delivery: "Sample delivery",
  qr: "QR engagement",
  first_purchase: "First purchase",
  repeat_purchase: "Repeat purchase",
  cross_brand: "Cross-brand purchase",
}

export interface JourneyStep {
  stage: Stage
  at: string | null
  detail: string | null
}

const sourceText = (s: Source) => (s.cls === "not_captured" ? "Not captured" : channelLabel(channelKey(s)))

/** Each stage with when it happened, or null when skipped or not on record. Stages may be skipped. */
export function journey(c: Customer): JourneyStep[] {
  const touches = touchesFor(c, null)
  const first = touches.map((t) => t.first).find(Boolean) ?? touches[0]?.latest ?? null
  const reg = touches.find((t) => t.event === "registration")
  const live = c.samples.filter((s) => !s.released)
  const asked = [...c.samples].sort((a, b) => ms(a.createdAt) - ms(b.createdAt))[0]
  const arrived = live.filter((s) => s.deliveredAt).sort((a, b) => ms(a.deliveredAt!) - ms(b.deliveredAt!))[0]
  const tokens = new Set(c.samples.map((s) => s.qrToken).filter(Boolean) as string[])
  const qrAt = [
    ...touches.flatMap((t) => [t.latest, t.first, t.assist]),
    ...c.orders.flatMap((o) => [o.source?.primary, o.source?.first, o.source?.assist]),
  ]
    .filter((s): s is Source => Boolean(s && s.cls === "qr" && s.content && tokens.has(s.content) && s.at))
    .map((s) => s.at!)
    .sort()[0]
  const paid = genuineOrders(c)
  const crossAt = paid.find((o) => o.brand !== paid[0]?.brand)
  const joinBrand = c.joining?.confidence === "confirmed" && c.joining.brand ? ` on ${BRAND_LABEL[c.joining.brand]}` : ""
  return [
    { stage: "discovery", at: first?.at ?? null, detail: first ? sourceText(first) : "Not captured" },
    { stage: "registration", at: c.joining?.at ?? c.joinedAt, detail: `Joined${joinBrand}${reg ? ` · visit: ${sourceText(reg.latest)}` : ""}` },
    { stage: "sample_request", at: asked?.createdAt ?? null, detail: asked ? asked.productHandle.replace(/-/g, " ") : null },
    { stage: "sample_delivery", at: arrived?.deliveredAt ?? null, detail: null },
    { stage: "qr", at: qrAt ?? null, detail: qrAt ? "Visited from their parcel's QR code (with analytics consent)" : null },
    { stage: "first_purchase", at: paid[0]?.createdAt ?? null, detail: paid[0] ? `#${paid[0].displayId} · ${BRAND_LABEL[paid[0].brand]} · ${sourceText(paid[0].source?.primary ?? NOT_CAPTURED)}` : null },
    { stage: "repeat_purchase", at: paid[1]?.createdAt ?? null, detail: paid[1] ? `#${paid[1].displayId}` : null },
    { stage: "cross_brand", at: crossAt?.createdAt ?? null, detail: crossAt ? `#${crossAt.displayId} · ${BRAND_LABEL[crossAt.brand]}` : null },
  ]
}
