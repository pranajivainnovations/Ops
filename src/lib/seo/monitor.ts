import { getDbPool } from "@/lib/db"

/**
 * What the SEO Health screens show, read from the backend's `seo` tables (backend migration
 * 1729700000000-SeoMonitor). Reads only; runs, site settings and mutes go through /ops/seo.
 */

export type Severity = "error" | "warning" | "info"

export interface SiteSettings {
  productPath?: string
  claimCheck?: boolean
  maxPages?: number
  thinWords?: number
  privatePaths?: string[]
  ignorePaths?: string[]
  listingPaths?: string[]
}

export interface RunRow {
  id: string
  status: "running" | "done" | "failed"
  trigger: "schedule" | "manual"
  startedAt: string
  finishedAt: string | null
  pagesChecked: number
  score: number | null
  counts: { error?: number; warning?: number; info?: number; muted?: number; newErrors?: number; newWarnings?: number; fixed?: number }
  summary: Record<string, number | string | null>
  error: string | null
}

export interface SiteRow {
  id: string
  slug: string
  name: string
  baseUrl: string
  sitemapUrl: string
  feedUrl: string | null
  settings: SiteSettings
  enabled: boolean
  latest: RunRow | null
  /** Latest finished run, for the score (the latest may still be running). */
  lastDone: RunRow | null
  /** Scores of the last 30 finished runs, oldest first. */
  trend: number[]
}

export interface FindingRow {
  id: string
  checkId: string
  category: string
  severity: Severity
  fingerprint: string
  title: string
  detail: string | null
  fix: string | null
  urls: string[]
  evidence: Record<string, unknown> | null
  firstSeenAt: string
  isNew: boolean
  muted: { note: string | null; at: string } | null
}

