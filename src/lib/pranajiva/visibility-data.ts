/**
 * Reads behind the Search & AI visibility panel (Sprint 8 Phase D). Read-only: every source is one
 * that already exists — the daily SEO crawl, the IndexNow queue, Search Console (URL Inspection and
 * the performance import), the storefront's Merchant feed report and the GEO benchmark answers.
 *
 * The one call that goes through the backend is the GEO cost preview (/ops/geo "preview"), which
 * plans a run and writes nothing. No run is started from here: the panel links to the GEO runs
 * screen, where the existing confirm step and budget caps apply.
 *
 * Each source is read on its own, so one failing source shows as Unknown without hiding the rest.
 */

import { callBackend } from "@/lib/backend"
import { getDbPool } from "@/lib/db"
import { loadFeedEvidence } from "@/lib/pranajiva/readiness-data"
import { PRODUCT_QUESTIONS, type Proposal, type VisibilityEvidence } from "@/lib/pranajiva/visibility"

const settle = async <T,>(p: Promise<T>): Promise<T | null> => {
  try {
    return await p
  } catch (e) {
    console.error("[visibility]", e instanceof Error ? e.message : e)
    return null
  }
}

const iso = (v: unknown): string | null => (v ? new Date(v as string).toISOString() : null)

export async function loadVisibilityEvidence(
  handle: string,
  offers: Array<{ sku: string; title: string }>,
  opsUserId: string | null
): Promise<VisibilityEvidence & { siteSlug: string }> {
  const db = getDbPool()
  const site = (
    await db.query<{ id: string; base_url: string; inx: boolean }>(
      `SELECT id, base_url, settings ? 'indexnowKey' AS inx FROM seo.sites WHERE slug = 'pranajiva'`
    )
  ).rows[0]
  const base = (site?.base_url || "https://pranajiva.in").replace(/\/+$/, "")
  const pageUrl = `${base}/shop/${handle}`
  const keys = PRODUCT_QUESTIONS[handle] ?? []

  if (!site) {
    return { siteSlug: "pranajiva", pageUrl, offers, crawl: null, indexnow: null, google: null, feed: await loadFeedEvidence(), geo: null, proposal: null }
  }
  const sid = site.id

  const crawl = settle(
    (async () => {
      const run = (await db.query(`SELECT id, finished_at FROM seo.runs WHERE site_id = $1 AND status = 'done' ORDER BY finished_at DESC LIMIT 1`, [sid])).rows[0]
      const page = (
        await db.query(
          `SELECT status, in_sitemap, canonical, robots, checked_at FROM seo.pages
            WHERE site_id = $1 AND rtrim(url, '/') = $2 ORDER BY checked_at DESC LIMIT 1`,
          [sid, pageUrl]
        )
      ).rows[0]
      const findings = run
        ? (await db.query(`SELECT severity, title FROM seo.findings WHERE run_id = $1 AND ($2 = ANY(urls) OR $2 || '/' = ANY(urls))`, [run.id, pageUrl])).rows
        : []
      return {
        lastCrawlAt: iso(run?.finished_at),
        page: page
          ? { status: page.status == null ? null : Number(page.status), inSitemap: Boolean(page.in_sitemap), canonical: page.canonical, robots: page.robots, checkedAt: iso(page.checked_at)! }
          : null,
        findings: findings.map((f) => ({ severity: String(f.severity), title: String(f.title) })),
      }
    })()
  )

  const indexnow = settle(
    (async () => {
      const [state, url, sub] = await Promise.all([
        db.query(`SELECT last_scan_at FROM seo.indexnow_state WHERE site_id = $1`, [sid]),
        db.query(`SELECT in_sitemap, lastmod, state, last_sent_at, last_error FROM seo.indexnow_urls WHERE site_id = $1 AND rtrim(url, '/') = $2 LIMIT 1`, [sid, pageUrl]),
        db.query(
          `SELECT created_at, ok, status FROM seo.indexnow_submissions
            WHERE site_id = $1 AND ($2 = ANY(urls) OR $2 || '/' = ANY(urls)) ORDER BY created_at DESC LIMIT 1`,
          [sid, pageUrl]
        ),
      ])
      const u = url.rows[0]
      const s = sub.rows[0]
      return {
        keySet: site.inx,
        lastScanAt: iso(state.rows[0]?.last_scan_at),
        url: u ? { inSitemap: Boolean(u.in_sitemap), lastmod: iso(u.lastmod), state: String(u.state), lastSentAt: iso(u.last_sent_at), lastError: u.last_error ?? null } : null,
        lastSubmission: s ? { at: iso(s.created_at)!, ok: Boolean(s.ok), status: s.status == null ? null : Number(s.status) } : null,
      }
    })()
  )

  const google = settle(
    (async () => {
      const [insp, any, perf, syncs] = await Promise.all([
        db.query(
          `SELECT inspected_at, verdict, coverage_state, last_crawl_at, google_canonical, error FROM seo.index_inspections
            WHERE site_id = $1 AND rtrim(url, '/') = $2 ORDER BY inspected_at DESC LIMIT 1`,
          [sid, pageUrl]
        ),
        db.query(`SELECT MAX(inspected_at) AS at FROM seo.index_inspections WHERE site_id = $1`, [sid]),
        db.query(
          `SELECT source, MIN(data_date)::text AS f, MAX(data_date)::text AS t, SUM(impressions)::int AS imp, SUM(clicks)::int AS clk
             FROM seo.search_metrics
            WHERE site_id = $1 AND dimension = 'page' AND rtrim(page, '/') = $2 AND data_date >= CURRENT_DATE - 28
            GROUP BY source`,
          [sid, pageUrl]
        ),
        db.query(
          `SELECT DISTINCT ON (source) source, finished_at FROM seo.search_syncs
            WHERE site_id = $1 AND status = 'done' ORDER BY source, finished_at DESC`,
          [sid]
        ),
      ])
      const i = insp.rows[0]
      const m = (src: string) => {
        const r = perf.rows.find((x) => x.source === src)
        return r ? { impressions: Number(r.imp), clicks: Number(r.clk), from: r.f, to: r.t } : null
      }
      const sync = (src: string) => iso(syncs.rows.find((x) => x.source === src)?.finished_at)
      return {
        inspection: i
          ? { at: iso(i.inspected_at)!, verdict: i.verdict, coverage: i.coverage_state, lastCrawlAt: iso(i.last_crawl_at), googleCanonical: i.google_canonical, error: i.error }
          : null,
        lastInspectionAnyPage: iso(any.rows[0]?.at),
        impressions: { google: m("google"), bing: m("bing") },
        lastSync: { google: sync("google"), bing: sync("bing") },
      }
    })()
  )

  const geo = settle(
    (async () => {
      if (!keys.length) return { questions: [] }
      const path = `/shop/${handle}`
      const [prompts, answers] = await Promise.all([
        db.query(
          `SELECT DISTINCT ON (p.key) p.key, v.text FROM geo.prompts p JOIN geo.prompt_versions v ON v.prompt_id = p.id
            WHERE p.site_id = $1 AND p.key = ANY($2::text[]) ORDER BY p.key, v.version DESC`,
          [sid, keys]
        ),
        db.query(
          `SELECT DISTINCT ON (p.key, r.provider) p.key, r.provider, ru.created_at AS at, r.brand_mentioned,
                  (SELECT COUNT(*)::int FROM geo.citations c WHERE c.request_id = r.id AND c.owned) AS owned,
                  (SELECT COUNT(*)::int FROM geo.citations c WHERE c.request_id = r.id AND c.owned AND rtrim(split_part(c.url, '?', 1), '/') LIKE '%' || $3) AS page,
                  (SELECT COUNT(*)::int FROM geo.citations c WHERE c.request_id = r.id) AS sources
             FROM geo.requests r
             JOIN geo.prompt_versions v ON v.id = r.prompt_version_id
             JOIN geo.prompts p ON p.id = v.prompt_id
             JOIN geo.runs ru ON ru.id = r.run_id
            WHERE r.site_id = $1 AND p.key = ANY($2::text[]) AND r.state IN ('succeeded', 'partial')
            ORDER BY p.key, r.provider, ru.created_at DESC`,
          [sid, keys, path]
        ),
      ])
      return {
        questions: keys.map((key) => ({
          key,
          text: String(prompts.rows.find((p) => p.key === key)?.text ?? "(question not found)"),
          answers: answers.rows
            .filter((a) => a.key === key)
            .map((a) => ({
              provider: String(a.provider),
              at: iso(a.at)!,
              mentioned: a.brand_mentioned === true,
              ownedCitations: Number(a.owned),
              pageCited: Number(a.page) > 0,
              sources: Number(a.sources),
            })),
        })),
      }
    })()
  )

  /* Cost preview for asking this product's questions again: planned only, nothing written or spent. */
  const proposal = (async (): Promise<VisibilityEvidence["proposal"]> => {
    if (!keys.length) return null
    if (!opsUserId) return { error: "Sign in to see the cost preview." }
    const { data, error } = await callBackend<Omit<Proposal, "keys">>("/ops/geo", { action: "preview", siteId: sid, keys, opsUserId })
    if (error || !data) return { error: error ?? "The cost preview did not answer." }
    return { keys, provider: data.provider, model: data.model, requests: data.requests, maxCost: data.maxCost, monthHeld: data.monthHeld, monthlyCap: data.monthlyCap, runCap: data.runCap, ok: data.ok, blockers: data.blockers ?? [] }
  })()

  const [c, x, g, q, f, p] = await Promise.all([crawl, indexnow, google, geo, loadFeedEvidence(), proposal.catch(() => ({ error: "The cost preview did not answer." }))])
  return { siteSlug: "pranajiva", pageUrl, offers, crawl: c, indexnow: x, google: g, feed: f, geo: q, proposal: p }
}
