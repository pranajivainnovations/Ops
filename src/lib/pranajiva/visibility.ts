/**
 * Search & AI visibility for one product (Sprint 8 Phase D) — read-only, rules only, no database.
 *
 * Six signals, kept apart because each proves something different:
 *
 *   Crawl & sitemap       the daily SEO crawl fetched the page: status, sitemap, robots, canonical.
 *   IndexNow submission   the page's current version was sent to IndexNow (Bing, Yandex…). A
 *                         submission is a notice, NOT proof that anything indexed the page.
 *   Google indexing       Search Console URL Inspection (rotating, a few pages a day), with Search
 *                         Console impressions as supporting evidence.
 *   Merchant feed         each size (offer) is in, or held out of, the storefront's Google Shopping
 *                         feed (its own report). Being in the feed is NOT Merchant Center approval.
 *   Merchant Center       approval per offer. No Merchant Center connection exists: shown as a gap.
 *   GEO answers           the benchmark questions about this product (e.g. PJ-09, PJ-11): whether
 *                         the latest AI answers mention PranaJiva or cite its pages.
 *
 * Status: ok · attention · unknown (missing or stale evidence — never a pass) · not connected (no
 * source exists). Every cell names its source and when that source last checked.
 *
 * Pure: the data arrives in a VisibilityEvidence (lib/pranajiva/visibility-data.ts).
 */

import type { FeedEvidence } from "./readiness"

export type SignalStatus = "ok" | "attention" | "unknown" | "not_connected"

export interface Cell {
  /** The offer (SKU) this cell is about; null = the product page, shared by every size. */
  offer: string | null
  status: SignalStatus
  headline: string
  evidence: string[]
  source: string
  /** When the source last looked (ISO); null when it never did or cannot be read. */
  checkedAt: string | null
}

export interface Signal {
  key: "crawl" | "indexnow" | "google" | "feed" | "merchant" | "geo"
  label: string
  /** page: one cell for the product page; offer: one cell per size. */
  scope: "page" | "offer"
  cells: Cell[]
  /** What this signal does NOT prove, shown with it. */
  caveat?: string
}

export interface GeoAnswer {
  provider: string
  at: string
  mentioned: boolean
  ownedCitations: number
  pageCited: boolean
  sources: number
}

export interface Proposal {
  keys: string[]
  provider: string
  model: string
  requests: number
  maxCost: number
  monthHeld: number
  monthlyCap: number
  runCap: number
  ok: boolean
  blockers: string[]
}

export interface VisibilityEvidence {
  pageUrl: string
  offers: Array<{ sku: string; title: string }>
  /** null: the crawl tables cannot be read. */
  crawl: {
    lastCrawlAt: string | null
    page: { status: number | null; inSitemap: boolean; canonical: string | null; robots: string | null; checkedAt: string } | null
    findings: Array<{ severity: string; title: string }>
  } | null
  indexnow: {
    keySet: boolean
    lastScanAt: string | null
    url: { inSitemap: boolean; lastmod: string | null; state: string; lastSentAt: string | null; lastError: string | null } | null
    lastSubmission: { at: string; ok: boolean; status: number | null } | null
  } | null
  google: {
    inspection: { at: string; verdict: string | null; coverage: string | null; lastCrawlAt: string | null; googleCanonical: string | null; error: string | null } | null
    lastInspectionAnyPage: string | null
    impressions: { google: { impressions: number; clicks: number; from: string; to: string } | null; bing: { impressions: number; clicks: number; from: string; to: string } | null }
    lastSync: { google: string | null; bing: string | null }
  } | null
  feed: FeedEvidence
  geo: { questions: Array<{ key: string; text: string; answers: GeoAnswer[] }> } | null
  proposal: Proposal | { error: string } | null
}

export const STALE = {
  crawlHours: 48,
  indexnowScanHours: 48,
  inspectionDays: 14,
  searchSyncHours: 72,
  feedMinutes: 60,
  geoDays: 14,
}

/** The benchmark questions that speak for a product (Phase D pilot: Beetroot Face Pack). */
export const PRODUCT_QUESTIONS: Record<string, string[]> = {
  "beetroot-face-pack": ["PJ-09", "PJ-11"],
}
export const PILOT_HANDLES = Object.keys(PRODUCT_QUESTIONS)

