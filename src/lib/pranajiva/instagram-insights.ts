import { getDbPool } from "@/lib/db"

/**
 * What the Instagram Insights and Competitors screens show, read from the backend's `meta` tables
 * (backend migration 1729600000000-MetaInsights). Reads only; refreshing goes through /ops/meta.
 */

export interface AccessCheck {
  key: string
  label: string
  ok: boolean
  detail: string
  error?: { code: number | null; subcode: number | null; status: number; message: string }
  needs?: string
}

export interface AccessReport {
  checkedAt: string
  tokenType: string | null
  appName: string | null
  scopes: string[]
  checks: AccessCheck[]
  needs: string[]
}

export type Totals = Record<string, number | null>

export interface ReelRow {
  mediaId: string
  caption: string | null
  permalink: string | null
  thumbnail: string | null
  productType: string | null
  mediaType: string | null
  postedAt: string | null
  likes: number | null
  comments: number | null
  metrics: Record<string, number | null>
  error: string | null
  fetchedAt: string | null
}

export interface AudienceSlice {
  key: string
  value: number
}

export interface Audience {
  age?: AudienceSlice[]
  gender?: AudienceSlice[]
  city?: AudienceSlice[]
  country?: AudienceSlice[]
  onlineByPacificHour?: number[]
}

export interface IdeasReport {
  status: "running" | "done" | "failed"
  startedAt?: string
  finishedAt?: string
  error?: string
  model?: string
  inputs?: { comments: number; posts: number; competitorPosts: number }
  summary?: string
  audience_asks?: Array<{ topic: string; approx_mentions: number; sample_comments: string[]; reel_idea: string }>
  what_works_for_us?: Array<{ finding: string; evidence: string }>
  what_underperforms?: Array<{ finding: string; evidence: string }>
  competitor_patterns?: Array<{ finding: string; evidence: string; how_we_adapt: string }>
  next_reels?: Array<{ title: string; hook: string; format: string; why: string; cta: string }>
  data_gaps?: string[]
}

export interface InsightsData {
  access: { body: AccessReport; at: string } | null
  totals: { body: { since: string; until: string; current?: Totals; previous?: Totals }; at: string } | null
  audience: { body: Audience; at: string } | null
  ideas: { id: string; body: IdeasReport; at: string } | null
  /** An ideas run started under 15 minutes ago and not finished; older "running" rows died with a restart. */
  ideasRunning: boolean
  days: Array<{ day: string; reach: number | null; followers: number | null; newFollowers: number | null }>
  reels: ReelRow[]
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)

/** Whether backend migration 1729600000000-MetaInsights has been applied. */
export async function insightsReady(): Promise<boolean> {
  const { rows } = await getDbPool().query(`SELECT to_regclass('meta.competitor_media') IS NOT NULL AS ok`)
  return Boolean(rows[0]?.ok)
}

async function latest<T>(accountId: string, kind: string): Promise<{ id: string; body: T; at: string } | null> {
  const { rows } = await getDbPool().query(
    `SELECT id, body, created_at FROM meta.insight_reports WHERE account_id = $1 AND kind = $2 ORDER BY created_at DESC LIMIT 1`,
    [accountId, kind]
  )
  return rows[0] ? { id: rows[0].id, body: rows[0].body as T, at: rows[0].created_at.toISOString() } : null
}

