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
  /** Confirmed by a bill: the provider's reported input tokens already include the search block. */
  searchTokensInUsage?: boolean
  /** Engines that cannot be capped (Gemini): searches each answer is reserved and charged at. */
  assumedMaxSearchQueries?: number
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
  searchMode?: "required" | "auto"
  /** Engines approved for runs (having a key is not approval). */
  approvedProviders?: string[]
}

export type BrandEntity = "brand" | "other" | "unclear"

/**
 * One brand verdict for every screen: the backend's geo.effective_entity view (latest correction,
 * else the automatic verdict). A captured answer's market: the latest correction, else as recorded.
 */
const EFFECTIVE_ENTITY = `(SELECT e.entity FROM geo.effective_entity e WHERE e.request_id = r.id)`
const EFFECTIVE_MARKET = `COALESCE((SELECT c.to_value FROM geo.corrections c WHERE c.request_id = r.id AND c.site_id = r.site_id AND c.field = 'market'
  ORDER BY c.at DESC, c.id DESC LIMIT 1), r.market, 'unknown')`

export type SourcesStatus = "complete" | "none" | "incomplete"
export type Market = "in" | "elsewhere" | "unknown"
export const MARKET_LABEL: Record<Market, string> = { in: "India", elsewhere: "Not India", unknown: "Not recorded" }

export const APP_LABEL: Record<string, string> = {
  chatgpt: "ChatGPT",
  gemini: "Gemini",
  perplexity: "Perplexity",
  claude: "Claude",
  copilot: "Microsoft Copilot",
}

