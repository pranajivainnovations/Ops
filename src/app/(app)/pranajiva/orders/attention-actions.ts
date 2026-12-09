"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"
import { getDbPool } from "@/lib/db"

/**
 * Orders requiring attention — the writes.
 *
 * Notes, follow-up state, reminders and thresholds are OPS's own records and are written here
 * directly, as the Messaging rules are. Cancelling and checking a payment go through the backend,
 * because both must ask Razorpay first and the cancel also writes the customer-visible event,
 * returns wallet credit and fires the status SMS rules.
 *
 * Every function returns a sentence for the screen instead of throwing; a thrown error is an error
 * page, and "enter a reason" belongs next to the field.
 */

export interface AttentionResult {
  ok?: string
  error?: string
}

function refresh(orderId?: string) {
  revalidatePath("/pranajiva/orders")
  if (orderId) revalidatePath(`/pranajiva/orders/${orderId}`)
}

async function who(): Promise<{ userId: string; email: string } | null> {
  const session = await getCurrentSession()
  return session?.userId ? { userId: session.userId, email: session.email } : null
}

export async function addAttentionNote(orderId: string, note: string): Promise<AttentionResult> {
  const me = await who()
  if (!me) return { error: "Your session has expired. Sign in again." }
  const text = note.trim()
  if (text.length < 3) return { error: "Write the note first." }

  await getDbPool().query(
    `INSERT INTO orders.order_attention_notes (order_id, kind, note, created_by) VALUES ($1::uuid, 'note', $2, $3)`,
    [orderId, text.slice(0, 2000), me.email]
  )
  refresh(orderId)
  return { ok: "Note added." }
}

/**
 * Follow-up state and reminder in one save.
 *
 * Resolving records the level the order was at, so it leaves the queue now and comes back only if
 * it gets worse (a resolved 24-hour item reappears at 48 hours). A reminder in the future keeps the
 * order listed but stops the escalation text until the reminder time.
 */