export async function loadInsights(accountId: string): Promise<InsightsData> {
  const db = getDbPool()
  const [access, totals, audience, ideas, days, reels] = await Promise.all([
    latest<AccessReport>(accountId, "access_check"),
    latest<{ since: string; until: string; current?: Totals; previous?: Totals }>(accountId, "account_totals"),
    latest<Audience>(accountId, "audience"),
    latest<IdeasReport>(accountId, "content_ideas"),
    db.query(
      `SELECT day::text AS day, metrics FROM meta.account_insights
        WHERE account_id = $1 AND day > CURRENT_DATE - 31 ORDER BY day`,
      [accountId]
    ),
    db.query(
      `SELECT p.external_id, p.caption, p.permalink, p.thumbnail_url, p.product_type, p.media_type, p.posted_at,
              i.like_count, i.comments_count, i.metrics, i.error, i.fetched_at
         FROM meta.media p JOIN meta.media_insights i ON i.account_id = p.account_id AND i.media_id = p.external_id
        WHERE p.account_id = $1 ORDER BY p.posted_at DESC NULLS LAST LIMIT 50`,
      [accountId]
    ),
  ])
  return {
    access,
    totals,
    audience,
    ideas,
    ideasRunning: ideas?.body.status === "running" && Date.parse(ideas.at) > Date.now() - 15 * 60_000,
    days: days.rows.map((r) => ({
      day: r.day,
      reach: r.metrics?.reach ?? null,
      followers: r.metrics?.followers_count ?? null,
      newFollowers: r.metrics?.new_followers ?? null,
    })),
    reels: reels.rows.map((r) => ({
      mediaId: r.external_id,
      caption: r.caption,
      permalink: r.permalink,
      thumbnail: r.thumbnail_url,
      productType: r.product_type,
      mediaType: r.media_type,
      postedAt: iso(r.posted_at),
      likes: r.like_count,
      comments: r.comments_count,
      metrics: r.metrics ?? {},
      error: r.error,
      fetchedAt: iso(r.fetched_at),
    })),
  }
}

export interface CompetitorPost {
  mediaId: string
  caption: string | null
  productType: string | null
  mediaType: string | null
  permalink: string | null
  postedAt: string | null
  likes: number | null
  comments: number | null
  views: number | null
}

export interface Competitor {
  id: string
  username: string
  name: string | null
  note: string | null
  followers: number | null
  mediaCount: number | null
  picture: string | null
  lastFetchedAt: string | null
  lastError: string | null
  posts: CompetitorPost[]
}

export async function loadCompetitors(accountId: string): Promise<Competitor[]> {
  const db = getDbPool()
  const { rows } = await db.query(`SELECT * FROM meta.competitors WHERE account_id = $1 ORDER BY created_at`, [accountId])
  if (!rows.length) return []
  const { rows: media } = await db.query(
    `SELECT * FROM meta.competitor_media WHERE competitor_id = ANY($1::uuid[]) ORDER BY posted_at DESC NULLS LAST`,
    [rows.map((r) => r.id)]
  )
  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    name: r.profile?.name ?? null,
    note: r.note,
    followers: typeof r.profile?.followers_count === "number" ? r.profile.followers_count : null,
    mediaCount: typeof r.profile?.media_count === "number" ? r.profile.media_count : null,
    picture: r.profile?.profile_picture_url ?? null,
    lastFetchedAt: iso(r.last_fetched_at),
    lastError: r.last_error,
    posts: media
      .filter((m) => m.competitor_id === r.id)
      .slice(0, 30)
      .map((m) => ({
        mediaId: m.media_id,
        caption: m.caption,
        productType: m.product_type,
        mediaType: m.media_type,
        permalink: m.permalink,
        postedAt: iso(m.posted_at),
        likes: m.like_count,
        comments: m.comments_count,
        views: m.view_count,
      })),
  }))
}

/** Our own follower count and average engagement on the last 30 posts, to compare with competitors. */
export async function loadOwnBenchmark(accountId: string): Promise<{ followers: number | null; posts: CompetitorPost[] }> {
  const db = getDbPool()
  const { rows: f } = await db.query(
    `SELECT (metrics->>'followers_count')::bigint AS n FROM meta.account_insights
      WHERE account_id = $1 AND metrics ? 'followers_count' ORDER BY day DESC LIMIT 1`,
    [accountId]
  )
  const { rows } = await db.query(
    `SELECT p.external_id, p.caption, p.product_type, p.media_type, p.permalink, p.posted_at, i.like_count, i.comments_count, i.metrics
       FROM meta.media p JOIN meta.media_insights i ON i.account_id = p.account_id AND i.media_id = p.external_id
      WHERE p.account_id = $1 ORDER BY p.posted_at DESC NULLS LAST LIMIT 30`,
    [accountId]
  )
  return {
    followers: f[0]?.n != null ? Number(f[0].n) : null,
    posts: rows.map((m) => ({
      mediaId: m.external_id,
      caption: m.caption,
      productType: m.product_type,
      mediaType: m.media_type,
      permalink: m.permalink,
      postedAt: iso(m.posted_at),
      likes: m.like_count,
      comments: m.comments_count,
      views: typeof m.metrics?.views === "number" ? m.metrics.views : null,
    })),
  }
}
