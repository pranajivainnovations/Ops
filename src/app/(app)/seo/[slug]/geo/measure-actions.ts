"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

import type { ScheduleRow, ScheduleView, TrendSnapshot, TrendsView, ValidationReport, ValidationSetRow } from "./measure-types"

/**
 * Sprint 3A–3B through the backend (/ops/geo): the weekly schedule, run designation, trends and
 * independent accuracy checks. Saving or enabling a schedule never sends anything by itself; a run
 * is only ever sent by the backend's dispatcher inside an enabled schedule's window.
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

const refresh = () => revalidatePath("/seo", "layout")

/* Reads */

export async function geoSchedule(siteId: string): Promise<{ data?: ScheduleView; error?: string }> {
  const { data, error } = await geo<ScheduleView>({ action: "schedule", siteId })
  return error ? { error } : { data: data! }
}

export async function geoTrends(siteId: string): Promise<{ data?: TrendsView; error?: string }> {
  const { data, error } = await geo<TrendsView>({ action: "trends", siteId })
  return error ? { error } : { data: data! }
}

export async function geoTrendSnapshots(siteId: string): Promise<{ snapshots?: TrendSnapshot[]; error?: string }> {
  const { data, error } = await geo<{ snapshots: TrendSnapshot[] }>({ action: "trend_snapshots", siteId })
  return error ? { error } : { snapshots: data!.snapshots }
}

export async function geoValidationSets(siteId: string): Promise<{ sets?: ValidationSetRow[]; error?: string }> {
  const { data, error } = await geo<{ sets: ValidationSetRow[] }>({ action: "validation_sets", siteId })
  return error ? { error } : { sets: data!.sets }
}

export async function geoValidation(siteId: string, setId: string): Promise<{ data?: ValidationReport; error?: string }> {
  const { data, error } = await geo<ValidationReport>({ action: "validation_get", siteId, setId })
  return error ? { error } : { data: data! }
}

/* Decisions */

export async function geoScheduleSave(
  siteId: string,
  input: { weekday: number; localTime: string; timezone: string; windowHours: number; engines: Array<{ provider: string; model: string; maxReservationUsd?: number | null }>; geminiLimitationAccepted: boolean }
): Promise<Result> {
  const { data, error } = await geo<ScheduleRow>({ action: "schedule_save", siteId, ...input })
  if (error) return { error }
  refresh()
  return { ok: `Saved as version ${data!.version} — off until you enable it.` }
}

export async function geoScheduleEnable(siteId: string, version: number, scopeHash: string): Promise<Result> {
  const { error } = await geo({ action: "schedule_enable", siteId, version, scopeHash })
  if (error) return { error }
  refresh()
  return { ok: "Enabled. The first run is sent when the next window opens." }
}

export async function geoScheduleDisable(siteId: string, reason: string): Promise<Result> {
  const { data, error } = await geo<{ stopped: number }>({ action: "schedule_disable", siteId, reason })
  if (error) return { error }
  refresh()
  return { ok: `Switched off.${data!.stopped ? ` ${data!.stopped} unsent request(s) stopped.` : ""}` }
}

export async function geoRunPurpose(siteId: string, runId: string, purpose: string, window: string, note: string): Promise<Result> {
  const { data, error } = await geo<{ purpose: string; window: string | null }>({ action: "run_purpose", siteId, runId, purpose, window: window || null, note })
  if (error) return { error }
  refresh()
  return { ok: `Now ${data!.purpose}${data!.window ? ` for the week of ${data!.window}` : ""}.` }
}

export async function geoTrendSnapshot(siteId: string, reason: string): Promise<Result> {
  const { data, error } = await geo<{ revision: number }>({ action: "trend_snapshot", siteId, reason })
  if (error) return { error }
  refresh()
  return { ok: `Frozen as revision ${data!.revision}.` }
}

export async function geoValidationCreate(siteId: string, runIds: string[]): Promise<Result & { id?: string }> {
  const { data, error } = await geo<{ id: string; items: number }>({ action: "validation_create", siteId, runIds })
  if (error) return { error }
  refresh()
  return { ok: `Created with ${data!.items} items to label.`, id: data!.id }
}

export async function geoValidationLabel(siteId: string, setId: string, itemKey: string, verdict: string, correctValue: string, note: string): Promise<Result> {
  const { error } = await geo({ action: "validation_label", siteId, setId, itemKey, verdict, correctValue, note })
  if (error) return { error }
  refresh()
  return { ok: "Saved." }
}

export async function geoValidationClose(siteId: string, setId: string): Promise<Result> {
  const { error } = await geo({ action: "validation_close", siteId, setId })
  if (error) return { error }
  refresh()
  return { ok: "Closed: these labels are now frozen as the holdout for the next rules version." }
}
