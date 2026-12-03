"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

/**
 * Every write the SEO Health screens make — through the backend (/ops/seo), which owns the crawler
 * and the `seo` tables. OPS only reads those tables.
 */

export interface Result {
  error?: string
  ok?: string
}

async function seo<T = unknown>(body: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const session = await getCurrentSession()
  if (!session?.userId) return { data: null, error: "Your session has expired. Sign in again." }
  return callBackend<T>("/ops/seo", { ...body, opsUserId: session.userId })
}

function done(error: string | null, ok?: string): Result {
  if (error) return { error }
  revalidatePath("/seo", "layout")
  return ok ? { ok } : {}
}

export async function runSite(siteId: string): Promise<Result> {
  const { error } = await seo({ action: "run", siteId })
  return done(error, "Checking now — this takes about a minute. The page refreshes by itself.")
}

export interface SiteForm {
  id?: string
  name: string
  baseUrl: string
  sitemapUrl: string
  feedUrl: string
  productPath: string
  claimCheck: boolean
  maxPages: number
  thinWords: number
  privatePaths: string
  ignorePaths: string
  listingPaths: string
  indexnowKey: string
}

export async function saveSite(site: SiteForm): Promise<Result & { id?: string }> {
  const { data, error } = await seo<{ id: string }>({ action: "site_save", site })
  if (error) return { error }
  revalidatePath("/seo", "layout")
  return { ok: site.id ? "Saved." : "Site added. Press “Run now” to check it.", id: data?.id }
}

export async function setSiteEnabled(siteId: string, enabled: boolean): Promise<Result> {
  const { error } = await seo({ action: "site_enabled", siteId, enabled })
  return done(error, enabled ? "Included in the daily check." : "Left out of the daily check.")
}

export async function muteFinding(siteId: string, fingerprint: string, note: string): Promise<Result> {
  const { error } = await seo({ action: "mute", siteId, fingerprint, note })
  return done(error, "Muted. It stays listed below, out of the score.")
}

export async function unmuteFinding(siteId: string, fingerprint: string): Promise<Result> {
  const { error } = await seo({ action: "unmute", siteId, fingerprint })
  return done(error, "Unmuted.")
}

/* ── IndexNow ─────────────────────────────────────────────────────────────────────────────── */

async function indexnow(body: Record<string, unknown>): Promise<Result> {
  const { data, error } = await seo<{ message: string }>(body)
  return done(error, data?.message ?? "Done.")
}

export async function indexnowSubmit(siteId: string, urls: string): Promise<Result> {
  return indexnow({ action: "indexnow_submit", siteId, urls: urls.split(/[\s,]+/).filter(Boolean) })
}

export async function indexnowRetry(siteId: string, urls?: string[]): Promise<Result> {
  return indexnow({ action: "indexnow_retry", siteId, urls: urls ?? [] })
}

export async function indexnowScan(siteId: string): Promise<Result> {
  return indexnow({ action: "indexnow_scan", siteId })
}

/* ── Search engine connections (Sprint 3D) ──────────────────────────────────────────────────── */

export interface ConnectorKey {
  connector: string
  label: string
  env: string
  source: "env" | "ops" | "none"
  last4: string
  unreadable: boolean
  checkStatus: string | null
  checkNote: string | null
  savedBy: string | null
  savedAt: string | null
}

export interface ConnectorEvent {
  connector: string
  action: string
  last4: string
  checkStatus: string | null
  actor: string
  at: string
}

export async function connectorKeys(siteId: string): Promise<{ keys?: ConnectorKey[]; events?: ConnectorEvent[]; error?: string }> {
  const { data, error } = await seo<{ keys: ConnectorKey[]; events: ConnectorEvent[] }>({ action: "connector_keys", siteId })
  return error ? { error } : { keys: data!.keys, events: data!.events }
}

/** The key goes to the backend once, is sealed there, and never comes back — only its last four. */
export async function saveConnectorKey(siteId: string, connector: string, key: string): Promise<Result & { warning?: string }> {
  const { data, error } = await seo<{ last4: string; status: string; note: string; replaced: boolean; overriddenByEnv: boolean }>({ action: "connector_key_save", siteId, connector, key })
  if (error) return { error }
  revalidatePath("/seo", "layout")
  const head = `${data!.replaced ? "Replaced" : "Saved"} — ends in ${data!.last4}.${data!.overriddenByEnv ? " The server's own key is still the one in use." : ""}`
  return data!.status === "ready" ? { ok: `${head} ${data!.note}` } : { ok: head, warning: data!.note }
}

export async function deleteConnectorKey(siteId: string, connector: string): Promise<Result> {
  const { error } = await seo({ action: "connector_key_delete", siteId, connector })
  return done(error, "Removed.")
}

/* ── Search performance imports (Sprint 3D) ─────────────────────────────────────────────────── */

export async function setSearchImport(siteId: string, source: "google" | "bing", enabled: boolean): Promise<Result> {
  const { error } = await seo({ action: "search_source", siteId, source, enabled })
  return done(error, enabled ? "Daily import turned on. It runs at 7:40 AM IST; use Import now for a first look." : "Daily import turned off. Imported data is kept.")
}

export async function importSearchNow(siteId: string, source: "google" | "bing"): Promise<Result> {
  const { data, error } = await seo<{ status: string; rows: number; added: number; changed: number; inspections: number; from: string; to: string }>({ action: "search_sync", siteId, source })
  if (error) return done(error)
  const d = data!
  return done(
    null,
    `Imported ${d.from} to ${d.to}: ${d.rows} rows (${d.added} new, ${d.changed} revised)${source === "google" ? `, ${d.inspections} pages inspected` : ""}${d.status === "partial" ? " — URL inspection stopped early; see the history below." : "."}`
  )
}

/* ── Content freshness (Sprint 3E) ──────────────────────────────────────────────────────────── */

export interface FreshPage {
  url: string
  title: string | null
  pageType: string
  assessed: boolean
  thresholdDays: number | null
  date: string | null
  dateSource: "declared" | "sitemap" | "observed" | null
  ageDays: number | null
  declaredModified: string | null
  sitemapLastmod: string | null
  contentSince: string | null
  trackedSince: string | null
  contentChanges: number
  googleCrawl: string | null
  aiVisit: string | null
  flags: string[]
}

export interface FreshnessView {
  version: string
  asOf: string
  thresholds: Record<string, number>
  fingerprintingSince: string | null
  summary: Record<string, number>
  pages: FreshPage[]
  facts: Array<{ key: string; label: string; status: string; asOf: string | null }>
}

export async function loadFreshness(siteId: string): Promise<{ data?: FreshnessView; error?: string }> {
  const { data, error } = await seo<FreshnessView>({ action: "freshness", siteId })
  return error ? { error } : { data: data! }
}
