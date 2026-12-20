"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { getCurrentSession } from "@/lib/auth"
import { getDbPool } from "@/lib/db"

export async function saveSmsGuard(formData: FormData): Promise<void> {
  const me = await getCurrentSession()
  if (!me?.userId) redirect("/login")
  const num = (k: string) => {
    const t = String(formData.get(k) ?? "").trim()
    return /^\d{1,6}$/.test(t) ? Number(t) : NaN
  }
  const sample = num("sampleCodesPerDay")
  const unusual = num("unusualPerHour")
  const low = num("lowBalanceAt")
  if (!(sample >= 0 && sample <= 5000 && unusual >= 5 && unusual <= 5000 && low >= 0)) {
    redirect(`/messaging?error=${encodeURIComponent("SMS limits: use whole numbers. Sample codes 0 to 5000, unusual activity 5 to 5000.")}`)
  }
  await getDbPool().query(
    `UPDATE crossfriend.otp_guard_settings
        SET sample_codes_per_day = $1, unusual_per_hour = $2, low_balance_at = $3, updated_by = $4, updated_at = NOW() WHERE id`,
    [sample, unusual, low, me!.email]
  )
  revalidatePath("/messaging")
  redirect("/messaging?saved=1#sms-alerts")
}

export async function resolveSmsAlert(formData: FormData): Promise<void> {
  const me = await getCurrentSession()
  if (!me?.userId) redirect("/login")
  const id = String(formData.get("id") ?? "")
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    await getDbPool().query(
      `UPDATE crossfriend.otp_alerts SET resolved_at = NOW(), resolved_by = $2 WHERE id = $1::uuid AND resolved_at IS NULL`,
      [id, me!.email]
    )
  }
  revalidatePath("/", "layout")
  redirect("/messaging#sms-alerts")
}
