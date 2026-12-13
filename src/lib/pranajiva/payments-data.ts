import { getDbPool } from "@/lib/db"
import type { PaymentEntry } from "@/lib/pranajiva/payments"

/** The payment entries for one order, oldest first. Null when the table does not exist yet (migration not applied). */
export async function loadPaymentEntries(orderId: string): Promise<PaymentEntry[] | null> {
  const db = getDbPool()
  const { rows: ready } = await db.query<{ t: string | null }>(`SELECT to_regclass('orders.payment_entries')::text AS t`)
  if (!ready[0]?.t) return null
  const { rows } = await db.query(
    `SELECT kind, amount_paise, occurred_on::text AS occurred_on, method, reference, source, note, recorded_by, recorded_at
       FROM orders.payment_entries WHERE order_id = $1::uuid ORDER BY occurred_on, recorded_at`,
    [orderId]
  )
  return rows.map((r) => ({
    kind: r.kind,
    amountPaise: Number(r.amount_paise),
    occurredOn: r.occurred_on,
    method: r.method,
    reference: r.reference,
    source: r.source,
    note: r.note,
    recordedBy: r.recorded_by,
    recordedAt: new Date(r.recorded_at).toISOString(),
  }))
}