const hoursSince = (iso: string, now: Date) => (now.getTime() - new Date(iso).getTime()) / 36e5
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })
const ago = (iso: string, now: Date) => {
  const h = hoursSince(iso, now)
  return h < 48 ? `${Math.max(0, Math.round(h))} h ago` : `${Math.round(h / 24)} days ago`
}
const usd = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`
const strip = (u: string) => u.replace(/[?#].*$/, "").replace(/\/+$/, "")

function crawl(e: VisibilityEvidence, now: Date): Cell {
  const source = "Daily SEO crawl (OPS → SEO)"
  if (!e.crawl) return { offer: null, status: "unknown", headline: "Unknown — crawl records could not be read", evidence: [], source, checkedAt: null }
  const { page, lastCrawlAt, findings } = e.crawl
  if (!lastCrawlAt) return { offer: null, status: "unknown", headline: "Unknown — no crawl has finished yet", evidence: [], source, checkedAt: null }
  if (!page) return { offer: null, status: "unknown", headline: "Unknown — the last crawl did not reach this page", evidence: [`Last crawl finished ${day(lastCrawlAt)}`], source, checkedAt: lastCrawlAt }
  const stale = hoursSince(page.checkedAt, now) > STALE.crawlHours
  const problems: string[] = []
  if (page.status !== 200) problems.push(`answered HTTP ${page.status ?? "nothing"}`)
  if (!page.inSitemap) problems.push("not in the sitemap")
  if (page.robots && /noindex/i.test(page.robots)) problems.push("robots says noindex")
  if (page.canonical && strip(page.canonical) !== strip(e.pageUrl)) problems.push(`canonical points elsewhere (${page.canonical})`)
  const evidence = [
    `HTTP ${page.status ?? "—"} · ${page.inSitemap ? "in the sitemap" : "not in the sitemap"} · robots: ${page.robots ? (/noindex/i.test(page.robots) ? "noindex" : "index") : "not stated"}`,
    `Canonical: ${page.canonical ?? "not stated"}`,
    findings.length ? `SEO Problems on this page: ${findings.map((f) => `${f.title} (${f.severity})`).join("; ")}` : "No SEO Problems recorded for this page",
  ]
  if (stale) return { offer: null, status: "unknown", headline: `Unknown — last crawled ${ago(page.checkedAt, now)} (stale after ${STALE.crawlHours} h)`, evidence, source, checkedAt: page.checkedAt }
  if (problems.length) return { offer: null, status: "attention", headline: `Crawled, but ${problems.join("; ")}`, evidence, source, checkedAt: page.checkedAt }
  return { offer: null, status: "ok", headline: "Crawlable and in the sitemap", evidence, source, checkedAt: page.checkedAt }
}

function indexnow(e: VisibilityEvidence, now: Date): Cell {
  const source = "IndexNow queue and submission log (OPS → SEO → IndexNow)"
  const x = e.indexnow
  if (!x) return { offer: null, status: "unknown", headline: "Unknown — IndexNow records could not be read", evidence: [], source, checkedAt: null }
  if (!x.keySet) return { offer: null, status: "not_connected", headline: "Not connected — no IndexNow key for this site", evidence: [], source, checkedAt: null }
  if (!x.lastScanAt || hoursSince(x.lastScanAt, now) > STALE.indexnowScanHours)
    return { offer: null, status: "unknown", headline: x.lastScanAt ? `Unknown — the sitemap scan last ran ${ago(x.lastScanAt, now)}` : "Unknown — the sitemap has never been scanned", evidence: [], source, checkedAt: x.lastScanAt }
  if (!x.url) return { offer: null, status: "unknown", headline: "Unknown — the IndexNow scan has not seen this page", evidence: [], source, checkedAt: x.lastScanAt }
  const evidence = [
    `Page last changed ${x.url.lastmod ? day(x.url.lastmod) : "—"} (sitemap date) · last sent ${x.url.lastSentAt ? day(x.url.lastSentAt) : "never"}`,
    x.lastSubmission ? `Last batch with this page: ${day(x.lastSubmission.at)}, ${x.lastSubmission.ok ? `accepted (HTTP ${x.lastSubmission.status})` : `refused (HTTP ${x.lastSubmission.status ?? "—"})`}` : "No submission batch includes this page",
  ]
  if (x.url.state === "failed" || x.url.lastError) return { offer: null, status: "attention", headline: "Submission failed", evidence: [...evidence, x.url.lastError ?? ""].filter(Boolean), source, checkedAt: x.lastScanAt }
  if (x.url.state === "queued") return { offer: null, status: "ok", headline: "Queued for submission", evidence, source, checkedAt: x.lastScanAt }
  if (!x.url.lastSentAt) return { offer: null, status: "attention", headline: "Never submitted", evidence, source, checkedAt: x.lastScanAt }
  if (x.url.lastmod && new Date(x.url.lastmod) > new Date(x.url.lastSentAt))
    return { offer: null, status: "attention", headline: "Changed since it was last submitted", evidence, source, checkedAt: x.lastScanAt }
  if (x.lastSubmission && !x.lastSubmission.ok) return { offer: null, status: "attention", headline: "The last submission was refused", evidence, source, checkedAt: x.lastScanAt }
  return { offer: null, status: "ok", headline: `Current version submitted ${day(x.url.lastSentAt)}`, evidence, source, checkedAt: x.lastScanAt }
}

function google(e: VisibilityEvidence, now: Date): Cell {
  const source = "Search Console URL Inspection + performance import (OPS → SEO → Search)"
  const g = e.google
  if (!g) return { offer: null, status: "unknown", headline: "Unknown — Search Console records could not be read", evidence: [], source, checkedAt: null }
  const perf = (name: string, m: { impressions: number; clicks: number; from: string; to: string } | null, sync: string | null) =>
    m
      ? `${name}: ${m.impressions} impressions, ${m.clicks} clicks (${m.from} to ${m.to})${sync ? ` · imported ${ago(sync, now)}` : ""}`
      : `${name}: no impressions recorded in the last 28 days${sync ? ` · imported ${ago(sync, now)}` : " · not imported"}`
  const evidence = [perf("Google", g.impressions.google, g.lastSync.google), perf("Bing", g.impressions.bing, g.lastSync.bing)]
  if (g.lastSync.google && hoursSince(g.lastSync.google, now) > STALE.searchSyncHours) evidence.push(`The Google import is stale (last ${ago(g.lastSync.google, now)})`)
  const i = g.inspection
  if (!i) {
    return {
      offer: null,
      status: "unknown",
      headline: g.lastInspectionAnyPage ? "Unknown — this page has not been inspected yet" : "Unknown — URL Inspection has not run",
      evidence,
      source,
      checkedAt: g.lastInspectionAnyPage,
    }
  }
  evidence.unshift(
    `Inspection ${day(i.at)}: ${i.coverage ?? i.verdict ?? "no verdict"}${i.lastCrawlAt ? ` · Google last crawled ${day(i.lastCrawlAt)}` : ""}`,
    ...(i.googleCanonical && strip(i.googleCanonical) !== strip(e.pageUrl) ? [`Google chose a different canonical: ${i.googleCanonical}`] : [])
  )
  const lastmod = e.indexnow?.url?.lastmod
  if (i.lastCrawlAt && lastmod && new Date(lastmod) > new Date(i.lastCrawlAt)) evidence.push(`Google's last crawl is older than the page's last change (${day(lastmod)}): the indexed copy may be the earlier version`)
  if (hoursSince(i.at, now) > STALE.inspectionDays * 24) return { offer: null, status: "unknown", headline: `Unknown — last inspected ${ago(i.at, now)} (stale after ${STALE.inspectionDays} days)`, evidence, source, checkedAt: i.at }
  if (i.error) return { offer: null, status: "unknown", headline: "Unknown — the last inspection failed", evidence: [...evidence, i.error], source, checkedAt: i.at }
  if (i.verdict === "PASS") return { offer: null, status: "ok", headline: `Indexed by Google (${i.coverage ?? "PASS"})`, evidence, source, checkedAt: i.at }
  return { offer: null, status: "attention", headline: `Not indexed: ${i.coverage ?? i.verdict ?? "no verdict"}`, evidence, source, checkedAt: i.at }
}

function feed(e: VisibilityEvidence, sku: string, now: Date): Cell {
  const source = "Storefront Merchant feed report (/feeds/google-shopping-report.json)"
  const f = e.feed
  if (f.state === "unavailable") return { offer: sku, status: "unknown", headline: `Unknown — ${f.reason}`, evidence: [], source, checkedAt: null }
  const r = f.report
  const mine = r.issues.filter((i) => i.sku === sku)
  const errors = mine.filter((i) => i.level === "error")
  const inFeed = r.items.some((i) => i.id === sku)
  const evidence = [
    inFeed ? `Item ${sku} is in the feed` : `Item ${sku} is not in the feed`,
    ...mine.map((i) => `${i.level === "error" ? "Held out" : "Warning"}: ${i.issue}`),
  ]
  const old = f.state === "stale" || (now.getTime() - new Date(r.generatedAt).getTime()) / 6e4 > STALE.feedMinutes
  if (old) return { offer: sku, status: "unknown", headline: `Unknown — report from ${ago(r.generatedAt, now)}${f.state === "stale" ? ` (${f.reason})` : ""}`, evidence, source, checkedAt: r.generatedAt }
  if (!inFeed || errors.length) return { offer: sku, status: "attention", headline: errors.length ? `Held out of the feed: ${errors.map((i) => i.issue).join("; ")}` : "Not in the feed", evidence, source, checkedAt: r.generatedAt }
  return { offer: sku, status: "ok", headline: mine.length ? `In the feed, with ${mine.length} warning${mine.length === 1 ? "" : "s"}` : "In the feed", evidence, source, checkedAt: r.generatedAt }
}

function merchant(sku: string): Cell {
  return {
    offer: sku,
    status: "not_connected",
    headline: "Not connected — approval is not known in OPS",
    evidence: ["OPS has no Merchant Center connection, so approval, disapproval and Shopping impressions for this offer cannot be read here. Check Merchant Center → Products."],
    source: "None (Merchant Center Content API not connected)",
    checkedAt: null,
  }
}

function geo(e: VisibilityEvidence, now: Date): Cell {
  const source = "GEO benchmark answers (OPS → SEO → GEO)"
  if (!e.geo) return { offer: null, status: "unknown", headline: "Unknown — GEO records could not be read", evidence: [], source, checkedAt: null }
  const lines: string[] = []
  let latest: string | null = null
  let any = false
  let hit = false
  for (const q of e.geo.questions) {
    if (!q.answers.length) {
      lines.push(`${q.key} “${q.text}”: no answers yet`)
      continue
    }
    any = true
    for (const a of q.answers) {
      if (!latest || a.at > latest) latest = a.at
      if (a.mentioned || a.ownedCitations > 0) hit = true
      lines.push(
        `${q.key} (${a.provider}, ${day(a.at)}): ${a.mentioned ? "PranaJiva mentioned" : "PranaJiva not mentioned"} · ${
          a.pageCited ? "this page cited" : a.ownedCitations ? `${a.ownedCitations} PranaJiva citation${a.ownedCitations === 1 ? "" : "s"}, not this page` : "no PranaJiva citation"
        } · ${a.sources} source${a.sources === 1 ? "" : "s"} cited in all`
      )
    }
  }
  if (!any || !latest) return { offer: null, status: "unknown", headline: "Unknown — no benchmark answers for this product's questions", evidence: lines, source, checkedAt: null }
  if (hoursSince(latest, now) > STALE.geoDays * 24) return { offer: null, status: "unknown", headline: `Unknown — newest answer ${ago(latest, now)} (stale after ${STALE.geoDays} days)`, evidence: lines, source, checkedAt: latest }
  if (hit) return { offer: null, status: "ok", headline: "Mentioned or cited in the latest answers", evidence: lines, source, checkedAt: latest }
  return { offer: null, status: "attention", headline: "Not mentioned or cited in the latest answers", evidence: lines, source, checkedAt: latest }
}

export function assessVisibility(e: VisibilityEvidence, now: Date = new Date()): { signals: Signal[]; gaps: string[]; proposal: VisibilityEvidence["proposal"] } {
  const signals: Signal[] = [
    { key: "crawl", label: "Crawl & sitemap", scope: "page", cells: [crawl(e, now)] },
    { key: "indexnow", label: "IndexNow submission", scope: "page", cells: [indexnow(e, now)], caveat: "A submission tells search engines the page changed; it is not proof the page is indexed." },
    { key: "google", label: "Google indexing", scope: "page", cells: [google(e, now)] },
    { key: "feed", label: "Merchant feed inclusion", scope: "offer", cells: e.offers.map((o) => feed(e, o.sku, now)), caveat: "In the feed is not the same as approved in Merchant Center." },
    { key: "merchant", label: "Merchant Center approval", scope: "offer", cells: e.offers.map((o) => merchant(o.sku)) },
    { key: "geo", label: "GEO mentions & citations", scope: "page", cells: [geo(e, now)] },
  ]
  const gaps = [
    "Merchant Center approval: no Merchant Center connection (Content API) — approval per offer is not known in OPS.",
    "Bing indexing: Bing Webmaster gives performance rows only; there is no per-page index check like Google's URL Inspection.",
    ...(e.google?.inspection ? [] : ["Google URL Inspection has no record for this page yet (it rotates a few pages a day)."]),
    ...(e.geo && e.geo.questions.some((q) => q.answers.length) && e.geo.questions.every((q) => q.answers.every((a) => a.provider !== "gemini"))
      ? ["GEO: no Gemini answers for these questions."]
      : []),
  ]
  return { signals, gaps, proposal: e.proposal }
}

export const proposalText = (p: Proposal) =>
  `Ask ${p.keys.join(" and ")} again (${p.provider} ${p.model}, ${p.requests} request${p.requests === 1 ? "" : "s"}): at most ${usd(p.maxCost)}. This month holds ${usd(p.monthHeld)} of the ${usd(p.monthlyCap)} cap; per-run cap ${usd(p.runCap)}.`
