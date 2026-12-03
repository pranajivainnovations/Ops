import { getDbPool } from "@/lib/db"

/**
 * Search performance (Sprint 3D) — read-only view of what the backend imported from Google Search
 * Console and Bing Webmaster Tools (seo.search_*, seo.index_inspections). OPS only reads; imports and
 * on/off go through the backend (/ops/seo).
 *
 * Honesty rules carried into the screen:
 *   - Google and Bing are never added together: their definitions differ.
 *   - Site totals are each provider's own daily totals, never a sum of query rows.
 *   - Google's provisional ("fresh") days are kept apart from final days; 28-day comparisons use
 *     final days only, ending at the latest final date.
 *   - No data is N/A, not zero.
 */

export type SearchSource = "google" | "bing"

export interface DailyPoint {
  date: string
  clicks: number
  impressions: number
  fresh: boolean
}

export interface Ranked {
  key: string
  clicks: number
  impressions: number
  /** Impression-weighted average of the provider's daily average position; null when unreported. */
  position: number | null
}

export interface SourceView {
  enabled: boolean
  finalThrough: string | null
  freshThrough: string | null
  daily: DailyPoint[]
  /** The 28 final days ending at finalThrough, and the 28 before them; null when there is no data. */
  window: { from: string; to: string } | null
  last28: { clicks: number; impressions: number } | null
  prev28: { clicks: number; impressions: number } | null
  topPages: Ranked[]
  topQueries: Ranked[]
}

export interface SyncRow {
  source: SearchSource
  trigger: string
  status: string
  rowsRead: number
  rowsAdded: number
  rowsChanged: number
  inspections: number
  error: string | null
  startedAt: string
  finishedAt: string | null
  createdBy: string | null
}

export interface InspectionRow {
  url: string
  inspectedAt: string
  verdict: string | null
  coverage: string | null
  lastCrawl: string | null
  googleCanonical: string | null
  userCanonical: string | null
  error: string | null
}

export interface SearchView {
  installed: boolean
  sources: Record<SearchSource, SourceView>
  syncs: SyncRow[]
  inspections: InspectionRow[]
  pagesInSitemap: number
}

