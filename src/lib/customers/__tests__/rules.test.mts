// Run: npm test
import { test } from "node:test"
import assert from "node:assert/strict"

import {
  applyFilters, ordersToCheck, readFilters, sampleConversion, sampleDemand, search, segment, spentPaise, trend,
  type Customer, type CustomerOrder, type CustomerSample,
} from "../rules.ts"

const NOW = new Date("2027-03-01T06:00:00Z")
let n = 0
const order = (o: Partial<CustomerOrder> = {}): CustomerOrder => ({ id: String(++n), displayId: ++n, brand: "pranajiva", createdAt: "2027-01-20T06:00:00Z", payablePaise: 50000, test: false, genuine: true, ...o })
const sample = (s: Partial<CustomerSample> = {}): CustomerSample => ({ productHandle: "herbal-body-ubtan", createdAt: "2027-01-01T06:00:00Z", dispatchedAt: null, deliveredAt: null, released: false, ...s })
const cust = (c: Partial<Customer> = {}): Customer => ({
  id: `c${++n}`, joinedAt: "2027-01-01T06:00:00Z", name: "", phone: "9876543210", email: "", brands: ["pranajiva"], pincode: null, district: null, state: null,
  orders: [], samples: [], consent: { crossfriend: false, pranajiva: false }, ...c,
})
const size = (l: Customer[], k: Parameters<typeof segment>[1]) => segment(l, k, NOW).length
const none = { from: null, to: null, brand: null }

test("test orders never count; unpaid or cancelled orders count as placed but not as paying", () => {
  const l = [cust({ orders: [order({ test: true, genuine: false })] }), cust({ orders: [order({ genuine: false })] }), cust({ orders: [order(), order()] })]
  assert.deepEqual([size(l, "ordered"), size(l, "never_ordered"), size(l, "paying"), size(l, "repeat")], [2, 1, 1, 1])
  assert.deepEqual(l.map(spentPaise), [0, 0, 100000])
})

test("brand groups never overlap and always add up to everyone", () => {
  const l = [cust(), cust({ brands: ["crossfriend"] }), cust({ brands: ["crossfriend", "pranajiva"] }), cust({ brands: [] })]
  assert.equal(size(l, "pranajiva_only") + size(l, "crossfriend_only") + size(l, "both_brands") + size(l, "brand_unknown"), l.length)
})

test("a brand filter keeps only that brand's orders and permission, so nothing mixes", () => {
  const c = cust({ brands: ["crossfriend", "pranajiva"], orders: [order(), order({ brand: "crossfriend", payablePaise: 90000 })], samples: [sample()], consent: { crossfriend: false, pranajiva: true } })
  assert.equal(size([c], "cross_brand"), 1)
  const cf = applyFilters([c], { ...none, brand: "crossfriend" })
  assert.deepEqual([spentPaise(cf[0]), cf[0].samples.length, size(cf, "consent")], [90000, 0, 0])
  assert.equal(applyFilters([cust()], { ...none, brand: "crossfriend" }).length, 0)
})

test("joining dates are India days: 19:00 UTC on the 17th is the 18th", () => {
  const l = [cust({ joinedAt: "2026-12-17T19:00:00Z" })]
  assert.equal(applyFilters(l, { ...none, from: "2026-12-18", to: "2026-12-18" }).length, 1)
  assert.equal(applyFilters(l, { ...none, to: "2026-12-17" }).length, 0)
})

test("bad filters are ignored and reversed dates are put right", () => {
  assert.deepEqual(readFilters({ from: "2027-02-31", to: "x", brand: "other" }), none)
  assert.deepEqual(readFilters({ from: "2027-02-02", to: "2027-01-01" }), { from: "2027-01-01", to: "2027-02-02", brand: null })
})

test("conversion counts only people whose period has passed, from the day the sample arrived", () => {
  const l = [
    cust({ samples: [sample({ deliveredAt: "2027-01-10T06:00:00Z" })], orders: [order({ createdAt: "2027-01-20T06:00:00Z" })] }),
    cust({ samples: [sample({ deliveredAt: "2027-01-10T06:00:00Z" })] }),
    cust({ samples: [sample({ deliveredAt: "2027-02-25T06:00:00Z" })] }),
    cust({ samples: [sample({ deliveredAt: "2027-01-10T06:00:00Z" })], orders: [order({ createdAt: "2026-12-01T06:00:00Z" }), order()] }),
    cust({ samples: [sample()], orders: [order()] }),
  ]
  assert.deepEqual(sampleConversion(l, NOW), [
    { days: 7, due: 2, bought: 0, waiting: 1 },
    { days: 15, due: 2, bought: 1, waiting: 1 },
    { days: 30, due: 2, bought: 1, waiting: 1 },
    { days: 60, due: 0, bought: 0, waiting: 3 },
  ])
  assert.equal(size(l, "sample_converted"), 1)
})

test("a cake order after a sample is not a sample conversion", () => {
  const l = [cust({ samples: [sample({ deliveredAt: "2027-01-10T06:00:00Z" })], orders: [order({ brand: "crossfriend" })] })]
  assert.equal(size(l, "sample_converted"), 0)
  assert.equal(sampleConversion(l, NOW)[2].bought, 0)
})

test("declined samples are requests, but never posted or delivered", () => {
  const l = [cust({ samples: [sample({ released: true, deliveredAt: "2027-01-10T06:00:00Z" })] })]
  assert.deepEqual([size(l, "sample"), size(l, "sample_posted"), size(l, "sample_delivered")], [1, 0, 0])
})

test("search finds names, places, pincodes, emails and parts of a mobile", () => {
  const l = [cust({ name: "Asha Rao", email: "asha@example.com", pincode: "201001" })]
  for (const t of ["3210", "98765", "+91 98765 43210", "asha@", "Asha", "201001", ""]) assert.equal(search(l, t).length, 1, t)
  for (const t of ["1111", "ravi", "20100"]) assert.equal(search(l, t).length, 0, t)
})

test("the trend keeps empty days, switches to weeks for long ranges, and loses nobody", () => {
  const l = [cust({ joinedAt: "2027-02-25T06:00:00Z" }), cust({ joinedAt: "2027-02-27T06:00:00Z" })]
  assert.deepEqual(trend(l, none, NOW).bars.map((b) => b.count), [1, 0, 1, 0, 0])
  const long = trend([...l, cust({ joinedAt: "2026-11-04T06:00:00Z" })], none, NOW)
  assert.equal(long.by, "week")
  assert.equal(long.bars.reduce((s, b) => s + b.count, 0), 3)
  assert.equal(long.bars[0].from, "2026-11-04")
  assert.deepEqual(trend([], none, NOW).bars, [])
})

test("demand counts people, not repeat requests", () => {
  assert.deepEqual(sampleDemand([cust({ samples: [sample(), sample(), sample({ productHandle: "beetroot-face-pack" })] })]), [
    { key: "beetroot-face-pack", count: 1 },
    { key: "herbal-body-ubtan", count: 1 },
  ])
})

test("orders to check: own number, or a customer with an excluded test; never the excluded order itself", () => {
  const l = [
    cust({ orders: [order({ displayId: 5 })] }),
    cust({ phone: "9000000001", orders: [order({ displayId: 7 }), order({ displayId: 6, test: true, genuine: false })] }),
    cust({ phone: "9000000002", orders: [order()] }),
  ]
  assert.deepEqual(ordersToCheck(l, new Set(["9876543210"])).map((o) => o.displayId), [5, 7])
})
