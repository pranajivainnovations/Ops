"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"
import { loadKnowledgeBase } from "@/lib/pranajiva/knowledge-base"

import type { DistributionData, ExternalProposal, ExternalStepsData } from "./authority-types"

/**
 * Sprint 5C (content links) and 5D (outside work), through the backend (/ops/geo). Nothing here
 * posts, sends, contacts anyone, edits a listing or creates a Board task.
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

export async function geoDistribution(siteId: string): Promise<{ data?: DistributionData; error?: string }> {
  const { data, error } = await geo<DistributionData>({ action: "distribution", siteId })
  return error ? { error } : { data: data! }
}

/** Link content to a question, a Research topic (checked against the 432-topic index), a page or a product. */
export async function geoLinkAsset(siteId: string, input: Record<string, unknown>): Promise<Result> {
  if (input.targetKind === "research") {
    const kb = await loadKnowledgeBase().catch(() => null)
    const key = String(input.targetKey ?? "").trim()
    const topic = kb?.topics?.topics.find((t) => t.key.toLowerCase() === key.toLowerCase())
    if (kb?.topics && !topic) return { error: `No research topic ${key} in the topic index.` }
    if (topic) input = { ...input, targetKey: topic.key, targetLabel: topic.title }
  }
  const { error } = await geo({ ...input, action: "asset_link", siteId })
  if (error) return { error }
  refresh()
  return { ok: "Linked." }
}

export async function geoUnlinkAsset(siteId: string, linkId: string, note: string): Promise<Result> {
  const { error } = await geo({ action: "asset_unlink", siteId, linkId, note })
  if (error) return { error }
  refresh()
  return { ok: "Unlinked (kept in the history)." }
}

export async function geoExternalProposals(siteId: string): Promise<{ data?: { version: string; proposals: ExternalProposal[]; open: number }; error?: string }> {
  const { data, error } = await geo<{ version: string; proposals: ExternalProposal[]; open: number }>({ action: "external_proposals", siteId })
  return error ? { error } : { data: data! }
}

export async function geoConfirmExternal(siteId: string, input: Record<string, unknown>): Promise<Result & { id?: string; number?: number }> {
  const { data, error } = await geo<{ id: string; number: number }>({ ...input, action: "external_confirm", siteId })
  if (error) return { error }
  refresh()
  return { ok: `Proposed as IV-${data!.number}. Nothing was sent or created anywhere else.`, id: data!.id, number: data!.number }
}

export async function geoExternalSteps(siteId: string, interventionId: string): Promise<{ data?: ExternalStepsData; error?: string }> {
  const { data, error } = await geo<ExternalStepsData>({ action: "external_steps", siteId, interventionId })
  return error ? { error } : { data: data! }
}

export async function geoAddExternalStep(siteId: string, interventionId: string, input: Record<string, unknown>): Promise<Result> {
  const { error } = await geo({ ...input, action: "external_step", siteId, interventionId })
  if (error) return { error }
  refresh()
  return { ok: "Step recorded." }
}
