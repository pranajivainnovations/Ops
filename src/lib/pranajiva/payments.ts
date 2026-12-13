/**
 * Money on one order (Sprint 8 Phase E), from orders.payment_entries — pure, no database.
 *
 * Four figures, never merged: placed (the order value), gross collected, refunds, net collected.
 * A paid order with no entry was paid before entries existed: its collected amount is UNKNOWN, never
 * assumed to be the order value.
 */

export interface PaymentEntry {
  kind: "collection" | "refund"
  amountPaise: number
  occurredOn: string
  method: string
  reference: string | null
  source: string
  note: string | null
  recordedBy: string
  recordedAt: string
}

export interface PaymentSummary {
  placedPaise: number
  collectedPaise: number
  refundedPaise: number
  netPaise: number
  /** Still to collect on a cash order (never negative); null for prepaid. */
  duePaise: number | null
  /** True when payment_status says paid/refunded but nothing verified records the money. */
  unknown: boolean
}

export function summarizePayments(order: { payablePaise: number; paymentMethod: string | null; paymentStatus: string }, entries: PaymentEntry[]): PaymentSummary {
  const collected = entries.filter((e) => e.kind === "collection").reduce((n, e) => n + e.amountPaise, 0)
  const refunded = entries.filter((e) => e.kind === "refund").reduce((n, e) => n + e.amountPaise, 0)
  return {
    placedPaise: order.payablePaise,
    collectedPaise: collected,
    refundedPaise: refunded,
    netPaise: collected - refunded,
    duePaise: order.paymentMethod === "cod" ? Math.max(0, order.payablePaise - collected) : null,
    unknown: entries.length === 0 && (order.paymentStatus === "paid" || order.paymentStatus === "refunded"),
  }
}

/** Rupees typed by a person → paise. Null when it is not a positive amount with at most two decimals. */
export function rupeesToPaise(raw: string): number | null {
  const s = raw.trim().replace(/[₹,\s]/g, "")
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const p = Math.round(Number(s) * 100)
  return p > 0 ? p : null
}
