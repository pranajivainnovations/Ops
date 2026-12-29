// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import { audienceDraft, audienceRules } from "../offer-audience.ts"

test("no audience reads as nothing ticked and saves as nothing", () => {
  const d = audienceDraft(undefined)
  assert.equal(Object.values(d).some((x) => x.on), false)
  assert.deepEqual(audienceRules(d), [])
})

test("every rule round-trips through the form", () => {
  const rules = [
    { type: "returning", minOrders: 2, minSpendPaise: 150000, minDaysSinceLast: 90 },
    { type: "referrer", minFriends: 3 },
    { type: "sample_delivered", withinDays: 21 },
    { type: "bought_product", minDays: 25, maxDays: 60, variantIds: [], productHandles: ["tila-oil"], pillarIds: [], subgroupIds: [] },
  ]
  assert.deepEqual(audienceRules(audienceDraft(rules)), rules)
  assert.deepEqual(audienceRules(audienceDraft([{ type: "first_order" }])), [{ type: "first_order" }])
  assert.deepEqual(audienceRules(audienceDraft([{ type: "referred_friend" }])), [{ type: "referred_friend" }])
})

test("blank numbers are sent as null for the backend to explain; optional ones are left out", () => {
  const d = audienceDraft([{ type: "returning", minOrders: 1 }])
  d.returning.minOrders = ""
  assert.deepEqual(audienceRules(d), [{ type: "returning", minOrders: null }])
})
