"use server"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"
import { getDbPool } from "@/lib/db"
import { loadKnowledgeBase } from "@/lib/pranajiva/knowledge-base"
import { notifyTeam } from "@/lib/push"

import type { Checks, ImpactView, InterventionDetail, InterventionsView, ProposalsView, RefsView } from "./intervention-types"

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

/* ── 4A–4E ───────────────────────────────────────────────────────────────────────────────────── */

export async function geoProposals(siteId: string): Promise<{ data?: ProposalsView; error?: string }> {
  const { data, error } = await geo<ProposalsView>({ action: "intervention_proposals", siteId })
  return error ? { error } : { data: data! }
}

export async function geoRefs(siteId: string, interventionId: string): Promise<{ data?: RefsView; error?: string }> {
  const { data, error } = await geo<RefsView>({ action: "intervention_refs", siteId, interventionId })
  return error ? { error } : { data: data! }
}

export async function geoChecks(siteId: string, interventionId: string): Promise<{ data?: Checks; error?: string }> {
  const { data, error } = await geo<Checks>({ action: "intervention_checks", siteId, interventionId })
  return error ? { error } : { data: data! }
}

export async function geoImpact(siteId: string, interventionId: string): Promise<{ data?: ImpactView; error?: string }> {
  const { data, error } = await geo<ImpactView>({ action: "intervention_impact", siteId, interventionId })
  return error ? { error } : { data: data! }
}

export async function geoFreezeImpact(siteId: string, interventionId: string, window: number, reason: string): Promise<Result> {
  const { data, error } = await geo<{ frozen: boolean; revision: number }>({ action: "intervention_freeze", siteId, interventionId, window, reason })
  return error ? { error } : { ok: `${window}-day comparison frozen (revision ${data!.revision}).` }
}

/** Link or unlink a Research topic, CMS document, Catalogue product, Board task or website change. */
export async function geoSetRef(siteId: string, interventionId: string, input: Record<string, unknown>): Promise<Result> {
  if (input.kind === "research" && input.remove !== true) {
    /* The topic must exist in the 432-topic index (read from Drive, as the Research section does). */
    const kb = await loadKnowledgeBase().catch(() => null)
    const key = String(input.key ?? "").trim()
    const topic = kb?.topics?.topics.find((t) => t.key.toLowerCase() === key.toLowerCase())
    if (kb?.topics && !topic) return { error: `No research topic ${key} in the topic index.` }
    if (topic) input = { ...input, key: topic.key, title: topic.title }
  }
  const { error } = await geo({ ...input, action: "intervention_ref", siteId, interventionId })
  return error ? { error } : { ok: input.remove === true ? "Unlinked." : "Linked." }
}

/** Open Team Board tasks, for "Link existing task". */
export async function geoOpenBoardTasks(): Promise<Array<{ id: string; body: string; assignee: string | null; dueOn: string | null }>> {
  const session = await getCurrentSession()
  if (!session?.userId) return []
  const { rows } = await getDbPool()
    .query<{ id: string; body: string; assignee: string | null; due_on: string | null }>(
      `SELECT m.id, LEFT(m.body, 140) AS body, COALESCE(u.name, u.email) AS assignee, m.due_on::text AS due_on FROM crossfriend.team_messages m
         LEFT JOIN baker_network.ops_users u ON u.id = m.assignee_id
        WHERE m.is_task AND NOT m.is_done AND m.deleted_at IS NULL ORDER BY m.created_at DESC LIMIT 100`
    )
    .catch(() => ({ rows: [] as Array<{ id: string; body: string; assignee: string | null; due_on: string | null }> }))
  return rows.map((r) => ({ id: r.id, body: r.body, assignee: r.assignee, dueOn: r.due_on }))
}

/**
 * "Create task": a task on the existing Team Board (same table, same notifications as posting it
 * there), then linked to the improvement. The Board stays the one place tasks are tracked.
 */
export async function geoCreateBoardTask(siteId: string, interventionId: string, input: { body: string; assigneeId: string; dueOn: string }): Promise<Result> {
  const session = await getCurrentSession()
  if (!session?.userId) return { error: "Your session has expired. Sign in again." }
  const body = String(input.body ?? "").trim().slice(0, 4000)
  if (!body) return { error: "Write what the task is." }
  const assignee = /^[0-9a-f-]{36}$/i.test(input.assigneeId ?? "") ? input.assigneeId : null
  const dueOn = /^\d{4}-\d{2}-\d{2}$/.test(input.dueOn ?? "") ? input.dueOn : null
  const { rows } = await getDbPool().query(`INSERT INTO crossfriend.team_messages (author_id, body, is_task, assignee_id, due_on) VALUES ($1, $2, TRUE, $3, $4) RETURNING id`, [
    session.userId,
    body,
    assignee,
    dueOn,
  ])
  const taskId = rows[0].id as string
  const { rows: who } = await getDbPool().query(`SELECT COALESCE(name, email) AS name FROM baker_network.ops_users WHERE id = $1`, [session.userId])
  const author = who[0]?.name ?? "Someone"
  const preview = body.length > 120 ? `${body.slice(0, 117)}…` : body
  await notifyTeam({ title: `${author} added a task`, body: preview, url: "/board", tag: "ops-board" }, { exceptUserId: session.userId }).catch(() => undefined)
  if (assignee && assignee !== session.userId)
    await notifyTeam({ title: `${author} assigned you a task`, body: preview, url: "/board?view=tasks", tag: "ops-task" }, { onlyUserId: assignee }).catch(() => undefined)
  const { error } = await geo({ action: "intervention_ref", siteId, interventionId, kind: "board", id: taskId })
  return error ? { error: `The task was added to the Team Board, but linking it failed: ${error}` } : { ok: "Task added to the Team Board and linked." }
}
