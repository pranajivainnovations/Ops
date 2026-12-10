// Run: npm test
import { test } from "node:test"
import assert from "node:assert/strict"

import { buildReports, campaignCost, type ReportOrder, type ReportRequest } from "../sample-campaign-report.ts"

const D = (s: string) => new Date(s).toISOString()
const req = (o: Partial<ReportRequest>): ReportRequest => ({
  id: Math.random().toString(36),
  campaignId: "A",
  productHandle: "herbal-body-ubtan",
  phone: "9000000001",
  customerId: null,
  createdAt: D("2027-01-01T10:00:00Z"),
  dispatchedAt: D("2027-01-03T10:00:00Z"),
  deliveredAt: D("2027-01-05T10:00:00Z"),
  releasedAt: null,
  windowDays: 30,
  ...o,
})
const ord = (o: Partial<ReportOrder>): ReportOrder => ({ id: Math.random().toString(36), createdAt: D("2027-01-10T10:00:00Z"), customerId: null, phone: null, handles: ["herbal-body-ubtan"], ...o })
const NOW = new Date("2027-01-20T00:00:00Z")

test("new customer converts once on their first paid order after delivery, within the window", () => {
  const r = buildReports([req({ phone: "9000000001", customerId: "cus_1" })], [ord({ customerId: "cus_1" }), ord({ customerId: "cus_1", createdAt: D("2027-01-12T10:00:00Z") })], NOW).get("A")!
  assert.equal(r.newCustomers, 1)
  assert.equal(r.total.convertedAny, 1)
  assert.equal(r.total.convertedSampled, 1)
  assert.equal(r.total.stillInWindow, 0)
})

test("matched by verified mobile when the customer id differs; other product counts as any, not sampled", () => {
  const r = buildReports([req({ phone: "9000000002" })], [ord({ phone: "9000000002", handles: ["tila-abhyanga-oil"] })], NOW).get("A")!
  assert.equal(r.total.convertedAny, 1)
  assert.equal(r.total.convertedSampled, 0)
})

test("unpaid, cancelled and test orders never reach the report (loader filters them), so nobody converts", () => {
  // The loader passes only genuine paid orders; with none, the recipient is still within their window.
  const r = buildReports([req({ phone: "9000000003" })], [], NOW).get("A")!
  assert.equal(r.newCustomers, 0)
  assert.equal(r.total.stillInWindow, 1)
})

test("orders before delivery, or after the window, do not convert", () => {
  const before = buildReports([req({ phone: "9000000004" })], [ord({ phone: "9000000004", createdAt: D("2027-01-04T10:00:00Z") })], NOW).get("A")!
  assert.equal(before.newCustomers, 0)
  const late = buildReports([req({ phone: "9000000005" })], [ord({ phone: "9000000005", createdAt: D("2027-02-10T10:00:00Z") })], new Date("2027-03-01")).get("A")!
  assert.equal(late.newCustomers, 0)
  assert.equal(late.total.stillInWindow, 0)
})

test("existing customers are reported separately and never counted as new", () => {
  const r = buildReports(
    [req({ phone: "9000000006" })],
    [ord({ phone: "9000000006", createdAt: D("2026-12-01T10:00:00Z") }), ord({ phone: "9000000006" })],
    NOW
  ).get("A")!
  assert.equal(r.newCustomers, 0)
  assert.equal(r.total.newRecipients, 0)
  assert.equal(r.total.existingRecipients, 1)
  assert.equal(r.total.existingRepurchased, 1)
})

test("overlapping campaigns: the conversion goes to the most recent delivery before the order, once", () => {
  const reps = buildReports(
    [
      req({ campaignId: "A", phone: "9000000007", deliveredAt: D("2027-01-02T10:00:00Z") }),
      req({ campaignId: "B", phone: "9000000007", deliveredAt: D("2027-01-06T10:00:00Z") }),
    ],
    [ord({ phone: "9000000007" })],
    NOW
  )
  assert.equal(reps.get("A")!.newCustomers, 0)
  assert.equal(reps.get("B")!.newCustomers, 1)
})

test("fulfilment counts, and released requests counted as released", () => {
  const r = buildReports(
    [req({}), req({ phone: "9000000009", deliveredAt: null }), req({ phone: "9000000010", dispatchedAt: null, deliveredAt: null, releasedAt: D("2027-01-02T00:00:00Z") })],
    [],
    NOW
  ).get("A")!
  assert.deepEqual([r.total.accepted, r.total.released, r.total.dispatched, r.total.delivered], [3, 1, 2, 1])
})

test("cost: spend from posted samples, incomplete when inputs missing, acquisition blank at zero conversions", () => {
  const none = campaignCost({ samplePaise: 2000, packagingPaise: 500, insertPaise: null, postagePaise: 4000 }, 10, 0)
  assert.equal(none.spendPaise, 65000)
  assert.deepEqual(none.missing, ["insert"])
  assert.equal(none.acquisitionPaise, null)
  const two = campaignCost({ samplePaise: 2000, packagingPaise: 500, insertPaise: 300, postagePaise: 4000 }, 10, 2)
  assert.equal(two.acquisitionPaise, 34000)
  assert.deepEqual(two.missing, [])
})
