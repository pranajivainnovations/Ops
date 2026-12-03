"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

import type { ReadinessData, ReadinessEvent } from "./readiness-types"

/**
 * GEO Readiness & Pending Actions, through the backend (/ops/geo). Records people's details and manual
 * statuses only; nothing is sent, posted or changed on the website, and no provider is called.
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

export async function geoReadiness(siteId: string): Promise<{ data?: ReadinessData; error?: string }> {
  const { data, error } = await geo<ReadinessData>({ action: "readiness", siteId })
  return error ? { error } : { data: data! }
}

export async function geoReadinessHistory(siteId: string, itemId: string): Promise<{ events?: ReadinessEvent[]; error?: string }> {
  const { data, error } = await geo<{ events: ReadinessEvent[] }>({ action: "readiness_history", siteId, itemId })
  return error ? { error } : { events: data!.events }
}

export async function geoUpdateReadiness(siteId: string, itemId: string, input: Record<string, unknown>): Promise<Result> {
  const { error } = await geo({ action: "readiness_update", siteId, itemId, ...input })
  if (error) return { error }
  refresh()
  return { ok: "Saved" }
}

export async function geoAddReadiness(siteId: string, input: Record<string, unknown>): Promise<Result> {
  const { error } = await geo({ action: "readiness_add", siteId, ...input })
  if (error) return { error }
  refresh()
  return { ok: "Added" }
}

export async function geoRetireReadiness(siteId: string, itemId: string, note: string): Promise<Result> {
  const { error } = await geo({ action: "readiness_retire", siteId, itemId, note })
  if (error) return { error }
  refresh()
  return { ok: "Removed (kept in the history)" }
}
