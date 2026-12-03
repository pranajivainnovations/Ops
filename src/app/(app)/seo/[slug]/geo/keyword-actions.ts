"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

import type { ClustersView, ContentMapRow, DecayView, DiscoverView, GapsView, LinksView, OverlapView, PerformanceView, WatchItem } from "./keyword-types"

/**
 * Keyword & Content (Sprint 6F) through the backend (/ops/seo). Reads stored Search Console / Bing rows,
 * the crawl and GEO evidence; nothing is published, edited or sent anywhere from here.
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

async function read<T>(body: Record<string, unknown>): Promise<{ data?: T; error?: string }> {
  const { data, error } = await seo<T>(body)
  return error ? { error } : { data: data! }
}

function done(error: string | null, ok: string): Result {
  if (error) return { error }
  revalidatePath("/seo", "layout")
  return { ok }
}

export async function loadPerformance(siteId: string, opts: Record<string, unknown>) {
  return read<PerformanceView>({ action: "kw_performance", siteId, ...opts })
}
export async function loadWatchlist(siteId: string, archived: boolean) {
  return read<{ items: WatchItem[] }>({ action: "kw_watchlist", siteId, archived })
}
export async function loadDiscover(siteId: string, opts: Record<string, unknown>) {
  return read<DiscoverView>({ action: "kw_discover", siteId, ...opts })
}
export async function loadContentMap(siteId: string) {
  return read<{ rows: ContentMapRow[]; notes: string[] }>({ action: "kw_content_map", siteId })
}
export async function loadClusters(siteId: string) {
  return read<ClustersView>({ action: "kw_clusters", siteId })
}
export async function loadLinks(siteId: string) {
  return read<LinksView>({ action: "kw_links", siteId })
}
export async function loadDecay(siteId: string) {
  return read<DecayView>({ action: "kw_decay", siteId })
}
export async function loadOverlap(siteId: string) {
  return read<OverlapView>({ action: "kw_overlap", siteId })
}
export async function loadGaps(siteId: string) {
  return read<GapsView>({ action: "kw_competitor_gaps", siteId })
}

export async function watchPhrase(siteId: string, watch: Record<string, unknown>): Promise<Result> {
  const { data, error } = await seo<{ existed: boolean }>({ action: "kw_watch_add", siteId, watch })
  return done(error, data?.existed ? "Already followed." : "Added to the watchlist.")
}
export async function editWatch(siteId: string, id: string, watch: Record<string, unknown>): Promise<Result> {
  const { error } = await seo({ action: "kw_watch_update", siteId, id, watch })
  return done(error, "Saved.")
}
export async function archiveWatchItem(siteId: string, id: string, note: string): Promise<Result> {
  const { error } = await seo({ action: "kw_watch_archive", siteId, id, note })
  return done(error, "Archived. Its history is kept.")
}
export async function linkVariant(siteId: string, watchId: string, phrase: string): Promise<Result> {
  const { error } = await seo({ action: "kw_alias_add", siteId, watchId, phrase })
  return done(error, "Variant linked.")
}
export async function unlinkVariant(siteId: string, id: string): Promise<Result> {
  const { error } = await seo({ action: "kw_alias_remove", siteId, id })
  return done(error, "Variant unlinked.")
}
export async function reviewKeyword(siteId: string, input: Record<string, unknown>): Promise<Result> {
  const { data, error } = await seo<{ unchanged: boolean; interventionId: string | null }>({ action: "kw_review", siteId, ...input })
  if (error) return { error }
  revalidatePath("/seo", "layout")
  if (data?.unchanged) return { ok: "Already decided." }
  return { ok: input.decision === "proposed" ? "Improvement proposed (or linked to the open one for that page)." : input.decision === "watched" ? "Added to the watchlist." : "Decision saved." }
}
export async function importResearch(siteId: string, input: Record<string, unknown>): Promise<Result> {
  const { data, error } = await seo<{ rows: number }>({ action: "kw_demand_import", siteId, ...input })
  return done(error, `${data?.rows ?? 0} rows imported, kept with their source.`)
}
export async function confirmCluster(siteId: string, cluster: Record<string, unknown>): Promise<Result> {
  const { error } = await seo({ action: "kw_cluster_save", siteId, cluster })
  return done(error, "Group confirmed.")
}
export async function retireClusterItem(siteId: string, id: string, note: string): Promise<Result> {
  const { error } = await seo({ action: "kw_cluster_retire", siteId, id, note })
  return done(error, "Group retired. Its history is kept.")
}