const iso = (d: Date | string | null) => (d == null ? null : typeof d === "string" ? d : d.toISOString())
const day = (d: Date | string) => (typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10))
const addDays = (key: string, n: number) => new Date(Date.parse(`${key}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10)

async function sourceView(siteId: string, source: SearchSource, enabled: boolean): Promise<SourceView> {
  const db = getDbPool()
  const { rows: through } = await db.query(
    `SELECT MAX(data_date) FILTER (WHERE data_state = 'final')::text AS f, MAX(data_date) FILTER (WHERE data_state = 'fresh')::text AS r
       FROM seo.search_metrics WHERE site_id = $1 AND source = $2 AND dimension = 'total'`,
    [siteId, source]
  )
  const finalThrough: string | null = through[0]?.f ?? null
  const freshThrough: string | null = through[0]?.r ?? null
  const { rows: daily } = await db.query(
    `SELECT data_date, clicks, impressions, data_state FROM seo.search_metrics
      WHERE site_id = $1 AND source = $2 AND dimension = 'total' AND data_date > CURRENT_DATE - 90 ORDER BY data_date`,
    [siteId, source]
  )
  const empty: SourceView = { enabled, finalThrough, freshThrough, daily: [], window: null, last28: null, prev28: null, topPages: [], topQueries: [] }
  if (!finalThrough && !daily.length) return empty
  const to = finalThrough ?? day(daily[daily.length - 1].data_date)
  const from = addDays(to, -27)
  const sum = async (a: string, b: string) => {
    const { rows } = await db.query(
      `SELECT COUNT(*)::int AS n, COALESCE(SUM(clicks), 0)::int AS clicks, COALESCE(SUM(impressions), 0)::int AS impressions FROM seo.search_metrics
        WHERE site_id = $1 AND source = $2 AND dimension = 'total' AND data_state = 'final' AND data_date BETWEEN $3 AND $4`,
      [siteId, source, a, b]
    )
    return rows[0].n ? { clicks: rows[0].clicks, impressions: rows[0].impressions } : null
  }
  const ranked = async (dimension: "page" | "query") => {
    const col = dimension === "page" ? "page" : "query"
    const { rows } = await db.query(
      `SELECT ${col} AS key, SUM(clicks)::int AS clicks, SUM(impressions)::int AS impressions,
              CASE WHEN SUM(impressions) FILTER (WHERE position IS NOT NULL) > 0
                   THEN (SUM(position * impressions) FILTER (WHERE position IS NOT NULL) / SUM(impressions) FILTER (WHERE position IS NOT NULL))::float END AS position
         FROM seo.search_metrics
        WHERE site_id = $1 AND source = $2 AND dimension = $3 AND data_date BETWEEN $4 AND $5
        GROUP BY ${col} ORDER BY SUM(clicks) DESC, SUM(impressions) DESC, ${col} LIMIT 15`,
      [siteId, source, dimension, from, to]
    )
    return rows.map((r) => ({ key: r.key, clicks: r.clicks, impressions: r.impressions, position: r.position == null ? null : Math.round(r.position * 10) / 10 }))
  }
  return {
    enabled,
    finalThrough,
    freshThrough,
    daily: daily.map((r) => ({ date: day(r.data_date), clicks: r.clicks, impressions: r.impressions, fresh: r.data_state === "fresh" })),
    window: { from, to },
    last28: await sum(from, to),
    prev28: await sum(addDays(from, -28), addDays(from, -1)),
    topPages: await ranked("page"),
    topQueries: await ranked("query"),
  }
}

export async function loadSearchPerformance(siteId: string): Promise<SearchView> {
  const db = getDbPool()
  const { rows: ok } = await db.query(`SELECT to_regclass('seo.search_metrics') IS NOT NULL AS ok`)
  const blank: SourceView = { enabled: false, finalThrough: null, freshThrough: null, daily: [], window: null, last28: null, prev28: null, topPages: [], topQueries: [] }
  if (!ok[0]?.ok) return { installed: false, sources: { google: blank, bing: blank }, syncs: [], inspections: [], pagesInSitemap: 0 }
  const { rows: site } = await db.query(`SELECT settings->'search' AS s FROM seo.sites WHERE id = $1`, [siteId])
  const s = site[0]?.s ?? {}
  const { rows: syncs } = await db.query(
    `SELECT source, trigger, status, rows_read, rows_added, rows_changed, inspections, error, started_at, finished_at, created_by
       FROM seo.search_syncs WHERE site_id = $1 AND source IN ('google', 'bing') ORDER BY started_at DESC LIMIT 12`,
    [siteId]
  )
  const { rows: insp } = await db.query(
    `SELECT DISTINCT ON (url) url, inspected_at, verdict, coverage_state, last_crawl_at, google_canonical, user_canonical, error
       FROM seo.index_inspections WHERE site_id = $1 ORDER BY url, inspected_at DESC`,
    [siteId]
  )
  const { rows: sm } = await db.query(`SELECT COUNT(*)::int AS n FROM seo.pages WHERE site_id = $1 AND status = 200 AND in_sitemap`, [siteId])
  return {
    installed: true,
    sources: {
      google: await sourceView(siteId, "google", s.google?.enabled === true),
      bing: await sourceView(siteId, "bing", s.bing?.enabled === true),
    },
    syncs: syncs.map((r) => ({
      source: r.source,
      trigger: r.trigger,
      status: r.status,
      rowsRead: r.rows_read,
      rowsAdded: r.rows_added,
      rowsChanged: r.rows_changed,
      inspections: r.inspections,
      error: r.error,
      startedAt: iso(r.started_at)!,
      finishedAt: iso(r.finished_at),
      createdBy: r.created_by,
    })),
    inspections: insp.map((r) => ({
      url: r.url,
      inspectedAt: iso(r.inspected_at)!,
      verdict: r.verdict,
      coverage: r.coverage_state,
      lastCrawl: iso(r.last_crawl_at),
      googleCanonical: r.google_canonical,
      userCanonical: r.user_canonical,
      error: r.error,
    })),
    pagesInSitemap: sm[0]?.n ?? 0,
  }
}

/** 28 final days of clicks and impressions per page and source, for the Pages table. Empty when not installed. */
export async function loadPageSearch(siteId: string): Promise<Record<string, Partial<Record<SearchSource, { clicks: number; impressions: number }>>>> {
  const db = getDbPool()
  const { rows: ok } = await db.query(`SELECT to_regclass('seo.search_metrics') IS NOT NULL AS ok`)
  if (!ok[0]?.ok) return {}
  const { rows } = await db.query(
    `WITH ends AS (SELECT source, MAX(data_date) AS d FROM seo.search_metrics WHERE site_id = $1 AND dimension = 'total' AND data_state = 'final' GROUP BY source)
     SELECT m.source, m.page, SUM(m.clicks)::int AS clicks, SUM(m.impressions)::int AS impressions
       FROM seo.search_metrics m JOIN ends e ON e.source = m.source
      WHERE m.site_id = $1 AND m.dimension = 'page' AND m.data_date BETWEEN e.d - 27 AND e.d
      GROUP BY m.source, m.page`,
    [siteId]
  )
  const out: Record<string, Partial<Record<SearchSource, { clicks: number; impressions: number }>>> = {}
  for (const r of rows) {
    const k = pageKey(r.page)
    const cur = (out[k] ??= {})[r.source as SearchSource]
    out[k][r.source as SearchSource] = { clicks: (cur?.clicks ?? 0) + r.clicks, impressions: (cur?.impressions ?? 0) + r.impressions }
  }
  return out
}

/** The crawl stores the home page as "https://site" and Google as "https://site/": compare without the trailing slash. */
export const pageKey = (url: string) => url.replace(/\/+$/, "")
