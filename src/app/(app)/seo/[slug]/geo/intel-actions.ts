"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

import type { AiExtraction, AiPreview, AiSettings, AnalyseResult, ClaimsData, CompetitorsData, FactRow, FactsData, Opportunity, ScopeRun, SourceDetailData, SourceReviewData, SourcesData } from "./intel-types"

/**
 * Stage 3 — intelligence on stored answers, through the backend (/ops/geo). Reads and human
 * decisions only: nothing here calls an AI provider, publishes, or schedules anything.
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

async function write(body: Record<string, unknown>, ok: string): Promise<Result> {
  const { error } = await geo(body)
  if (error) return { error }
  refresh()
  return { ok }
}

/* Reads */

export async function geoIntelScope(siteId: string): Promise<{ runs?: ScopeRun[]; error?: string }> {
  const { data, error } = await geo<{ runs: ScopeRun[] }>({ action: "intel_scope", siteId })
  return error ? { error } : { runs: data!.runs }
}

export async function geoCompetitors(siteId: string, runId?: string): Promise<{ data?: CompetitorsData; error?: string }> {
  const { data, error } = await geo<CompetitorsData>({ action: "competitors", siteId, runId })
  return error ? { error } : { data: data! }
}

export async function geoSources(siteId: string, runId?: string): Promise<{ data?: SourcesData; error?: string }> {
  const { data, error } = await geo<SourcesData>({ action: "sources", siteId, runId })
  return error ? { error } : { data: data! }
}

export async function geoSourceReview(siteId: string): Promise<{ data?: SourceReviewData; error?: string }> {
  const { data, error } = await geo<SourceReviewData>({ action: "source_review", siteId })
  return error ? { error } : { data: data! }
}

export async function geoSourceDetail(siteId: string, host: string): Promise<{ data?: SourceDetailData; error?: string }> {
  const { data, error } = await geo<SourceDetailData>({ action: "source_detail", siteId, host })
  return error ? { error } : { data: data! }
}

export async function geoFacts(siteId: string): Promise<{ data?: FactsData; error?: string }> {
  const { data, error } = await geo<FactsData>({ action: "facts", siteId })
  return error ? { error } : { data: data! }
}

export async function geoClaims(siteId: string, runId?: string): Promise<{ data?: ClaimsData; error?: string }> {
  const { data, error } = await geo<ClaimsData>({ action: "claims", siteId, runId })
  return error ? { error } : { data: data! }
}

export async function geoOpportunities(siteId: string): Promise<{ opportunities?: Opportunity[]; error?: string }> {
  const { data, error } = await geo<{ opportunities: Opportunity[] }>({ action: "opps", siteId })
  return error ? { error } : { opportunities: data!.opportunities }
}

/* Analysis (free: stored answers only) */

export async function geoAnalyse(siteId: string): Promise<Result> {
  const { data, error } = await geo<AnalyseResult>({ action: "intel_analyse", siteId })
  if (error) return { error }
  refresh()
  const made = data!.results.filter((r) => r.created)
  const parts = data!.results.map((r) => `${r.label}: ${r.counts.answers ?? r.answers} answers${r.created ? "" : " (already analysed with these inputs)"}`)
  return { ok: `${made.length ? "Analysed" : "Nothing new to analyse"} — ${parts.join(" · ")}. No AI provider was called.` }
}

export async function geoGenerateOpportunities(siteId: string): Promise<Result> {
  const { data, error } = await geo<{ added: number; refreshed: number; superseded?: number; noLongerFound: number; pagesChecked: number; baseline?: number; consumerApps?: number }>({
    action: "opps_generate",
    siteId,
  })
  if (error) return { error }
  refresh()
  const d = data!
  const cohorts = d.baseline != null ? ` ${d.baseline} from the API baseline, ${d.consumerApps ?? 0} from consumer apps.` : ""
  return {
    ok: `${d.added} new, ${d.refreshed} refreshed${d.superseded ? ` (${d.superseded} earlier version${d.superseded === 1 ? "" : "s"} kept in the review log)` : ""}${d.noLongerFound ? `, ${d.noLongerFound} no longer found` : ""}.${cohorts} Checked against ${d.pagesChecked} page${d.pagesChecked === 1 ? "" : "s"} of the site.${d.pagesChecked ? "" : " Run the SEO check so new-page suggestions can be checked against existing pages."}`,
  }
}