export interface GeoRun {
  id: string
  status: RunStatus
  trigger: "manual" | "retry" | "schedule" | "capture"
  /** api: sent through a provider's API · app: captured by hand from a consumer app. */
  mode: "api" | "app"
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
  /** Sprint 3: what the run is for (baseline / weekly are measurements) and the week it observes. Null before the migration. */
  purpose: string | null
  observationWindow: string | null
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
  /** The effective verdict: a person's correction, else the automatic one (null: not named). */
  brandEntity: BrandEntity | null
  searchObserved: boolean | null
  citesOwn: boolean
  inline: number
  sources: number
  error: string | null
  retryOf: string | null
  model: string
  observedAt: string | null
  /** Distinct URLs cited inline (inline counts every occurrence). */
  citedUrls: number
  /** Retrieved by the search and never cited. */
  retrievedOnly: number
  /** A required-search API answer that shows no search: kept out of the rates. */
  protocolMismatch: boolean
  sourcesStatus: SourcesStatus | null
  market: Market | null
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
  SELECT u.id, u.status, u.trigger, COALESCE(u.config->>'mode', 'api') AS mode, u.retry_of, u.planned, u.max_cost, u.cost, u.config->>'provider' AS provider, u.config->>'model' AS model,
         u.config->'price'->>'checkedOn' AS price_checked_on, u.created_at, u.started_at, u.finished_at, u.created_by,
         to_jsonb(u)->>'purpose' AS purpose, to_jsonb(u)->>'observation_window' AS observation_window,
         (SELECT jsonb_object_agg(state, c) FROM (SELECT r.state, COUNT(*)::int AS c FROM geo.requests r WHERE r.run_id = u.id AND r.site_id = u.site_id GROUP BY r.state) s) AS counts
    FROM geo.runs u`

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a pg row, mapped field by field
const mapRun = (r: any): GeoRun => ({
  id: r.id,
  status: r.status,
  trigger: r.trigger,
  mode: r.mode === "app" ? "app" : "api",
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
  purpose: r.purpose ?? null,
  observationWindow: r.observation_window ?? null,
})

export async function loadGeoRuns(siteId: string, limit = 30): Promise<GeoRun[]> {
  const { rows } = await getDbPool().query(`${RUN_SQL} WHERE u.site_id = $1 ORDER BY u.created_at DESC LIMIT $2`, [siteId, limit])
  return rows.map(mapRun)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the run's frozen config, shown as recorded
export type RunConfigView = Record<string, any>

export interface RunPrompt {
  key: string
  version: number
  text: string
  branded: boolean
}

export async function loadGeoRun(
  siteId: string,
  runId: string
): Promise<{ run: GeoRun; config: RunConfigView; prompts: RunPrompt[]; requests: GeoRequestRow[] } | null> {
  const db = getDbPool()
  const { rows } = await db.query(`${RUN_SQL} WHERE u.id = $1 AND u.site_id = $2`, [runId, siteId])
  if (!rows[0]) return null
  const { rows: cfg } = await db.query(`SELECT config, prompts FROM geo.runs WHERE id = $1 AND site_id = $2`, [runId, siteId])
  const { rows: reqs } = await db.query(
    `SELECT r.id, p.key, v.version, v.text, v.branded, r.replicate, r.state, r.attempts, r.reserved_cost, r.actual_cost, r.brand_mentioned,
            r.error, r.retry_of, r.search_observed, r.model, r.observed_at, r.mode, r.sources_status, ${EFFECTIVE_ENTITY} AS brand_entity,
            CASE WHEN r.mode = 'app' THEN ${EFFECTIVE_MARKET} END AS market,
            COUNT(c.*) FILTER (WHERE c.kind = 'inline')::int AS inline,
            COUNT(DISTINCT c.url) FILTER (WHERE c.kind = 'inline')::int AS cited_urls,
            COUNT(c.*) FILTER (WHERE c.kind = 'source')::int AS sources,
            COUNT(DISTINCT c.url) FILTER (WHERE c.kind = 'source' AND NOT EXISTS (
              SELECT 1 FROM geo.citations x WHERE x.request_id = r.id AND x.site_id = r.site_id AND x.kind = 'inline' AND x.url = c.url))::int AS retrieved_only,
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
  const required = cfg[0].config?.searchMode === "required"
  return {
    run: mapRun(rows[0]),
    config: cfg[0].config,
    prompts: (cfg[0].prompts ?? []).map((p: RunPrompt) => ({ key: p.key, version: p.version, text: p.text, branded: p.branded })),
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
      brandEntity: r.brand_entity,
      searchObserved: r.search_observed,
      citesOwn: r.cites_own,
      inline: r.inline,
      sources: r.sources,
      error: r.error,
      retryOf: r.retry_of,
      model: r.model,
      observedAt: r.observed_at?.toISOString?.() ?? r.observed_at ?? null,
      citedUrls: r.cited_urls,
      retrievedOnly: r.retrieved_only,
      protocolMismatch: r.mode === "api" && required && ["succeeded", "partial"].includes(r.state) && r.search_observed !== true,
      sourcesStatus: r.sources_status,
      market: r.market,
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
  /** Effective verdict (a person's correction wins) and the automatic one, with its evidence. */
  brandEntity: BrandEntity | null
  autoEntity: BrandEntity | null
  brandSignals: {
    occurrences: number
    ownCited: boolean
    ownInText: boolean
    brandWords: string[]
    conceptWords: string[]
    hedged?: number
    unrelated?: string[]
    span?: string
  } | null
  extractorVersion: string | null
  /** Every correction of this answer (verdict, void, market), newest first. */
  corrections: Array<{ field: string; from: string | null; to: string; reason: string | null; actor: string; at: string }>
  sourcesStatus: SourcesStatus | null
  /** The market as recorded, and as it counts (a correction wins). */
  marketRecorded: Market | null
  market: Market | null
  searchMode: "required" | "auto"
  mode: "api" | "app"
  runStatus: string
  observedAt: string | null
  observer: string | null
  captureNote: string | null
  answerSha256: string | null
  attachments: Array<{ id: string; contentType: string; bytes: number; sha256: string; uploadedBy: string; uploadedAt: string }>
  usage: Record<string, unknown> | null
  reservedCost: number
  actualCost: number | null
  error: string | null
  attemptLog: Array<{ at: string; attempt: number; outcome: string; code?: string; message?: string }>
  startedAt: string | null
  finishedAt: string | null
  instruction: { version: string; text: string } | null
  citations: GeoCitation[]
  /** What the engine reported it searched for (3C). null: answered before capture existed, or not reported. */
  searchQueries: { reported: boolean | null; list: Array<{ position: number; query: string; field: string; model: string | null }> }
}

export async function loadGeoAnswer(siteId: string, requestId: string): Promise<GeoAnswer | null> {
  const db = getDbPool()
  const { rows } = await db.query(
    `SELECT r.*, p.key, v.version, v.text, v.branded, u.config->'instruction' AS instruction, u.config->>'searchMode' AS search_mode, u.status AS run_status,
            ${EFFECTIVE_ENTITY} AS effective_entity, CASE WHEN r.mode = 'app' THEN ${EFFECTIVE_MARKET} END AS effective_market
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
  const { rows: corr } = await db.query(
    `SELECT field, from_value, to_value, reason, actor, at FROM geo.corrections WHERE request_id = $1 AND site_id = $2 ORDER BY at DESC, id DESC`,
    [requestId, siteId]
  )
  const { rows: att } = await db.query(
    `SELECT id, content_type, bytes, sha256, uploaded_by, uploaded_at FROM geo.attachments WHERE request_id = $1 AND site_id = $2 ORDER BY uploaded_at`,
    [requestId, siteId]
  )
  const { rows: sq } = await db
    .query(`SELECT position, query, source_field, model FROM geo.search_queries WHERE request_id = $1 AND site_id = $2 ORDER BY position`, [requestId, siteId])
    .catch(() => ({ rows: [] as Array<{ position: number; query: string; source_field: string; model: string | null }> }))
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
    brandEntity: r.effective_entity,
    autoEntity: r.brand_entity,
    brandSignals: r.brand_signals,
    extractorVersion: r.extractor_version,
    corrections: corr.map((c) => ({ field: c.field, from: c.from_value, to: c.to_value, reason: c.reason, actor: c.actor, at: iso(c.at)! })),
    sourcesStatus: r.sources_status,
    marketRecorded: r.market,
    market: r.effective_market,
    searchMode: r.search_mode === "required" ? "required" : "auto",
    mode: r.mode === "app" ? "app" : "api",
    runStatus: r.run_status,
    observedAt: iso(r.observed_at),
    observer: r.observer,
    captureNote: r.capture_note,
    answerSha256: r.answer_sha256,
    attachments: att.map((a) => ({ id: a.id, contentType: a.content_type, bytes: a.bytes, sha256: a.sha256, uploadedBy: a.uploaded_by, uploadedAt: iso(a.uploaded_at)! })),
    usage: r.usage,
    reservedCost: Number(r.reserved_cost),
    actualCost: n(r.actual_cost),
    error: r.error,
    attemptLog: r.attempt_log ?? [],
    startedAt: iso(r.started_at),
    finishedAt: iso(r.finished_at),
    instruction: r.instruction,
    searchQueries: {
      reported: typeof r.queries_reported === "boolean" ? r.queries_reported : null,
      list: sq.map((q) => ({ position: q.position, query: q.query, field: q.source_field, model: q.model })),
    },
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

/** One screenshot's storage record, for the evidence route. */
export async function loadAttachment(id: string): Promise<{ storageKey: string; contentType: string; sha256: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { rows } = await getDbPool().query(`SELECT storage_key, content_type, sha256 FROM geo.attachments WHERE id = $1`, [id])
  return rows[0] ? { storageKey: rows[0].storage_key, contentType: rows[0].content_type, sha256: rows[0].sha256 } : null
}

/** The latest capture session per consumer app, newest first. */
export async function loadLatestCaptures(siteId: string): Promise<GeoRun[]> {
  const { rows } = await getDbPool().query(
    `${RUN_SQL} WHERE u.site_id = $1 AND u.trigger = 'capture'
       AND u.created_at = (SELECT MAX(x.created_at) FROM geo.runs x WHERE x.site_id = u.site_id AND x.trigger = 'capture' AND x.config->>'provider' = u.config->>'provider')
     ORDER BY u.created_at DESC`,
    [siteId]
  )
  return rows.map(mapRun)
}
