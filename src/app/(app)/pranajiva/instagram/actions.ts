"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

/**
 * Every write the Instagram screens make — all through the backend, which alone can open the sealed
 * tokens and enforce the sending rules. Nothing here ever receives a token back.
 */

export interface Result {
  error?: string
  ok?: string
}

export interface ConnectCheck {
  step: string
  ok: boolean
  detail: string
}

export interface Settings {
  aiEnabled: boolean
  replyMode: "manual" | "approve" | "auto"
  aiModel: string
  brandVoice: string
  autoCategories: string[]
  autoHideSpam: boolean
  autoReplyHourlyCap: number
  aiDailyLimit: number
}

export interface Reading {
  category: string
  sentiment: string
  risk: string
  language: string
  needsHuman: boolean
  intentCampaignId: string | null
  reason: string
  reply: string | null
  model: string
}

const ROOT = "/pranajiva/instagram"

async function ig<T = unknown>(body: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const session = await getCurrentSession()
  if (!session?.userId) return { data: null, error: "Your session has expired. Sign in again." }
  return callBackend<T>("/ops/meta", { ...body, opsUserId: session.userId })
}

function done(error: string | null, ok?: string): Result {
  if (error) return { error }
  revalidatePath(ROOT, "layout")
  return ok ? { ok } : {}
}

/* ── Connection and settings ───────────────────────────────────────────────────────────────── */

export async function connectAccount(
  _prev: Result & { checks?: ConnectCheck[] },
  formData: FormData
): Promise<Result & { checks?: ConnectCheck[] }> {
  const token = String(formData.get("token") ?? "").trim()
  if (!token) return { error: "Paste the System User access token." }
  const { data, error } = await ig<{ username: string; checks: ConnectCheck[] }>({
    action: "connect",
    token,
    igUserId: String(formData.get("igUserId") ?? "").trim(),
    pageId: String(formData.get("pageId") ?? "").trim() || undefined,
    workspace: "pranajiva",
  })
  if (error) return { error }
  revalidatePath(ROOT, "layout")
  return { ok: `Connected @${data?.username}. The token is stored encrypted and cannot be read back.`, checks: data?.checks }
}

export async function disconnectAccount(accountId: string): Promise<Result> {
  const { error } = await ig({ action: "disconnect", accountId })
  return done(error, "Disconnected. Campaigns are paused and the tokens are deleted.")
}

export async function getSettings(accountId: string): Promise<{ settings?: Settings; error?: string }> {
  const { data, error } = await ig<{ settings: Settings }>({ action: "settings_get", accountId })
  return error ? { error } : { settings: data!.settings }
}

export async function saveSettings(accountId: string, settings: Partial<Settings>): Promise<Result> {
  const { error } = await ig({ action: "settings_save", accountId, settings })
  return done(error, "Saved.")
}

export async function testReading(
  accountId: string,
  text: string,
  mediaId?: string
): Promise<{ error?: string; reading?: Reading; keywordCampaign?: string | null; intentCampaign?: string | null }> {
  if (!text.trim()) return { error: "Type a comment to try." }
  const { data, error } = await ig<{ reading: Reading; keywordCampaign: string | null; intentCampaign: string | null }>({
    action: "test_reading",
    accountId,
    text,
    mediaId,
  })
  return error ? { error } : { ...data! }
}

/* ── Posts ─────────────────────────────────────────────────────────────────────────────────── */

export async function syncMedia(accountId: string): Promise<Result> {
  const { data, error } = await ig<{ count: number }>({ action: "media_sync", accountId })
  return done(error, `Loaded ${data?.count ?? 0} posts from Instagram.`)
}

export async function saveMediaNote(accountId: string, mediaId: string, note: string): Promise<Result> {
  const { error } = await ig({ action: "media_note", accountId, mediaId, note })
  return done(error, "Saved.")
}

/* ── Campaigns ─────────────────────────────────────────────────────────────────────────────── */

