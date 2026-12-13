// Run: npm test  (node --test, type stripping; no extra dependencies)
import { test } from "node:test"
import assert from "node:assert/strict"

import { rupeesToPaise, summarizePayments, type PaymentEntry } from "../payments.ts"

const e = (kind: "collection" | "refund", amountPaise: number): PaymentEntry => ({ kind, amountPaise, occurredOn: "2026-12-12", method: "cash", reference: null, source: "ops", note: null, recordedBy: "x", recordedAt: "2026-12-12T10:00:00Z" })
const cod = { payablePaise: 59800, paymentMethod: "cod", paymentStatus: "awaiting" }

test("placed, gross, refunds and net stay separate; partial COD leaves an amount due", () => {
  const s = summarizePayments(cod, [e("collection", 50000)])
  assert.deepEqual(s, { placedPaise: 59800, collectedPaise: 50000, refundedPaise: 0, netPaise: 50000, duePaise: 9800, unknown: false })
  const r = summarizePayments({ ...cod, paymentStatus: "paid" }, [e("collection", 59800), e("refund", 29900)])
  assert.equal(r.netPaise, 29900)
  assert.equal(r.refundedPaise, 29900)
  assert.equal(r.duePaise, 0)
})

test("a paid order with no entry is unknown, never assumed collected", () => {
  const s = summarizePayments({ payablePaise: 239900, paymentMethod: "razorpay", paymentStatus: "paid" }, [])
  assert.equal(s.unknown, true)
  assert.equal(s.collectedPaise, 0)
  assert.equal(s.duePaise, null)
  assert.equal(summarizePayments(cod, []).unknown, false)
})

test("rupees typed by a person", () => {
  assert.equal(rupeesToPaise("598"), 59800)
  assert.equal(rupeesToPaise("₹1,299.50"), 129950)
  assert.equal(rupeesToPaise("0"), null)
  assert.equal(rupeesToPaise("5.999"), null)
  assert.equal(rupeesToPaise("-5"), null)
})
