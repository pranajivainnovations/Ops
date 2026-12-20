import { getDbPool } from "@/lib/db"

/**
 * SMS alerts and limits, written by the backend (services/messaging/otp-guard.ts). OPS shows the
 * alerts, lets a person mark one as dealt with, and edits the limits.
 */

export const ALERT_TITLE: Record<string, string> = {
  balance_empty: "SMS balance has run out: customers cannot sign in",
  balance_low: "SMS balance is low",
  unusual_volume: "Unusual number of sign-in codes",
  codes_not_used: "Sign-in codes may not be arriving",
  sample_codes_used_up: "Today's sample codes are used up",
}

/** Shown on every OPS screen. The others wait on the Messaging page. */
export const URGENT_ALERTS = ["balance_empty", "balance_low", "codes_not_used", "unusual_volume"]

export interface SmsAlert {
  id: string
  kind: string
  detail: string
  occurrences: number
  firstSeenAt: string
  lastSeenAt: string
  resolvedAt: string | null
  resolvedBy: string | null
}

export interface SmsGuard {
  sampleCodesPerDay: number
  unusualPerHour: number
  lowBalanceAt: number
  balance: number | null
  balanceCheckedAt: string | null
  balanceTrusted: boolean
  updatedBy: string | null
  codesToday: number
  sampleCodesToday: number
}

export async function smsGuardReady(): Promise<boolean> {
  try {
    const { rows } = await getDbPool().query(`SELECT to_regclass('crossfriend.otp_alerts') IS NOT NULL AS ok`)
    return rows[0]?.ok === true
  } catch {
    return false
  }
}

const alertRow = (r: Record<string, unknown>): SmsAlert => ({
  id: String(r.id),
  kind: String(r.kind),
  detail: String(r.detail),
  occurrences: Number(r.occurrences),
  firstSeenAt: new Date(r.first_seen_at as string).toISOString(),
  lastSeenAt: new Date(r.last_seen_at as string).toISOString(),
  resolvedAt: r.resolved_at ? new Date(r.resolved_at as string).toISOString() : null,
  resolvedBy: (r.resolved_by as string) ?? null,
})

export async function openSmsAlerts(): Promise<SmsAlert[]> {
  if (!(await smsGuardReady())) return []
  const { rows } = await getDbPool().query(`SELECT * FROM crossfriend.otp_alerts WHERE resolved_at IS NULL ORDER BY first_seen_at DESC`)
  return rows.map(alertRow)
}

export async function recentSmsAlerts(): Promise<SmsAlert[]> {
  const { rows } = await getDbPool().query(
    `SELECT * FROM crossfriend.otp_alerts ORDER BY (resolved_at IS NULL) DESC, last_seen_at DESC LIMIT 15`
  )
  return rows.map(alertRow)
}

export async function smsGuard(): Promise<SmsGuard | null> {
  if (!(await smsGuardReady())) return null
  const { rows } = await getDbPool().query(
    `SELECT g.*, t.codes, t.sample FROM crossfriend.otp_guard_settings g
      CROSS JOIN (SELECT count(*)::int AS codes, count(*) FILTER (WHERE purpose = 'sample')::int AS sample
                    FROM crossfriend.otp_attempts
                   WHERE status <> 'send_failed'
                     AND requested_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata') t
     WHERE g.id`
  )
  const r = rows[0]
  if (!r) return null
  return {
    sampleCodesPerDay: Number(r.sample_codes_per_day),
    unusualPerHour: Number(r.unusual_per_hour),
    lowBalanceAt: Number(r.low_balance_at),
    balance: r.balance === null ? null : Number(r.balance),
    balanceCheckedAt: r.balance_checked_at ? new Date(r.balance_checked_at).toISOString() : null,
    balanceTrusted: r.balance_trusted === true,
    updatedBy: r.updated_by ?? null,
    codesToday: Number(r.codes),
    sampleCodesToday: Number(r.sample),
  }
}
