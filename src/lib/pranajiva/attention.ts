import { getDbPool } from "@/lib/db"

/**
 * Orders requiring attention — read side.
 *
 * The rule for what is late lives in the database view orders.attention_queue (backend migration
 * OrderAttention1732400000000), which the backend's escalation job also reads. This file only
 * shapes it for the screen, so OPS and the job can never disagree about which orders are late.
 */

export type AttentionLevel = "flagged" | "escalated" | "critical"
export type AttentionState = "open" | "following_up" | "resolved"

export interface AttentionRow {
  orderId: string
  displayId: number
  status: string
  paymentMethod: string
  paymentStatus: string
  payablePaise: number
  createdAt: string
  ageMinutes: number
  level: AttentionLevel
  reason: string
  state: AttentionState
  remindAt: string | null
  paymentFailure: string | null
  paymentCheckedAt: string | null
  lastNote: string | null
  lastNoteAt: string | null
}

export interface AttentionSettings {
  paymentPendingMinutes: number
  escalateHours: number
  criticalHours: number
  cancelAllowedEmails: string[]
  updatedAt: string | null
}

export interface AttentionNote {
  kind: string
  note: string
  createdBy: string
  createdAt: string
}

export interface OrderAttention {
  level: AttentionLevel | null
  reason: string | null
  visible: boolean
  state: AttentionState
  remindAt: string | null
  paymentFailure: string | null
  paymentCheckedAt: string | null
  notes: AttentionNote[]
}

/**
 * Whether the attention tables exist yet. They arrive with a backend migration, and OPS may be
 * deployed first; the orders screens must keep working either way rather than 500.
 */
async function ready(): Promise<boolean> {
  const { rows } = await getDbPool().query(
    `SELECT to_regclass('orders.attention_queue') IS NOT NULL AS ok`
  )
  return Boolean(rows[0]?.ok)
}

export async function getAttentionQueue(brand = "pranajiva"): Promise<AttentionRow[] | null> {
  if (!(await ready())) return null
  const { rows } = await getDbPool().query(
    `SELECT q.order_id, q.display_id, q.status, q.payment_method, q.payment_status, q.payable_paise,
            q.created_at, q.age_minutes, q.level, q.reason, q.state, q.remind_at,
            q.payment_failure, q.payment_checked_at,
            n.note AS last_note, n.created_at AS last_note_at
       FROM orders.attention_queue q
       LEFT JOIN LATERAL (
         SELECT note, created_at FROM orders.order_attention_notes x
          WHERE x.order_id = q.order_id AND x.kind IN ('note', 'state', 'reminder')
          ORDER BY created_at DESC LIMIT 1
       ) n ON true
      WHERE q.brand = $1 AND q.visible
      ORDER BY q.level_rank DESC, q.created_at`,
    [brand]
  )
  return rows.map((r) => ({
    orderId: r.order_id,
    displayId: r.display_id,
    status: r.status,
    paymentMethod: r.payment_method,
    paymentStatus: r.payment_status,
    payablePaise: Number(r.payable_paise),
    createdAt: new Date(r.created_at).toISOString(),
    ageMinutes: Math.round(Number(r.age_minutes)),
    level: r.level,
    reason: r.reason,
    state: r.state,
    remindAt: r.remind_at ? new Date(r.remind_at).toISOString() : null,
    paymentFailure: r.payment_failure,
    paymentCheckedAt: r.payment_checked_at ? new Date(r.payment_checked_at).toISOString() : null,
    lastNote: r.last_note,
    lastNoteAt: r.last_note_at ? new Date(r.last_note_at).toISOString() : null,
  }))
}

export async function getAttentionSettings(brand = "pranajiva"): Promise<AttentionSettings | null> {
  if (!(await ready())) return null
  const { rows } = await getDbPool().query(
    `SELECT payment_pending_minutes, escalate_hours, critical_hours, cancel_allowed_emails, updated_at
       FROM orders.attention_settings WHERE brand = $1`,
    [brand]
  )
  if (!rows.length) return null
  const r = rows[0]
  return {
    paymentPendingMinutes: r.payment_pending_minutes,
    escalateHours: r.escalate_hours,
    criticalHours: r.critical_hours,
    cancelAllowedEmails: r.cancel_allowed_emails ?? [],
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
  }
}

export async function getOrderAttention(orderId: string): Promise<OrderAttention | null> {
  if (!(await ready())) return null
  const db = getDbPool()
  const [q, a, notes] = await Promise.all([
    db.query(`SELECT level, reason, visible FROM orders.attention_queue WHERE order_id = $1::uuid`, [orderId]),
    db.query(
      `SELECT state, remind_at, payment_failure, payment_checked_at FROM orders.order_attention WHERE order_id = $1::uuid`,
      [orderId]
    ),
    db.query(
      `SELECT kind, note, created_by, created_at FROM orders.order_attention_notes
        WHERE order_id = $1::uuid ORDER BY created_at DESC LIMIT 50`,
      [orderId]
    ),
  ])
  const queue = q.rows[0]
  const att = a.rows[0]
  return {
    level: queue?.level ?? null,
    reason: queue?.reason ?? null,
    visible: Boolean(queue?.visible),
    state: att?.state ?? "open",
    remindAt: att?.remind_at ? new Date(att.remind_at).toISOString() : null,
    paymentFailure: att?.payment_failure ?? null,
    paymentCheckedAt: att?.payment_checked_at ? new Date(att.payment_checked_at).toISOString() : null,
    notes: notes.rows.map((n) => ({
      kind: n.kind,
      note: n.note,
      createdBy: n.created_by,
      createdAt: new Date(n.created_at).toISOString(),
    })),
  }
}

/** "3 h 20 m", "2 d 4 h" — order age as a person reads it. */
export function age(minutes: number): string {
  if (minutes < 60) return `${minutes} m`
  const h = Math.floor(minutes / 60)
  if (h < 48) return `${h} h ${minutes % 60} m`
  return `${Math.floor(h / 24)} d ${h % 24} h`
}

export const LEVEL: Record<AttentionLevel, { label: string; chip: string }> = {
  flagged: { label: "Flagged", chip: "bg-amber-100 text-amber-900" },
  escalated: { label: "Escalated", chip: "bg-orange-200 text-orange-950" },
  critical: { label: "Critical", chip: "bg-rose-600 text-white" },
}

export const STATE: Record<AttentionState, string> = {
  open: "Not yet followed up",
  following_up: "Following up",
  resolved: "Resolved",
}
