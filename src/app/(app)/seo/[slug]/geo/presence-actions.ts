"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

import type { CsvPreview, Presence, PresenceDetail, PresenceView } from "./presence-types"

/**
 * Sprint 5B — the external presence register, through the backend (/ops/geo). Manual entry and
 * review only: nothing here fetches an external page, edits a listing or profile, or contacts anyone.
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

export async function geoPresences(siteId: string): Promise<{ data?: PresenceView; error?: string }> {
  const { data, error } = await geo<PresenceView>({ action: "presences", siteId })
  return error ? { error } : { data: data! }
}

export async function geoPresence(siteId: string, presenceId: string): Promise<{ data?: PresenceDetail; error?: string }> {
  const { data, error } = await geo<PresenceDetail>({ action: "presence", siteId, presenceId })
  return error ? { error } : { data: data! }
}

export async function geoCreatePresence(siteId: string, input: Record<string, unknown>): Promise<Result & { id?: string }> {
  const { data, error } = await geo<Presence>({ ...input, action: "presence_create", siteId })
  if (error) return { error }
  refresh()
  return { ok: "Added to the register.", id: data!.id }
}

export async function geoAddConnected(siteId: string, accountId: string): Promise<Result> {
  const { error } = await geo({ action: "presence_connected", siteId, accountId })
  if (error) return { error }
  refresh()
  return { ok: "Added as official." }
}

export async function geoCheckPresence(siteId: string, presenceId: string, input: Record<string, unknown>): Promise<Result> {
  const { error } = await geo({ ...input, action: "presence_check", siteId, presenceId })
  if (error) return { error }
  refresh()
  return { ok: "Check recorded." }
}

export async function geoCorrectPresence(siteId: string, presenceId: string, input: { field: string; result: string; note: string; evidenceUrl?: string }): Promise<Result> {
  const { error } = await geo({ ...input, action: "presence_correct", siteId, presenceId })
  if (error) return { error }
  refresh()
  return { ok: "Correction recorded." }
}

export async function geoPresenceStatus(siteId: string, presenceId: string, status: string, note: string): Promise<Result> {
  const { error } = await geo({ action: "presence_status", siteId, presenceId, status, note })
  if (error) return { error }
  refresh()
  return { ok: "Status changed." }
}

export async function geoUpdatePresence(siteId: string, presenceId: string, input: Record<string, unknown>): Promise<Result> {
  const { error } = await geo({ ...input, action: "presence_update", siteId, presenceId })
  if (error) return { error }
  refresh()
  return { ok: "Saved." }
}

export async function geoPresenceCsvPreview(siteId: string, csv: string): Promise<{ data?: CsvPreview; error?: string }> {
  const { data, error } = await geo<CsvPreview>({ action: "presence_csv_preview", siteId, csv })
  return error ? { error } : { data: data! }
}

export async function geoPresenceCsvImport(siteId: string, csv: string, digest: string): Promise<Result> {
  const { data, error } = await geo<{ added: number; skipped: number }>({ action: "presence_csv_import", siteId, csv, digest })
  if (error) return { error }
  refresh()
  return { ok: `Added ${data!.added}; skipped ${data!.skipped}. Every new entry starts as proposed.` }
}

export async function geoPresenceCsvExport(siteId: string): Promise<{ csv?: string; error?: string }> {
  const { data, error } = await geo<{ csv: string }>({ action: "presence_csv_export", siteId })
  return error ? { error } : { csv: data!.csv }
}