/* Human decisions */

export async function geoSaveCompetitor(siteId: string, input: { id?: string; name: string; category?: string; domains?: string; aliases?: string; evidence?: string }): Promise<Result & { reverify?: boolean }> {
  const { data, error } = await geo<{ id: string; reverify: boolean }>({ action: "competitor_save", siteId, ...input })
  if (error) return { error }
  refresh()
  return { ok: data!.reverify ? "Saved. Its identity changed, so it is back to “to verify”." : "Saved.", reverify: data!.reverify }
}

export async function geoCompetitorStatus(siteId: string, competitorId: string, status: string, note: string): Promise<Result> {
  return write({ action: "competitor_status", siteId, competitorId, status, note }, "Status changed.")
}

export async function geoDiscovered(siteId: string, name: string, decision: "candidate" | "reject", note?: string, category?: string): Promise<Result> {
  return write({ action: "discovered", siteId, name, decision, note, category }, decision === "candidate" ? `${name} added to verify.` : `${name} will not be suggested again.`)
}

export async function geoSourceLabel(siteId: string, host: string, label: string, note?: string, affiliation?: string): Promise<Result> {
  return write({ action: "source_label", siteId, host, label, note, affiliation }, "Label saved.")
}

export async function geoSaveFact(siteId: string, input: Omit<Partial<FactRow>, "keywords"> & { keywords?: string | string[] }): Promise<Result> {
  return write({ action: "fact_save", siteId, ...input }, "Fact saved. Approve a new snapshot for it to be used.")
}

export async function geoImportCatalogue(siteId: string): Promise<Result> {
  const { data, error } = await geo<{ products: number; retired: number }>({ action: "facts_import", siteId })
  if (error) return { error }
  refresh()
  return { ok: `${data!.products} products read from the live feed${data!.retired ? `; ${data!.retired} no longer listed (retired)` : ""}. Approve a new snapshot to use them.` }
}

export async function geoApproveSnapshot(siteId: string, note: string): Promise<Result> {
  const { data, error } = await geo<{ version: number }>({ action: "snapshot_approve", siteId, note })
  if (error) return { error }
  refresh()
  return { ok: `Snapshot v${data!.version} approved. Analyse again to judge claims against it.` }
}

export async function geoReviewClaim(siteId: string, claimId: string, verdict: string, rationale: string, evidenceUrl?: string): Promise<Result> {
  return write({ action: "claim_review", siteId, claimId, verdict, rationale, evidenceUrl }, "Review saved.")
}

export async function geoDecideOpportunity(siteId: string, opportunityId: string, status: string, note?: string): Promise<Result> {
  return write({ action: "opp_decide", siteId, opportunityId, status, note }, "Saved.")
}

/* Optional paid AI extraction — off by default, previewed and confirmed per run */

export async function geoAiSettings(siteId: string, input: AiSettings): Promise<Result> {
  const { data, error } = await geo<AiSettings>({ action: "ai_settings", siteId, ...input })
  if (error) return { error }
  refresh()
  return { ok: data!.enabled ? "AI extraction is on. Each extraction still needs its own preview and confirmation." : "AI extraction is off." }
}

export async function geoAiPreview(siteId: string, runId: string): Promise<{ preview?: AiPreview; error?: string }> {
  const { data, error } = await geo<AiPreview>({ action: "ai_preview", siteId, runId })
  return error ? { error } : { preview: data! }
}

export async function geoAiStart(siteId: string, runId: string, clientToken: string, confirmedMaxCost: number): Promise<Result> {
  const { data, error } = await geo<{ extractionId: string; maxCost: number; reused: boolean }>({ action: "ai_start", siteId, runId, clientToken, confirmedMaxCost })
  if (error) return { error }
  refresh()
  return { ok: data!.reused ? "Already started." : `Started — up to $${data!.maxCost.toFixed(4)} reserved. Results appear as “AI” proposals when it finishes.` }
}

export async function geoAiList(siteId: string): Promise<{ extractions?: AiExtraction[]; error?: string }> {
  const { data, error } = await geo<{ extractions: AiExtraction[] }>({ action: "ai_list", siteId })
  return error ? { error } : { extractions: data!.extractions }
}
