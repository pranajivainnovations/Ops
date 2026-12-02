import { getDbPool } from "@/lib/db"

/**
 * AI crawler visits (Sprint 3E) — read-only view of seo.crawler_daily / seo.crawler_batches, filled by
 * the hourly collector on the server. Visits only: never counted as, or linked to, AI citations.
 */

export type Verification = "verified" | "not_in_list" | "spoofed" | "unverified" | "unverifiable"

export interface CrawlerFamily {
  family: string
  category: string
  /** Visits in the last 28 days by verification. */
  byVerification: Partial<Record<Verification, number>>
  total: number
  /** Verified (or unverifiable, where the operator offers no check) visits per day, oldest first, for 28 days. */
  daily: number[]
  lastSeen: string | null
}

export interface CrawlerView {
  installed: boolean
  lastBatchAt: string | null
  /** Hours since the last report, worked out when the data is read (null: none yet). */
  hoursSinceLast: number | null
  batches24h: number
  /** Lines the collector read but did not count, from its latest batch (other sites, no host, private paths). */
  lastStats: Record<string, number> | null
  families: CrawlerFamily[]
  topPaths: Array<{ path: string; visits: number; families: string[] }>
  firstDay: string | null
}

export async function loadCrawlers(siteId: string): Promise<CrawlerView> {
  const db = getDbPool()
  const { rows: ok } = await db.query(`SELECT to_regclass('seo.crawler_daily') IS NOT NULL AS ok`)
  const empty: CrawlerView = { installed: false, lastBatchAt: null, hoursSinceLast: null, batches24h: 0, lastStats: null, families: [], topPaths: [], firstDay: null }
  if (!ok[0]?.ok) return empty
  const { rows: b } = await db.query(
    `SELECT MAX(received_at) AS last, COUNT(*) FILTER (WHERE received_at > NOW() - INTERVAL '24 hours')::int AS n,
            (SELECT stats FROM seo.crawler_batches WHERE site_id = $1 ORDER BY received_at DESC LIMIT 1) AS stats
       FROM seo.crawler_batches WHERE site_id = $1`,
    [siteId]
  )
  const { rows } = await db.query(
    `SELECT family, category, verification, day::text AS day, SUM(visits)::int AS visits, MAX(last_seen) AS last_seen
       FROM seo.crawler_daily WHERE site_id = $1 AND day > CURRENT_DATE - 28 GROUP BY 1, 2, 3, 4`,
    [siteId]
  )
  const { rows: first } = await db.query(`SELECT MIN(day)::text AS d FROM seo.crawler_daily WHERE site_id = $1`, [siteId])
  const days = Array.from({ length: 28 }, (_, i) => new Date(Date.now() - (27 - i) * 864e5).toISOString().slice(0, 10))
  const fam = new Map<string, CrawlerFamily>()
  for (const r of rows) {
    const f: CrawlerFamily = fam.get(r.family) ?? { family: r.family, category: r.category, byVerification: {}, total: 0, daily: days.map(() => 0), lastSeen: null }
    f.byVerification[r.verification as Verification] = (f.byVerification[r.verification as Verification] ?? 0) + r.visits
    f.total += r.visits
    if (r.verification === "verified" || r.verification === "unverifiable") {
      const i = days.indexOf(r.day)
      if (i >= 0) f.daily[i] += r.visits
    }
    const seen = r.last_seen ? new Date(r.last_seen).toISOString() : null
    if (seen && (!f.lastSeen || seen > f.lastSeen)) f.lastSeen = seen
    fam.set(r.family, f)
  }
  const { rows: paths } = await db.query(
    `SELECT path, SUM(visits)::int AS visits, ARRAY_AGG(DISTINCT family ORDER BY family) AS families FROM seo.crawler_daily
      WHERE site_id = $1 AND day > CURRENT_DATE - 28 AND verification IN ('verified', 'unverifiable') AND category <> 'classic'
      GROUP BY path ORDER BY SUM(visits) DESC, path LIMIT 15`,
    [siteId]
  )
  return {
    installed: true,
    lastBatchAt: b[0]?.last ? new Date(b[0].last).toISOString() : null,
    hoursSinceLast: b[0]?.last ? (Date.now() - new Date(b[0].last).getTime()) / 3600_000 : null,
    batches24h: b[0]?.n ?? 0,
    lastStats: b[0]?.stats ?? null,
    families: [...fam.values()].sort((a, b) => b.total - a.total || a.family.localeCompare(b.family)),
    topPaths: paths.map((p) => ({ path: p.path, visits: p.visits, families: p.families })),
    firstDay: first[0]?.d ?? null,
  }
}