export interface PageRow {
  url: string
  status: number | null
  inSitemap: boolean
  title: string | null
  description: string | null
  canonical: string | null
  robots: string | null
  h1Count: number | null
  words: number | null
  schemaTypes: string[]
  inlinks: number
  loadMs: number | null
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a pg row, mapped field by field
const mapRun = (r: any): RunRow => ({
  id: r.id,
  status: r.status,
  trigger: r.trigger,
  startedAt: r.started_at.toISOString(),
  finishedAt: iso(r.finished_at),
  pagesChecked: r.pages_checked,
  score: r.score,
  counts: r.counts ?? {},
  summary: r.summary ?? {},
  error: r.error,
})

export async function monitorReady(): Promise<boolean> {
  const { rows } = await getDbPool().query(`SELECT to_regclass('seo.findings') IS NOT NULL AS ok`)
  return Boolean(rows[0]?.ok)
}

export async function loadSites(): Promise<SiteRow[]> {
  const db = getDbPool()
  const { rows } = await db.query(`SELECT * FROM seo.sites ORDER BY created_at`)
  if (!rows.length) return []
  const ids = rows.map((r) => r.id)
  const { rows: runs } = await db.query(
    `SELECT * FROM (
       SELECT r.*, ROW_NUMBER() OVER (PARTITION BY site_id ORDER BY started_at DESC) AS n FROM seo.runs r WHERE site_id = ANY($1::uuid[])
     ) x WHERE n <= 40 ORDER BY started_at`,
    [ids]
  )
  return rows.map((s) => {
    const mine = runs.filter((r) => r.site_id === s.id).map(mapRun)
    const done = mine.filter((r) => r.status === "done")
    return {
      id: s.id,
      slug: s.slug,
      name: s.name,
      baseUrl: s.base_url,
      sitemapUrl: s.sitemap_url,
      feedUrl: s.feed_url,
      settings: s.settings ?? {},
      enabled: s.enabled,
      latest: mine[mine.length - 1] ?? null,
      lastDone: done[done.length - 1] ?? null,
      trend: done.slice(-30).map((r) => r.score ?? 0),
    }
  })
}

export async function loadSite(slug: string): Promise<SiteRow | null> {
  return (await loadSites()).find((s) => s.slug === slug) ?? null
}

/** Findings of a site's latest finished run, with "new since the previous run" and mute state. */
export async function loadFindings(site: SiteRow): Promise<FindingRow[]> {
  if (!site.lastDone) return []
  const db = getDbPool()
  const [{ rows }, { rows: prev }, { rows: mutes }] = await Promise.all([
    db.query(`SELECT * FROM seo.findings WHERE run_id = $1`, [site.lastDone.id]),
    db.query(
      `SELECT f.fingerprint FROM seo.findings f
        WHERE f.run_id = (SELECT id FROM seo.runs WHERE site_id = $1 AND status = 'done' AND started_at < $2 ORDER BY started_at DESC LIMIT 1)`,
      [site.id, site.lastDone.startedAt]
    ),
    db.query(`SELECT fingerprint, note, created_at FROM seo.mutes WHERE site_id = $1`, [site.id]),
  ])
  const hadPrevious = prev.length > 0 || Boolean(
    (await db.query(`SELECT 1 FROM seo.runs WHERE site_id = $1 AND status = 'done' AND started_at < $2 LIMIT 1`, [site.id, site.lastDone.startedAt])).rows[0]
  )
  const before = new Set(prev.map((r) => r.fingerprint))
  const muted = new Map(mutes.map((m) => [m.fingerprint, { note: m.note, at: m.created_at.toISOString() }]))
  const order: Record<string, number> = { error: 0, warning: 1, info: 2 }
  return rows
    .map((r) => ({
      id: r.id,
      checkId: r.check_id,
      category: r.category,
      severity: r.severity,
      fingerprint: r.fingerprint,
      title: r.title,
      detail: r.detail,
      fix: r.fix,
      urls: r.urls ?? [],
      evidence: r.evidence,
      firstSeenAt: r.first_seen_at.toISOString(),
      isNew: hadPrevious && !before.has(r.fingerprint),
      muted: muted.get(r.fingerprint) ?? null,
    }))
    .sort((a, b) => order[a.severity] - order[b.severity] || Number(b.isNew) - Number(a.isNew) || b.urls.length - a.urls.length)
}

/** Fingerprints that were in the previous finished run and are gone now — "fixed since last run". */
export async function loadFixed(site: SiteRow): Promise<Array<{ title: string; severity: Severity }>> {
  if (!site.lastDone) return []
  const { rows } = await getDbPool().query(
    `SELECT DISTINCT ON (p.fingerprint) p.title, p.severity FROM seo.findings p
      WHERE p.run_id = (SELECT id FROM seo.runs WHERE site_id = $1 AND status = 'done' AND started_at < $2 ORDER BY started_at DESC LIMIT 1)
        AND NOT EXISTS (SELECT 1 FROM seo.findings c WHERE c.run_id = $3 AND c.fingerprint = p.fingerprint)`,
    [site.id, site.lastDone.startedAt, site.lastDone.id]
  )
  return rows
}

export async function loadPages(siteId: string): Promise<PageRow[]> {
  const { rows } = await getDbPool().query(
    `SELECT * FROM seo.pages WHERE site_id = $1 ORDER BY in_sitemap DESC, url`,
    [siteId]
  )
  return rows.map((r) => ({
    url: r.url,
    status: r.status,
    inSitemap: r.in_sitemap,
    title: r.title,
    description: r.description,
    canonical: r.canonical,
    robots: r.robots,
    h1Count: r.h1_count,
    words: r.words,
    schemaTypes: r.schema_types ?? [],
    inlinks: r.inlinks,
    loadMs: r.load_ms,
  }))
}

/** Unseen new errors across every site — the red count on the nav. */
export async function newErrorCount(): Promise<number> {
  if (!(await monitorReady())) return 0
  const sites = await loadSites()
  return sites.reduce((n, s) => n + (s.lastDone?.counts.newErrors ?? 0), 0)
}
