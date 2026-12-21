// Run: npm test
import { test } from "node:test"
import assert from "node:assert/strict"

import {
  acquisitionByChannel, acquisitionSource, acquisitionTrend, boughtTogether, channelKey, channelLabel, crossSell, journey, mayContact,
  organicOrPaid, purchasesAfterScan, qrEngagement, refillDue, revenueByOrderSource, revenueSummary, sampleFunnel, timeToFirstPurchase,
  type Permission, type ScanRow, type Source, type Touch,
} from "../intel.ts"
import * as rules from "../rules.ts"
import * as intel from "../intel.ts"
import type { Customer, CustomerOrder, CustomerSample } from "../rules.ts"

const NOW = new Date("2027-03-01T06:00:00Z")
let n = 0
const order = (o: Partial<CustomerOrder> = {}): CustomerOrder => ({ id: String(++n), displayId: ++n, brand: "pranajiva", createdAt: "2027-01-20T06:00:00Z", payablePaise: 50000, test: false, genuine: true, ...o })
const sample = (s: Partial<CustomerSample> = {}): CustomerSample => ({ productHandle: "herbal-body-ubtan", createdAt: "2027-01-01T06:00:00Z", dispatchedAt: null, deliveredAt: null, released: false, ...s })
const cust = (c: Partial<Customer> = {}): Customer => ({
  id: `c${++n}`, joinedAt: "2027-01-01T06:00:00Z", name: "", phone: "9876543210", email: "", brands: ["pranajiva"], pincode: null, district: null, state: null,
  orders: [], samples: [], consent: { crossfriend: false, pranajiva: false }, ...c,
})
const S = (cls: Source["cls"], provider: string | null = null, extra: Partial<Source> = {}): Source => ({ cls, provider, ...extra })
const touch = (t: Partial<Touch> = {}): Touch => ({ brand: "pranajiva", event: "registration", at: "2027-01-01T06:00:00Z", latest: S("direct"), first: null, assist: null, ...t })
const allow = (brand: Permission["brand"], channel: Permission["channel"], scope: Permission["scope"] = "brand"): Permission => ({ brand, channel, scope, allowed: true, since: "2027-01-01T00:00:00Z" })

test("each named source is its own channel; Direct, Unknown and Not captured stay apart", () => {
  assert.equal(channelLabel(channelKey(S("ai", "ChatGPT"))), "ChatGPT")
  assert.equal(channelLabel(channelKey(S("search", "Google"))), "Google")
  assert.equal(channelLabel(channelKey(S("social", "WhatsApp"))), "WhatsApp")
  assert.equal(channelLabel(channelKey(S("qr", "Printed QR code"))), "Printed QR code")
  assert.equal(channelLabel(channelKey(S("campaign", "diwali", { utmSource: "diwali" }))), "Campaign: diwali")
  assert.equal(channelLabel(channelKey(S("referral", null, { host: "fforfree.net" }))), "Website: fforfree.net")
  assert.deepEqual(["direct", "unknown", "not_captured"].map((c) => channelLabel(channelKey(S(c as Source["cls"])))), ["Direct", "Unknown", "Not captured"])
  assert.equal(organicOrPaid(S("social", "Instagram", { medium: "paid_social" })), "paid")
  assert.equal(organicOrPaid(S("search", "Google")), "organic")
  assert.equal(organicOrPaid(S("not_captured")), "unattributed")
})

test("acquisition keeps first touch and the visit that signed them up separately, and never moves", () => {
  const c = cust({ touches: [touch({ event: "sample_request", at: "2027-01-05T00:00:00Z", latest: S("social", "Instagram") }), touch({ first: S("ai", "ChatGPT"), latest: S("social", "Instagram") })] })
  assert.equal(acquisitionSource(c, null, "first").provider, "ChatGPT")
  assert.equal(acquisitionSource(c, null, "latest").provider, "Instagram")
  assert.equal(acquisitionSource(cust(), null).cls, "not_captured")
  assert.equal(acquisitionSource(c, "crossfriend").cls, "not_captured")
})

