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
