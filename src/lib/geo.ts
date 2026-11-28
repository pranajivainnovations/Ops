import { getDbPool } from "@/lib/db"

/**
 * What the GEO screens show (OPS → Search & AI → site → GEO), read from the backend's `geo`
 * tables (backend migration 1730000000000-GeoEngine). Reads only — runs, questions and settings go
 * through /ops/geo, which also computes the measurements. Every query is filtered by the site.
 */

export type RunStatus = "queued" | "running" | "completed" | "partial" | "failed" | "cancelled" | "budget_blocked"
export type RequestState = "queued" | "running" | "retry_wait" | "succeeded" | "partial" | "refused" | "failed" | "skipped" | "cancelled" | "uncertain"

export interface GeoPrice {
  input: number
  output: number
  perSearchCall: number
  searchBlockTokens: number
  checkedOn: string
  source: string
}

/** settings.geo of the site, as stored (the backend validates on save). */
export interface GeoSettings {
  enabled?: boolean
  provider?: string
  model?: string
  repeats?: number
  country?: string
  language?: string
  monthlyCapUsd?: number
  runCapUsd?: number
  maxOutputTokens?: number
  maxSearchCalls?: number
  maxInputTokens?: number
  timeoutMs?: number
  brandDomains?: string[]
  brandAliases?: string[]
  prices?: Record<string, GeoPrice>
}

export interface GeoRun {
  id: string
  status: RunStatus
  trigger: "manual" | "retry" | "schedule"
  retryOf: string | null
  planned: number
  maxCost: number
  cost: number | null
  provider: string
  model: string
  priceCheckedOn: string | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  createdBy: string | null
  counts: Partial<Record<RequestState, number>>
}

export interface GeoRequestRow {
  id: string
  key: string
  version: number
  text: string
  branded: boolean
  replicate: number
  state: RequestState
  attempts: number
  reservedCost: number
  actualCost: number | null
  brandMentioned: boolean | null
  citesOwn: boolean
  inline: number
  sources: number
  error: string | null
  retryOf: string | null
}

export interface GeoCitation {
  kind: "inline" | "source" | "text_link"
  rawUrl: string
  url: string
  host: string
  title: string | null
  start: number | null
  end: number | null
  owned: boolean
}

export interface GeoPrompt {
  id: string
  key: string
  category: string
  active: boolean
  version: number
  text: string
  branded: boolean
  repeats: number | null
  versions: number
  updatedAt: string
}

export interface GeoCompetitor {
  id: string
  name: string
  domains: string[]
  status: "to_verify" | "active" | "inactive"
  evidence: string | null
}

const n = (v: unknown) => (v == null ? null : Number(v))

export async function geoReady(): Promise<boolean> {
  const { rows } = await getDbPool().query(`SELECT to_regclass('geo.requests') IS NOT NULL AS ok`)
  return Boolean(rows[0]?.ok)
}

const RUN_SQL = `
  SELECT u.id, u.status, u.trigger, u.retry_of, u.planned, u.max_cost, u.cost, u.config->>'provider' AS provider, u.config->>'model' AS model,
         u.config->'price'->>'checkedOn' AS price_checked_on, u.created_at, u.started_at, u.finished_at, u.created_by,
         (SELECT jsonb_object_agg(state, c) FROM (SELECT r.state, COUNT(*)::int AS c FROM geo.requests r WHERE r.run_id = u.id AND r.site_id = u.site_id GROUP BY r.state) s) AS counts
    FROM geo.runs u`

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a pg row, mapped field by field
const mapRun = (r: any): GeoRun => ({
  id: r.id,
  status: r.status,
  trigger: r.trigger,
  retryOf: r.retry_of,
  planned: r.planned,
  maxCost: Number(r.max_cost),
  cost: n(r.cost),
  provider: r.provider,
  model: r.model,
  priceCheckedOn: r.price_checked_on,
  createdAt: r.created_at?.toISOString?.() ?? r.created_at,
  startedAt: r.started_at?.toISOString?.() ?? r.started_at,
  finishedAt: r.finished_at?.toISOString?.() ?? r.finished_at,
  createdBy: r.created_by,
  counts: r.counts ?? {},
})