export interface CampaignInput {
  campaignId?: string
  accountId: string
  name: string
  status: "active" | "paused"
  /** Any one is enough. "any_comment" stands alone. */
  triggers: Array<{ kind: "keyword" | "any_comment" | "intent"; matchMode?: "exact" | "word" | "contains"; keywords?: string[]; intent?: string }>
  mediaIds: string[]
  respondWith: "dm" | "reply" | "both"
  dmTemplates: string[]
  replyTemplates: string[]
  lateReplyTemplates: string[]
  hideAfter: boolean
  linkUrl: string
  resourceName: string
  /** Optional PranaJiva offer; its link fills {offer} in DMs only while it runs. */
  offerCampaignId: string | null
  oncePerPerson: boolean
  dailyDmCap: number
  priority: number
  startsAt: string | null
  endsAt: string | null
}

export async function saveCampaign(input: CampaignInput): Promise<Result & { id?: string }> {
  const { data, error } = await ig<{ campaign: { id: string } }>({ action: "campaign_save", ...input })
  if (error) return { error }
  revalidatePath(ROOT, "layout")
  return { ok: input.status === "active" ? "Saved and live." : "Saved, paused.", id: data?.campaign.id }
}

export async function setCampaignStatus(campaignId: string, status: "active" | "paused" | "archived"): Promise<Result> {
  const { error } = await ig({ action: "campaign_status", campaignId, status })
  return done(error)
}

export interface CatchUpSummary {
  fetched: number
  matched: number
  matchedRecent: number
  matchedOld: number
  oldWithoutDm: number
  alreadyAnswered: number
  forAi: number
  examples: { username: string | null; text: string; daysAgo: number }[]
  running: boolean
}

/** Earlier comments on one post, checked against a campaign: preview (start false) or do it. */
export async function catchUpComments(input: { campaignId: string; mediaId: string; start: boolean; useAi: boolean }): Promise<{ error?: string; summary?: CatchUpSummary }> {
  const { data, error } = await ig<{ summary: CatchUpSummary }>({ action: "campaign_catchup", ...input })
  if (error) return { error }
  if (input.start) revalidatePath(ROOT, "layout")
  return { summary: data?.summary }
}

export async function duplicateCampaign(campaignId: string): Promise<Result & { id?: string }> {
  const { data, error } = await ig<{ campaign: { id: string } }>({ action: "campaign_duplicate", campaignId })
  if (error) return { error }
  revalidatePath(ROOT, "layout")
  return { ok: "Copied, paused.", id: data?.campaign.id }
}

/* ── Inbox ─────────────────────────────────────────────────────────────────────────────────── */

export async function inboxSend(input: { commentId: string; text: string; kind: "reply" | "dm"; approvedDraft: boolean }): Promise<Result> {
  const { error } = await ig({ action: "inbox_send", ...input })
  return done(error, input.kind === "dm" ? "DM queued — it goes out within seconds." : "Reply queued — it goes out within seconds.")
}

export async function inboxHide(commentId: string): Promise<Result> {
  const { error } = await ig({ action: "inbox_hide", commentId })
  return done(error, "Hidden from everyone but its author.")
}

export async function inboxDismiss(commentId: string): Promise<Result> {
  const { error } = await ig({ action: "inbox_dismiss", commentId })
  return done(error)
}

export async function inboxRedraft(commentId: string): Promise<Result> {
  const { error } = await ig({ action: "inbox_redraft", commentId })
  return done(error, "New draft ready.")
}

/** Sends comments the AI could not read back through the full reading — one, or all open ones. */
export async function inboxReread(accountId: string, commentId?: string): Promise<Result> {
  const { data, error } = await ig<{ count: number }>({ action: "inbox_reread", accountId, ...(commentId ? { commentId } : {}) })
  if (error) return { error }
  revalidatePath(ROOT, "layout")
  const n = data?.count ?? 0
  return { ok: n === 0 ? "Nothing left to read." : n === 1 ? "Read again." : `${n} comments read again.` }
}

export async function retryOutbox(outboxId: string): Promise<Result> {
  const { error } = await ig({ action: "queue_retry", queueId: outboxId })
  return done(error, "Queued again.")
}

/* ── Conversations ─────────────────────────────────────────────────────────────────────────── */