test("revenue: each order once under its own source, each customer once under acquisition; both reach the same total", () => {
  const a = cust({ touches: [touch({ first: S("ai", "ChatGPT") })], orders: [order({ source: { primary: S("social", "Instagram"), first: null, assist: S("ai", "ChatGPT") } }), order({ refundedPaise: 10000 })] })
  const b = cust({ orders: [order({ genuine: false })], samples: [sample()] })
  const bySource = revenueByOrderSource([a, b], null)
  const byAcq = acquisitionByChannel([a, b], null)
  assert.equal(bySource.netPaise, 90000)
  assert.equal(byAcq.reduce((x, r) => x + r.netPaise, 0), 90000)
  assert.deepEqual(bySource.rows.map((r) => [r.label, r.orders, r.netPaise, r.firstPurchases, r.assists]), [
    ["Instagram", 1, 50000, 1, 0],
    ["Not captured", 1, 40000, 0, 0],
    ["ChatGPT", 0, 0, 0, 1],
  ])
  assert.deepEqual(byAcq.map((r) => [r.label, r.customers, r.registrations, r.samples, r.buyers]), [["ChatGPT", 1, 1, 0, 1], ["Not captured", 1, 0, 1, 0]])
  const sum = revenueSummary([a, b], null)
  assert.deepEqual([sum.buyers, sum.repeatBuyers, sum.orders, sum.aovPaise, sum.firstPurchaseRate, sum.repeatRate], [1, 1, 2, 45000, 0.5, 1])
})

test("trend groups by India day, Monday week and month", () => {
  const l = [cust({ joinedAt: "2027-01-04T20:00:00Z" }), cust({ joinedAt: "2027-01-06T05:00:00Z", touches: [touch({ latest: S("search", "Google") })] })]
  assert.deepEqual(acquisitionTrend(l, null, "day").map((r) => r.period), ["2027-01-05", "2027-01-06"])
  assert.deepEqual(acquisitionTrend(l, null, "week").map((r) => [r.period, r.total]), [["2027-01-04", 2]])
  assert.deepEqual(acquisitionTrend(l, null, "month", "latest")[0].by, { not_captured: 1, search: 1 })
})

test("time to first purchase: from joining, and from a sample arriving", () => {
  const l = [
    cust({ joinedAt: "2027-01-01T06:00:00Z", orders: [order({ createdAt: "2027-01-01T09:00:00Z" })] }),
    cust({ joinedAt: "2027-01-01T06:00:00Z", samples: [sample({ deliveredAt: "2027-01-10T06:00:00Z" })], orders: [order({ createdAt: "2027-01-20T06:00:00Z" })] }),
    cust(),
  ]
  const t = timeToFirstPurchase(l, null)
  assert.deepEqual(t.buckets.map((b) => b.count), [1, 0, 1, 0, 0])
  assert.equal(t.medianDays, 9.5625)
  assert.deepEqual(t.afterSample, { buyers: 1, medianDays: 10 })
})

test("sample funnel counts a sale only when the first PranaJiva order came after the sample arrived", () => {
  const won = cust({ samples: [sample({ dispatchedAt: "2027-01-05T00:00:00Z", deliveredAt: "2027-01-10T00:00:00Z" })], orders: [order({ createdAt: "2027-01-12T00:00:00Z" })] })
  const already = cust({ samples: [sample({ deliveredAt: "2027-01-10T00:00:00Z" })], orders: [order({ createdAt: "2027-01-02T00:00:00Z" }), order({ createdAt: "2027-01-15T00:00:00Z" })] })
  const declined = cust({ samples: [sample({ released: true })] })
  assert.deepEqual(sampleFunnel([won, already, declined]), { requested: 3, posted: 2, delivered: 2, bought: 1, netPaise: 50000 })
})