export async function loadGeoRuns(siteId: string, limit = 30): Promise<GeoRun[]> {
  const { rows } = await getDbPool().query(`${RUN_SQL} WHERE u.site_id = $1 ORDER BY u.created_at DESC LIMIT $2`, [siteId, limit])
  return rows.map(mapRun)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the run's frozen config, shown as recorded
export type RunConfigView = Record<string, any>

export async function loadGeoRun(siteId: string, runId: string): Promise<{ run: GeoRun; config: RunConfigView; requests: GeoRequestRow[] } | null> {
  const db = getDbPool()
  const { rows } = await db.query(`${RUN_SQL} WHERE u.id = $1 AND u.site_id = $2`, [runId, siteId])
  if (!rows[0]) return null
  const { rows: cfg } = await db.query(`SELECT config FROM geo.runs WHERE id = $1 AND site_id = $2`, [runId, siteId])
  const { rows: reqs } = await db.query(
    `SELECT r.id, p.key, v.version, v.text, v.branded, r.replicate, r.state, r.attempts, r.reserved_cost, r.actual_cost, r.brand_mentioned,
            r.error, r.retry_of,
            COUNT(c.*) FILTER (WHERE c.kind = 'inline')::int AS inline,
            COUNT(c.*) FILTER (WHERE c.kind = 'source')::int AS sources,
            COALESCE(BOOL_OR(c.kind = 'inline' AND c.owned), false) AS cites_own
       FROM geo.requests r
       JOIN geo.prompt_versions v ON v.id = r.prompt_version_id AND v.site_id = r.site_id
       JOIN geo.prompts p ON p.id = v.prompt_id AND p.site_id = v.site_id
       LEFT JOIN geo.citations c ON c.request_id = r.id AND c.site_id = r.site_id
      WHERE r.run_id = $1 AND r.site_id = $2
      GROUP BY r.id, p.key, v.version, v.text, v.branded
      ORDER BY p.key, r.replicate`,
    [runId, siteId]
  )
  return {
    run: mapRun(rows[0]),
    config: cfg[0].config,
    requests: reqs.map((r) => ({
      id: r.id,
      key: r.key,
      version: r.version,
      text: r.text,
      branded: r.branded,
      replicate: r.replicate,
      state: r.state,
      attempts: r.attempts,
      reservedCost: Number(r.reserved_cost),
      actualCost: n(r.actual_cost),
      brandMentioned: r.brand_mentioned,
      citesOwn: r.cites_own,
      inline: r.inline,
      sources: r.sources,
      error: r.error,
      retryOf: r.retry_of,
    })),
  }
}

export interface GeoAnswer {
  id: string
  runId: string
  key: string
  version: number
  text: string
  branded: boolean
  replicate: number
  state: RequestState
  attempts: number
  provider: string
  model: string
  actualModel: string | null
  providerRequestId: string | null
  searchObserved: boolean | null
  citationsSupported: boolean | null
  answer: string | null
  brandMentioned: boolean | null
  brandMatch: { alias: string; start: number; end: number } | null
  usage: Record<string, unknown> | null
  reservedCost: number
  actualCost: number | null
  error: string | null
  attemptLog: Array<{ at: string; attempt: number; outcome: string; code?: string; message?: string }>
  startedAt: string | null
  finishedAt: string | null
  instruction: { version: string; text: string } | null
  citations: GeoCitation[]
}

export async function loadGeoAnswer(siteId: string, requestId: string): Promise<GeoAnswer | null> {
  const db = getDbPool()
  const { rows } = await db.query(
    `SELECT r.*, p.key, v.version, v.text, v.branded, u.config->'instruction' AS instruction
       FROM geo.requests r
       JOIN geo.prompt_versions v ON v.id = r.prompt_version_id AND v.site_id = r.site_id
       JOIN geo.prompts p ON p.id = v.prompt_id AND p.site_id = v.site_id
       JOIN geo.runs u ON u.id = r.run_id AND u.site_id = r.site_id
      WHERE r.id = $1 AND r.site_id = $2`,
    [requestId, siteId]
  )
  const r = rows[0]
  if (!r) return null
  const { rows: cites } = await db.query(
    `SELECT kind, raw_url, url, host, title, start_index, end_index, owned FROM geo.citations WHERE request_id = $1 AND site_id = $2 ORDER BY kind, start_index NULLS LAST, url`,
    [requestId, siteId]
  )
  const iso = (d: Date | string | null) => (d ? (typeof d === "string" ? d : d.toISOString()) : null)
  return {
    id: r.id,
    runId: r.run_id,
    key: r.key,
    version: r.version,
    text: r.text,
    branded: r.branded,
    replicate: r.replicate,
    state: r.state,
    attempts: r.attempts,
    provider: r.provider,
    model: r.model,
    actualModel: r.actual_model,
    providerRequestId: r.provider_request_id,
    searchObserved: r.search_observed,
    citationsSupported: r.citations_supported,
    answer: r.answer,
    brandMentioned: r.brand_mentioned,
    brandMatch: r.brand_match,
    usage: r.usage,
    reservedCost: Number(r.reserved_cost),
    actualCost: n(r.actual_cost),
    error: r.error,
    attemptLog: r.attempt_log ?? [],
    startedAt: iso(r.started_at),
    finishedAt: iso(r.finished_at),
    instruction: r.instruction,
    citations: cites.map((c) => ({
      kind: c.kind,
      rawUrl: c.raw_url,
      url: c.url,
      host: c.host,
      title: c.title,
      start: c.start_index,
      end: c.end_index,
      owned: c.owned,
    })),
  }
}

export async function loadGeoPrompts(siteId: string): Promise<GeoPrompt[]> {
  const { rows } = await getDbPool().query(
    `SELECT p.id, p.key, p.category, p.active, p.updated_at, v.version, v.text, v.branded, v.repeats,
            (SELECT COUNT(*)::int FROM geo.prompt_versions x WHERE x.prompt_id = p.id AND x.site_id = p.site_id) AS versions
       FROM geo.prompts p
       JOIN LATERAL (SELECT * FROM geo.prompt_versions v WHERE v.prompt_id = p.id AND v.site_id = p.site_id ORDER BY v.version DESC LIMIT 1) v ON TRUE
      WHERE p.site_id = $1`,
    [siteId]
  )
  return rows
    .map((r) => ({
      id: r.id,
      key: r.key,
      category: r.category,
      active: r.active,
      version: r.version,
      text: r.text,
      branded: r.branded,
      repeats: r.repeats,
      versions: r.versions,
      updatedAt: r.updated_at?.toISOString?.() ?? r.updated_at,
    }))
    .sort((a, b) => a.key.localeCompare(b.key, "en", { numeric: true }))
}

export async function loadGeoCompetitors(siteId: string): Promise<GeoCompetitor[]> {
  const { rows } = await getDbPool().query(`SELECT id, name, domains, status, evidence FROM geo.competitors WHERE site_id = $1 ORDER BY name`, [siteId])
  return rows
}

/** OPS operator names for "saved by" lines; ids that are not OPS users stay unnamed. */
export async function loadOpsPeople(ids: Array<string | null>): Promise<Record<string, string>> {
  const uuids = [...new Set(ids.filter((x): x is string => !!x && /^[0-9a-f-]{36}$/i.test(x)))]
  if (!uuids.length) return {}
  try {
    const { rows } = await getDbPool().query(`SELECT id, COALESCE(NULLIF(name, ''), email) AS name FROM baker_network.ops_users WHERE id = ANY($1::uuid[])`, [uuids])
    return Object.fromEntries(rows.map((r) => [r.id, r.name]))
  } catch {
    return {}
  }
}