export async function saveFollowUp(
  orderId: string,
  state: string,
  remindAtLocal: string
): Promise<AttentionResult> {
  const me = await who()
  if (!me) return { error: "Your session has expired. Sign in again." }
  if (!["open", "following_up", "resolved"].includes(state)) return { error: "Pick a follow-up state." }

  /* The input is a datetime-local in IST; stored as an absolute time. */
  let remindAt: string | null = null
  if (remindAtLocal) {
    const d = new Date(`${remindAtLocal}:00+05:30`)
    if (Number.isNaN(d.getTime())) return { error: "That reminder date is not a date." }
    remindAt = d.toISOString()
  }

  const db = getDbPool()
  const { rows } = await db.query(
    `SELECT q.level, a.state AS old_state, a.remind_at AS old_remind
       FROM orders.orders o
       LEFT JOIN orders.attention_queue q ON q.order_id = o.id
       LEFT JOIN orders.order_attention a ON a.order_id = o.id
      WHERE o.id = $1::uuid`,
    [orderId]
  )
  if (!rows.length) return { error: "No such order." }
  const { level, old_state, old_remind } = rows[0]

  await db.query(
    `INSERT INTO orders.order_attention (order_id, state, resolved_level, remind_at, updated_by, updated_at)
     VALUES ($1::uuid, $2, CASE WHEN $2 = 'resolved' THEN $3 END, $4::timestamptz, $5, NOW())
     ON CONFLICT (order_id) DO UPDATE
        SET state = EXCLUDED.state, resolved_level = EXCLUDED.resolved_level,
            remind_at = EXCLUDED.remind_at, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [orderId, state, level ?? "critical", remindAt, me.email]
  )

  const label: Record<string, string> = { open: "not yet followed up", following_up: "following up", resolved: "resolved" }
  if ((old_state ?? "open") !== state) {
    await db.query(
      `INSERT INTO orders.order_attention_notes (order_id, kind, note, created_by) VALUES ($1::uuid, 'state', $2, $3)`,
      [orderId, `Marked ${label[state]}${state === "resolved" && level ? ` (at ${level})` : ""}.`, me.email]
    )
  }
  const oldIso = old_remind ? new Date(old_remind).toISOString() : null
  if (oldIso !== remindAt) {
    await db.query(
      `INSERT INTO orders.order_attention_notes (order_id, kind, note, created_by) VALUES ($1::uuid, 'reminder', $2, $3)`,
      [
        orderId,
        remindAt
          ? `Reminder set for ${new Date(remindAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST.`
          : "Reminder cleared.",
        me.email,
      ]
    )
  }

  refresh(orderId)
  return { ok: "Saved." }
}

export async function checkPaymentNow(orderId: string): Promise<AttentionResult> {
  const me = await who()
  if (!me) return { error: "Your session has expired. Sign in again." }
  const { data, error } = await callBackend<{ outcome: string; detail: string }>("/ops/orders/check-payment", {
    orderId,
    opsUserId: me.email,
  })
  if (error) return { error }
  refresh(orderId)
  return data?.outcome === "error" ? { error: data.detail } : { ok: data?.detail ?? "Checked." }
}

/**
 * Cancel by hand — the only way a PranaJiva order is ever cancelled now.
 *
 * Who: anyone signed in to OPS, unless the attention settings name specific people, in which case
 * only them. Why: a reason is required and kept in the audit notes (never shown to the customer).
 * Safety: the backend asks Razorpay first and refuses if the order turns out to be paid.
 */
export async function cancelWithReason(orderId: string, reason: string): Promise<AttentionResult> {
  const me = await who()
  if (!me) return { error: "Your session has expired. Sign in again." }
  const text = reason.trim()
  if (text.length < 5) return { error: "Give a reason for cancelling — it is kept with the order." }

  const { rows } = await getDbPool().query(
    `SELECT s.cancel_allowed_emails FROM orders.orders o
       LEFT JOIN orders.attention_settings s ON s.brand = o.brand
      WHERE o.id = $1::uuid`,
    [orderId]
  )
  // An empty list denies everyone: nobody may cancel until somebody is named. The backend checks
  // the same list, so this is the friendly message rather than the only guard.
  const allowed: string[] = rows[0]?.cancel_allowed_emails ?? []
  if (!allowed.map((e) => e.toLowerCase()).includes(me.email.toLowerCase())) {
    return {
      error: allowed.length
        ? "Only the people named in the follow-up settings can cancel orders."
        : "Nobody is authorised to cancel orders yet. Name who may in the follow-up settings at the bottom of the Orders page.",
    }
  }

  const { error } = await callBackend("/ops/orders/move", {
    orderId,
    status: "cancelled",
    opsUserId: me.userId,
    note: text,
    actorEmail: me.email,
  })
  if (error) return { error }

  refresh(orderId)
  revalidatePath("/rewards")
  return { ok: "Cancelled. The reason is kept in the follow-up history." }
}

export async function saveAttentionSettings(formData: FormData): Promise<void> {
  const me = await who()
  if (!me) redirect("/login")

  const num = (k: string) => Number(String(formData.get(k) ?? "").trim())
  const pending = num("paymentPendingMinutes")
  const escalate = num("escalateHours")
  const critical = num("criticalHours")
  const emails = String(formData.get("cancelAllowedEmails") ?? "")
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))

  if (!(pending >= 1 && pending <= 1440 && escalate >= 1 && escalate <= 720 && critical > escalate && critical <= 1440)) {
    redirect("/pranajiva/orders?settings=invalid#attention-settings")
  }

  await getDbPool().query(
    `UPDATE orders.attention_settings
        SET payment_pending_minutes = $1, escalate_hours = $2, critical_hours = $3,
            cancel_allowed_emails = $4, updated_by = $5, updated_at = NOW()
      WHERE brand = 'pranajiva'`,
    [pending, escalate, critical, emails, me!.email]
  )
  refresh()
  redirect("/pranajiva/orders?settings=saved#attention-settings")
}