export async function conversationSend(conversationId: string, text: string): Promise<Result> {
  const { error } = await ig({ action: "conversation_send", conversationId, text })
  return done(error, "Sent.")
}

export async function conversationRead(conversationId: string): Promise<Result> {
  const { error } = await ig({ action: "conversation_read", conversationId })
  return done(error)
}

/* ── Saved replies ─────────────────────────────────────────────────────────────────────────── */

export async function saveTemplate(input: { templateId?: string; name: string; channel: "reply" | "dm" | "any"; body: string }): Promise<Result> {
  const { error } = await ig({ action: "template_save", workspace: "pranajiva", ...input })
  return done(error, "Saved.")
}

export async function archiveTemplate(templateId: string): Promise<Result> {
  const { error } = await ig({ action: "template_archive", workspace: "pranajiva", templateId })
  return done(error, "Removed.")
}

/* ── Insights and competitors ──────────────────────────────────────────────────────────────── */

const INSIGHTS = `${ROOT}/insights`
const COMPETITORS = `${ROOT}/competitors`

/** Asks Meta, with the stored token, for every kind of data Insights uses; records what came back. */
export async function accessCheck(accountId: string, testHandle?: string): Promise<Result> {
  const { data, error } = await ig<{ report: { checks: Array<{ ok: boolean }> } }>({ action: "access_check", accountId, testHandle })
  if (error) return { error }
  revalidatePath(INSIGHTS)
  const checks = data?.report.checks ?? []
  return { ok: `${checks.filter((c) => c.ok).length} of ${checks.length} checks passed.` }
}

export async function refreshInsights(accountId: string): Promise<Result> {
  const { data, error } = await ig<{ result: { posts: number; postsFailed: number; problems: string[] } }>({ action: "insights_sync", accountId })
  if (error) return { error }
  revalidatePath(INSIGHTS)
  revalidatePath(COMPETITORS)
  const r = data?.result
  return {
    ok: `Loaded numbers for ${r?.posts ?? 0} posts${r?.postsFailed ? ` (${r.postsFailed} without numbers)` : ""}.${
      r?.problems.length ? ` Notes: ${r.problems.join(" · ")}` : ""
    }`,
  }
}

export async function startIdeas(accountId: string): Promise<Result> {
  const { error } = await ig({ action: "ideas_start", accountId })
  if (error) return { error }
  revalidatePath(INSIGHTS)
  return { ok: "Preparing ideas — this takes two or three minutes. Refresh the page to see them." }
}

/** One handle or a pasted list (new lines, commas or spaces); each is read from Instagram in turn. */
export async function addCompetitor(accountId: string, username: string, note: string): Promise<Result> {
  const handles = [...new Set(username.split(/[\s,]+/).map((h) => h.trim()).filter(Boolean))].slice(0, 30)
  if (!handles.length) return { error: "Enter at least one handle." }
  const added: string[] = []
  const failed: string[] = []
  for (const h of handles) {
    const { data, error } = await ig<{ competitor: { username: string; posts: number } }>({ action: "competitor_add", accountId, username: h, note })
    if (error) failed.push(handles.length > 1 ? `${h}: ${error}` : error)
    else added.push(`@${data?.competitor.username}`)
  }
  revalidatePath(COMPETITORS)
  if (!added.length) return { error: failed.join(" · ") }
  return {
    ok: `Watching ${added.join(", ")}.${failed.length ? ` Not added — ${failed.join(" · ")}` : ""}`,
  }
}

export async function removeCompetitor(accountId: string, competitorId: string): Promise<Result> {
  const { error } = await ig({ action: "competitor_remove", accountId, competitorId })
  if (error) return { error }
  revalidatePath(COMPETITORS)
  return { ok: "Removed." }
}

export async function refreshCompetitors(accountId: string): Promise<Result> {
  const { data, error } = await ig<{ result: { ok: number; failed: number } }>({ action: "competitor_sync", accountId })
  if (error) return { error }
  revalidatePath(COMPETITORS)
  return { ok: `Refreshed ${data?.result.ok ?? 0} account(s)${data?.result.failed ? `, ${data.result.failed} failed — see the row` : ""}.` }
}
