"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

import type { AcquisitionView, AttributionView, ConversionsView, Exclusion, Ga4Check, Ga4StatusView, ReconciliationView } from "./ga4-types"

/**
 * Google Analytics 4 (read-only) and Business Impact, through the backend (/ops/seo). Nothing in GA4 is
 * changed from here; test-order exclusions only affect OPS totals and are kept with who and why.
 *
 * Only async functions are exported ("use server").
 */

interface Result {
  error?: string
  ok?: string
}

async function seo<T = unknown>(body: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const session = await getCurrentSession()
  if (!session?.userId) return { data: null, error: "Your session has expired. Sign in again." }
  return callBackend<T>("/ops/seo", { ...body, opsUserId: session.userId })
}

function done(error: string | null, ok: string): Result {
  if (error) return { error }
  revalidatePath("/seo", "layout")
  return { ok }
}

export async function ga4Status(siteId: string): Promise<{ data?: Ga4StatusView; error?: string }> {
  const { data, error } = await seo<Ga4StatusView>({ action: "ga4_status", siteId })
  return error ? { error } : { data: data! }
}

export async function saveGa4(siteId: string, settings: { propertyId: string; streamId: string; measurementId: string }): Promise<Result> {
  const { error } = await seo({ action: "ga4_settings_save", siteId, settings })
  return done(error, "Saved. Press “Check access” to verify the property before turning the import on.")
}

export async function checkGa4(siteId: string): Promise<Result> {
  const { data, error } = await seo<{ status: string; checks: Ga4Check[] }>({ action: "ga4_audit", siteId })
  if (error) return { error }
  revalidatePath("/seo", "layout")
  const bad = data!.checks.filter((c) => c.ok === false).length
  return data!.status === "failed"
    ? { error: data!.checks.find((c) => c.ok === false)?.detail ?? "The check failed." }
    : { ok: data!.status === "verified" ? "Verified — every check passed." : `Access works; ${bad} check(s) need attention (listed below).` }
}

export async function setGa4(siteId: string, enabled: boolean): Promise<Result> {
  const { error } = await seo({ action: "ga4_enabled", siteId, enabled })
  return done(error, enabled ? "Daily GA4 import turned on. It runs at 7:40 AM IST; use Import now for the first 90 days." : "Daily GA4 import turned off. Imported data is kept.")
}

export async function importGa4Now(siteId: string): Promise<Result> {
  const { data, error } = await seo<{ status: string; rows: number; added: number; changed: number; from: string; to: string; problems: string[] }>({ action: "ga4_sync", siteId })
  if (error) return { error }
  const d = data!
  return done(null, `Imported ${d.from} to ${d.to}: ${d.rows} rows (${d.added} new, ${d.changed} revised)${d.status === "partial" ? ` — ${d.problems.length} report(s) failed; see below.` : "."}`)
}

export async function uploadGa4Csv(siteId: string, report: string, csv: string, note: string): Promise<Result> {
  const { data, error } = await seo<{ rows: number; added: number; changed: number }>({ action: "ga4_csv", siteId, report, csv, note })
  if (error) return { error }
  return done(null, `Stored ${data!.rows} rows (${data!.added} new, ${data!.changed} revised), labelled as a file import.`)
}

export async function loadAcquisition(siteId: string, days: number): Promise<{ data?: AcquisitionView; error?: string }> {
  const { data, error } = await seo<AcquisitionView>({ action: "acquisition", siteId, days })
  return error ? { error } : { data: data! }
}

export async function loadConversions(siteId: string, days: number): Promise<{ data?: ConversionsView; error?: string }> {
  const { data, error } = await seo<ConversionsView>({ action: "conversions", siteId, days })
  return error ? { error } : { data: data! }
}

export async function loadReconciliation(siteId: string, days: number): Promise<{ data?: ReconciliationView; error?: string }> {
  const { data, error } = await seo<ReconciliationView>({ action: "reconciliation", siteId, days })
  return error ? { error } : { data: data! }
}

export async function loadExclusions(siteId: string): Promise<{ data?: Exclusion[]; error?: string }> {
  const { data, error } = await seo<Exclusion[]>({ action: "order_exclusions", siteId })
  return error ? { error } : { data: data! }
}

export async function excludeTestOrder(siteId: string, displayId: number, reason: string): Promise<Result> {
  const { error } = await seo({ action: "order_exclude", siteId, displayId, reason })
  return done(error, `Order #${displayId} is left out of OPS totals. It stays listed below and can be restored.`)
}

export async function restoreTestOrder(siteId: string, exclusionId: string, note: string): Promise<Result> {
  const { error } = await seo({ action: "order_restore", siteId, exclusionId, note })
  return done(error, "Restored — it counts again. The exclusion and the restore are both kept.")
}

export async function loadAttribution(siteId: string, days: number, variantIds?: string[]): Promise<{ data?: AttributionView; error?: string }> {
  const { data, error } = await seo<AttributionView>({ action: "attribution", siteId, days, ...(variantIds?.length ? { variantIds } : {}) })
  return error ? { error } : { data: data! }
}