test("QR: previews, bots and scans before posting are left out; unique is estimated per day", () => {
  const sc = (o: Partial<ScanRow>): ScanRow => ({ token: "t1", kind: "sample", scannedAt: "2027-01-12T10:00:00Z", dispatchedAt: "2027-01-10T00:00:00Z", automated: false, visitorDayHash: "h1", ...o })
  const r = qrEngagement([sc({}), sc({}), sc({ visitorDayHash: "h2" }), sc({ automated: true }), sc({ scannedAt: "2027-01-09T00:00:00Z" }), sc({ token: "t2", dispatchedAt: null })], 5)
  assert.deepEqual(r, { scans: 3, estimatedUnique: 2, repeat: 1, parcelsScanned: 1, parcelsPosted: 5, automated: 1, internal: 2 })
  const buyer = cust({ orders: [order({ source: { primary: S("qr", "Printed QR code", { content: "t1" }), first: null, assist: null } }), order()] })
  assert.deepEqual(purchasesAfterScan([buyer], new Set(["t1"])), { orders: 1, netPaise: 50000 })
})

test("cross-selling: a brand may contact someone only with its own yes or the sister brand's cross-brand yes, per channel", () => {
  const cfBuyer = cust({ brands: ["crossfriend"], orders: [order({ brand: "crossfriend" })], permissions: [allow("crossfriend", "whatsapp", "cross_brand"), allow("crossfriend", "sms")] })
  const legacy = cust({ permissions: [{ ...allow("pranajiva", "unspecified"), channel: "unspecified" }] })
  const both = cust({ orders: [order(), order({ brand: "crossfriend" })] })
  assert.equal(mayContact(cfBuyer, "pranajiva", "whatsapp"), true)
  assert.equal(mayContact(cfBuyer, "pranajiva", "sms"), false)
  assert.equal(mayContact(legacy, "pranajiva", "email"), false)
  const x = crossSell([cfBuyer, legacy, both])
  assert.deepEqual([x.groups.crossfriend_only.length, x.groups.pranajiva_only.length, x.groups.both.length], [1, 0, 1])
  const pj = x.audiences.find((a) => a.target === "pranajiva")!
  assert.deepEqual([pj.prospects, pj.buyersOfOther, pj.byChannel.find((c) => c.channel === "whatsapp")!.buyersOfOther], [2, 1, 1])
})

test("refills and products bought together", () => {
  const due = cust({ orders: [order({ createdAt: "2027-01-15T00:00:00Z", handles: ["herbal-body-ubtan", "beetroot-lip-tint"] })] })
  const recent = cust({ orders: [order({ createdAt: "2027-02-25T00:00:00Z", handles: ["beetroot-lip-tint", "herbal-body-ubtan", "herbal-body-ubtan"] })] })
  assert.deepEqual(refillDue([due, recent], NOW).map((c) => c.id), [due.id])
  assert.deepEqual(boughtTogether([due, recent]), [{ a: "beetroot-lip-tint", b: "herbal-body-ubtan", orders: 2 }])
})

test("the journey shows each stage reached, and leaves skipped ones empty", () => {
  const c = cust({
    joining: { brand: "pranajiva", confidence: "confirmed", at: "2027-01-01T06:00:00Z", earliestBrand: "pranajiva", earliestEvidence: "verified_sign_in" },
    touches: [touch({ first: S("ai", "ChatGPT", { at: "2026-12-20T00:00:00Z" }) })],
    samples: [sample({ qrToken: "t1", deliveredAt: "2027-01-10T00:00:00Z" })],
    orders: [order({ source: { primary: S("qr", "Printed QR code", { content: "t1", at: "2027-01-12T00:00:00Z" }), first: null, assist: null }, createdAt: "2027-01-12T01:00:00Z" })],
  })
  const j = journey(c)
  assert.deepEqual(j.map((s) => [s.stage, Boolean(s.at)]), [
    ["discovery", true], ["registration", true], ["sample_request", true], ["sample_delivery", true], ["qr", true], ["first_purchase", true], ["repeat_purchase", false], ["cross_brand", false],
  ])
  assert.equal(j[0].detail, "ChatGPT")
  assert.equal(journey(cust())[0].detail, "Not captured")
})

test("the local copies of the brand names and the genuine-order rule match rules.ts", () => {
  assert.deepEqual(intel.BRAND_LABEL, rules.BRAND_LABEL)
  const c = cust({ orders: [order({ createdAt: "2027-02-01T00:00:00Z" }), order({ genuine: false }), order({ createdAt: "2027-01-01T00:00:00Z" })] })
  assert.deepEqual(intel.genuineOrders(c), rules.genuineOrders(c))
})
