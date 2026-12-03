"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

import type { AlertsView, AlertThresholds, CoverageView, WeeklyReport, WeeklySnapshotRow } from "./report-types"

/**
 * Topics (3C), the weekly report and alerts (3F), through the backend (/ops/geo). Reading these never
 * sends anything anywhere; alerts are shown in OPS only.
 *
 * Only async functions are exported ("use server").
 */

interface Result {
  error?: string
  ok?: string
}

async function geo<T = unknown>(body: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const session = await getCurrentSession()
  if (!session?.userId) return { data: null, error: "Your session has expired. Sign in again." }
  return callBackend<T>("/ops/geo", { ...body, opsUserId: session.userId })
}

export async function geoCoverage(siteId: string): Promise<{ data?: CoverageView; error?: string }> {
  const { data, error } = await geo<CoverageView>({ action: "coverage", siteId })
  return error ? { error } : { data: data! }
}

export async function geoWeekly(siteId: string): Promise<{ data?: WeeklyReport; error?: string }> {
  const { data, error } = await geo<WeeklyReport>({ action: "weekly", siteId })
  return error ? { error } : { data: data! }
}

export async function geoWeeklySnapshots(siteId: string): Promise<{ snapshots?: WeeklySnapshotRow[]; error?: string }> {
  const { data, error } = await geo<{ snapshots: WeeklySnapshotRow[] }>({ action: "weekly_snapshots", siteId })
  return error ? { error } : { snapshots: data!.snapshots }
}

export async function geoFreezeWeekly(siteId: string, reason: string): Promise<Result> {
  const { data, error } = await geo<{ revision: number }>({ action: "weekly_freeze", siteId, reason })
  if (error) return { error }
  revalidatePath("/seo", "layout")
  return { ok: `Frozen as revision ${data!.revision}.` }
}

export async function geoAlerts(siteId: string): Promise<{ data?: AlertsView; error?: string }> {
  const { data, error } = await geo<AlertsView>({ action: "alerts", siteId })
  return error ? { error } : { data: data! }
}

export async function geoSaveAlertSettings(siteId: string, enabled: boolean, thresholds: AlertThresholds): Promise<Result> {
  const { error } = await geo({ action: "alert_settings", siteId, enabled, thresholds })
  if (error) return { error }
  revalidatePath("/seo", "layout")
  return { ok: enabled ? "Saved. Alerts are on: checked hourly, shown here and sent nowhere." : "Saved. Alerts are off (preview only)." }
}

export async function geoSetAlertStatus(siteId: string, alertId: string, status: "acknowledged" | "resolved", note: string): Promise<Result> {
  const { error } = await geo({ action: "alert_status", siteId, alertId, status, note })
  if (error) return { error }
  revalidatePath("/seo", "layout")
  return { ok: status === "acknowledged" ? "Acknowledged." : "Resolved." }
}
