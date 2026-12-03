"use server"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

import type { InterventionDetail, InterventionsView } from "./intervention-types"

/**
 * Sprint 4 improvements, through the backend (/ops/geo). Recording a change here never edits the
 * website, the CMS or the catalogue, and never publishes anything.
 *
 * Only async functions are exported ("use server").
 */

type Result = { error?: string; ok?: string }

async function geo<T = unknown>(body: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const session = await getCurrentSession()
  if (!session?.userId) return { data: null, error: "Your session has expired. Sign in again." }
  return callBackend<T>("/ops/geo", { ...body, opsUserId: session.userId })
}

export async function geoInterventions(siteId: string): Promise<{ data?: InterventionsView; error?: string }> {
  const { data, error } = await geo<InterventionsView>({ action: "interventions", siteId })
  return error ? { error } : { data: data! }
}

export async function geoIntervention(siteId: string, interventionId: string): Promise<{ data?: InterventionDetail; error?: string }> {
  const { data, error } = await geo<InterventionDetail>({ action: "intervention", siteId, interventionId })
  return error ? { error } : { data: data! }
}

export async function geoCreateIntervention(siteId: string, input: Record<string, unknown>): Promise<Result & { id?: string; number?: number }> {
  const { data, error } = await geo<{ id: string; number: number }>({ ...input, action: "intervention_create", siteId })
  return error ? { error } : { ok: `IV-${data!.number} created.`, id: data!.id, number: data!.number }
}

export async function geoInterventionDetails(siteId: string, interventionId: string, input: Record<string, unknown>): Promise<Result> {
  const { data, error } = await geo<{ changed: string[] }>({ ...input, action: "intervention_details", siteId, interventionId })
  return error ? { error } : { ok: data!.changed.length ? "Saved." : "Nothing changed." }
}

export async function geoInterventionScope(siteId: string, interventionId: string, input: Record<string, unknown>): Promise<Result> {
  const { data, error } = await geo<{ baselineOutOfDate: boolean }>({ ...input, action: "intervention_scope", siteId, interventionId })
  if (error) return { error }
  return { ok: data!.baselineOutOfDate ? "Scope saved. The baseline was frozen for the earlier scope — capture a fresh one before the change goes live." : "Scope saved." }
}

export async function geoInterventionStatus(siteId: string, interventionId: string, input: Record<string, unknown>): Promise<Result> {
  const { data, error } = await geo<{ status: string; baseline?: { revision: number; retrospective: boolean } | null; rolledBack?: boolean }>({
    ...input,
    action: "intervention_status",
    siteId,
    interventionId,
  })
  if (error) return { error }
  const b = data!.baseline
  return {
    ok: data!.rolledBack
      ? "Rollback recorded. Verify it once it is live."
      : b
        ? `Saved. Baseline ${b.retrospective ? "reconstructed from data dated before the change (labelled retrospective)" : "frozen"}.`
        : "Saved.",
  }
}

export async function geoInterventionBaseline(siteId: string, interventionId: string, reason: string): Promise<Result> {
  const { data, error } = await geo<{ revision: number }>({ action: "intervention_baseline", siteId, interventionId, reason })
  return error ? { error } : { ok: `Baseline revision ${data!.revision} frozen.` }
}
