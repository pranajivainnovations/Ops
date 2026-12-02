"use server"

import { revalidatePath } from "next/cache"

import crypto from "crypto"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"
import { putPrivateObject } from "@/lib/s3"
import type { GeoSettings } from "@/lib/geo"

/**
 * Every write of the GEO screens, and the two computed reads (preview, metrics) — through the
 * backend (/ops/geo), which owns the provider calls, the budget and the `geo` tables.
 *
 * Only async functions are exported: a "use server" file that exports anything else breaks the
 * page that imports it at runtime.
 */

export interface Result {
  error?: string
  ok?: string
}

async function geo<T = unknown>(body: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const session = await getCurrentSession()
  if (!session?.userId) return { data: null, error: "Your session has expired. Sign in again." }
  return callBackend<T>("/ops/geo", { ...body, opsUserId: session.userId })
}

const refresh = () => revalidatePath("/seo", "layout")

export interface RunOptions {
  keys?: string[]
  repeats?: number | null
  retryOf?: string
  requestIds?: string[]
  /** Another engine than the site default, with its exact model name. */
  provider?: string
  model?: string
  /** Sprint 3: exploration (default), smoke or weekly. Only baseline/weekly runs are measurements. */
  purpose?: string
  /** The person confirmed a second full run in a week that already has an observation. */
  allowDuplicate?: boolean
}

export interface Preview {
  ok: boolean
  blockers: string[]
  /** Not blocking, but shown before confirming (e.g. a cost ceiling the engine cannot enforce). */
  warnings: string[]
  trigger: "manual" | "retry"
  provider: string
  model: string
  prompts: Array<{ key: string; version: number; text: string; branded: boolean; repeats: number; replicate?: number }>
  requests: number
  perRequestMax: number
  maxCost: number
  month: string
  monthHeld: number
  monthlyCap: number
  runCap: number
  priceCheckedOn: string | null
  instruction: { version: string; text: string } | null
}

export async function geoPreview(siteId: string, opts: RunOptions): Promise<{ preview?: Preview; error?: string }> {
  const { data, error } = await geo<Preview>({ action: "preview", siteId, ...opts })
  return error ? { error } : { preview: data! }
}

export async function geoRun(siteId: string, opts: RunOptions, clientToken: string, confirmedMaxCost: number): Promise<Result & { runId?: string }> {
  const { data, error } = await geo<{ runId: string; requests: number; existing: boolean }>({ action: "run", siteId, ...opts, clientToken, confirmedMaxCost })
  if (error) return { error }
  refresh()
  return { ok: data!.existing ? "Already started." : `Started: ${data!.requests} ${data!.requests === 1 ? "request" : "requests"}.`, runId: data!.runId }
}

export async function geoCancel(siteId: string, runId: string): Promise<Result> {
  const { data, error } = await geo<{ cancelled: number }>({ action: "cancel", siteId, runId })
  if (error) return { error }
  refresh()
  return { ok: `Cancelled. ${data!.cancelled} not-yet-sent ${data!.cancelled === 1 ? "request was" : "requests were"} stopped.` }
}

export interface Rate {
  num: number
  den: number
  pct: number | null
}

/** One block of brand and citation numbers. review, other meaning and absent are counts, never folded into a rate. */
export interface MetricBlock {
  mention: Rate
  citation: Rate
  review: number
  otherMeaning: number
  absent: number
}

/** As computed by the backend (services/geo/metrics.ts, metrics-v2). */
export interface Metrics extends MetricBlock {
  version: string
  asOf: string
  planned: number
  usable: number
  coverage: Rate
  branded: MetricBlock
  nonBranded: MetricBlock
  search: Rate
  searchUnknown: number
  protocolMismatch: number
  marketElsewhere: number
  marketUnknown: number
  gaps: Record<string, number>
  byCategory: Record<string, MetricBlock & { usable: number; search: Rate }>
}

export interface CostReconciliation {
  status: "reconciled" | "provisional"
  matched: "cost-v2" | "cost-v1" | null
  entryId: string | null
  billed: string | null
  difference: number | null
  reason: string | null
}

export interface RunCosts {
  reserved: number
  held: number
  recordedV1: number | null
  provisionalV2: number | null
  reconciliation: CostReconciliation
  metered: number
  unmetered: number
  searchCalls: number
  inputTokens: number
  outputTokens: number
}

export interface CompareColumn {
  key: string
  label: string
  kind: "api" | "app"
  runId: string | null
  reason: string | null
  at: string | null
  model: string | null
  searchMode: string | null
  market: string | null
  promptSet: string | null
  questions: number
  metrics: Metrics | null
  costs: RunCosts | null
  limitations: string[]
}

export interface Reconciliation {
  id: string
  provider: string
  periodStart: string
  periodEnd: string
  periodTz: "UTC" | "Asia/Kolkata"
  /** Exactly as entered, full precision. */
  billed: string
  billedSearchCalls: number | null
  provenance: string
  note: string | null
  enteredBy: string
  enteredAt: string
  current: boolean
  ops: { recordedV1: number; provisionalV2: number; searchCalls: number; requests: number }
  match: "v2" | "v1" | "none"
  difference: number | null
}

export async function geoCosts(siteId: string, runId: string): Promise<{ costs?: RunCosts; error?: string }> {
  const { data, error } = await geo<RunCosts>({ action: "costs", siteId, runId })
  return error ? { error } : { costs: data! }
}

export async function geoCompare(siteId: string): Promise<{ columns?: CompareColumn[]; error?: string }> {
  const { data, error } = await geo<{ columns: CompareColumn[] }>({ action: "compare", siteId })
  return error ? { error } : { columns: data!.columns }
}

export async function geoReconList(siteId: string): Promise<{ entries?: Reconciliation[]; error?: string }> {
  const { data, error } = await geo<{ entries: Reconciliation[] }>({ action: "recon_list", siteId })
  return error ? { error } : { entries: data!.entries }
}

export async function geoReconAdd(
  siteId: string,
  entry: { provider: string; periodStart: string; periodEnd: string; periodTz: "UTC" | "Asia/Kolkata"; amountUsd: string; searchCalls: number | null; provenance: string; note: string }
): Promise<Result> {
  const { error } = await geo({ action: "recon_add", siteId, ...entry })
  if (error) return { error }
  refresh()
  return { ok: "Recorded. It is kept as entered; a correction is a new entry." }
}

export async function geoCaptureNoAnswer(siteId: string, runId: string, key: string, reason: string): Promise<Result> {
  const { error } = await geo({ action: "capture_none", siteId, runId, key, reason })
  if (error) return { error }
  refresh()
  return { ok: "Recorded as no usable answer: a coverage gap, not zero visibility." }
}

export async function geoCorrectMarket(siteId: string, requestId: string, value: "in" | "elsewhere" | "unknown", reason: string): Promise<Result> {
  const { error } = await geo({ action: "market_correct", siteId, requestId, value, reason })
  if (error) return { error }
  refresh()
  return { ok: "Market recorded. The captured answer itself is unchanged." }
}

/** A person's verdict on whether an answer names the brand. Recorded with who and when; the latest counts. */
export async function geoReviewBrand(siteId: string, requestId: string, value: "brand" | "other", reason: string): Promise<Result> {
  const { error } = await geo({ action: "brand_review", siteId, requestId, value, reason })
  if (error) return { error }
  refresh()
  return { ok: value === "brand" ? "Marked as the brand. The run's numbers now count it." : "Marked as another meaning. It no longer counts as a mention." }
}

export async function geoMetrics(siteId: string, runId: string): Promise<{ metrics?: Metrics; error?: string }> {
  const { data, error } = await geo<Metrics>({ action: "metrics", siteId, runId })
  return error ? { error } : { metrics: data! }
}

export async function geoSaveSettings(siteId: string, settings: GeoSettings): Promise<Result> {
  const { error } = await geo({ action: "settings_save", siteId, geo: settings })
  if (error) return { error }
  refresh()
  return { ok: "Saved." }
}

export async function geoAddVersion(siteId: string, promptId: string, text: string, branded: boolean, repeats: number | null): Promise<Result> {
  const { data, error } = await geo<{ version: number }>({ action: "prompt_version", siteId, promptId, text, branded, repeats })
  if (error) return { error }
  refresh()
  return { ok: `Saved as version ${data!.version}. Earlier runs keep the wording they asked.` }
}

export async function geoTogglePrompt(siteId: string, promptId: string, active: boolean): Promise<Result> {
  const { error } = await geo({ action: "prompt_toggle", siteId, promptId, active })
  if (error) return { error }
  refresh()
  return { ok: active ? "Included in runs." : "Left out of runs. Its history is kept." }
}

export interface KeyStatus {
  provider: string
  label: string
  env: string
  usable: boolean
  source: "env" | "ops" | "none"
  last4: string
  savedAt: string | null
  savedBy: string | null
  unreadable: boolean
  checkStatus: string | null
  checkNote: string | null
}

export interface KeyEvent {
  provider: string
  action: "saved" | "replaced" | "removed"
  last4: string
  checkStatus: string | null
  actor: string
  at: string
}

export async function geoKeyStatus(): Promise<{ keys?: KeyStatus[]; events?: KeyEvent[]; error?: string }> {
  const { data, error } = await geo<{ keys: KeyStatus[]; events: KeyEvent[] }>({ action: "key_status" })
  return error ? { error } : { keys: data!.keys, events: data!.events }
}

/** The key goes to the backend once, is sealed there, and never comes back — only its last four. */
export async function geoSaveKey(provider: string, key: string): Promise<Result & { warning?: string }> {
  const { data, error } = await geo<{ last4: string; status: string; note: string; replaced: boolean; overriddenByEnv: boolean }>({ action: "key_save", provider, key })
  if (error) return { error }
  refresh()
  const head = `${data!.replaced ? "Replaced" : "Saved"} — ends in ${data!.last4}.${data!.overriddenByEnv ? " The server's own key is still the one in use." : ""}`
  return data!.status === "no_responses_permission" ? { ok: head, warning: data!.note } : { ok: `${head} ${data!.note}` }
}

export async function geoDeleteKey(provider: string): Promise<Result> {
  const { error } = await geo({ action: "key_delete", provider })
  if (error) return { error }
  refresh()
  return { ok: "Removed." }
}

export async function geoAddPrompt(siteId: string, key: string, category: string, text: string, branded: boolean): Promise<Result> {
  const { error } = await geo({ action: "prompt_add", siteId, key, category, text, branded })
  if (error) return { error }
  refresh()
  return { ok: `${key.toUpperCase()} added.` }
}

/* ── Consumer-app captures ─────────────────────────────────────────────────────────────────── */

export async function geoCaptureStart(siteId: string, app: string, keys: string[] | null, note: string): Promise<Result & { runId?: string }> {
  const { data, error } = await geo<{ runId: string; questions: number }>({ action: "capture_start", siteId, app, keys, note })
  if (error) return { error }
  refresh()
  return { ok: `Capture session started: ${data!.questions} questions.`, runId: data!.runId }
}

const IMAGE_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }
const MAX_SHOT = 8 * 1024 * 1024

/** Store screenshots privately under the answer's evidence path, then record each with its SHA-256. */
async function storeScreenshots(siteId: string, requestId: string, files: File[]): Promise<string[]> {
  const problems: string[] = []
  for (const f of files.slice(0, 5)) {
    if (!f || !f.size) continue
    const ext = IMAGE_EXT[f.type]
    if (!ext) {
      problems.push(`${f.name}: only PNG, JPEG or WebP`)
      continue
    }
    if (f.size > MAX_SHOT) {
      problems.push(`${f.name}: over 8 MB`)
      continue
    }
    const body = Buffer.from(await f.arrayBuffer())
    const sha256 = crypto.createHash("sha256").update(body).digest("hex")
    const key = `geo/evidence/${siteId}/${requestId}/${crypto.randomUUID()}.${ext}`
    try {
      await putPrivateObject(key, body, f.type)
    } catch {
      problems.push(`${f.name}: could not be stored`)
      continue
    }
    const { error } = await geo({ action: "capture_attach", siteId, requestId, key, contentType: f.type, bytes: body.length, sha256 })
    if (error) problems.push(`${f.name}: ${error}`)
  }
  return problems
}

/** Save one captured answer (and any screenshots) from the capture form. */
export async function geoCaptureSave(form: FormData): Promise<Result & { requestId?: string; warning?: string }> {
  const siteId = String(form.get("siteId") ?? "")
  const runId = String(form.get("runId") ?? "")
  const searched = String(form.get("searched") ?? "")
  const observedLocal = String(form.get("observedAt") ?? "")
  /* datetime-local carries no zone: it is India time. */
  const observedAt = observedLocal ? new Date(`${observedLocal}:00+05:30`).toISOString() : undefined
  const { data, error } = await geo<{ requestId: string; brandEntity: string | null; citations: number }>({
    action: "capture_save",
    siteId,
    runId,
    key: String(form.get("key") ?? ""),
    answer: String(form.get("answer") ?? ""),
    model: String(form.get("model") ?? ""),
    observedAt,
    searched: searched === "yes" ? true : searched === "no" ? false : null,
    sourcesStatus: String(form.get("sourcesStatus") ?? "complete"),
    market: String(form.get("market") ?? "unknown"),
    sources: String(form.get("sources") ?? ""),
    note: String(form.get("note") ?? ""),
  })
  if (error) return { error }
  const files = form.getAll("screenshots").filter((x): x is File => typeof x === "object" && x !== null && "arrayBuffer" in x)
  const problems = files.length ? await storeScreenshots(siteId, data!.requestId, files) : []
  refresh()
  const verdict = data!.brandEntity === "brand" ? "names the brand" : data!.brandEntity === "other" ? "uses the name in another meaning" : data!.brandEntity === "unclear" ? "needs review" : "does not name the brand"
  return {
    ok: `Captured — ${verdict}, ${data!.citations} ${data!.citations === 1 ? "link" : "links"}.`,
    warning: problems.length ? `The answer is saved, but these screenshots were not: ${problems.join("; ")}. You can add them on the answer page.` : undefined,
    requestId: data!.requestId,
  }
}

export async function geoAddScreenshots(form: FormData): Promise<Result> {
  const siteId = String(form.get("siteId") ?? "")
  const requestId = String(form.get("requestId") ?? "")
  const files = form.getAll("screenshots").filter((x): x is File => typeof x === "object" && x !== null && "arrayBuffer" in x && (x as File).size > 0)
  if (!files.length) return { error: "Choose a screenshot." }
  const session = await getCurrentSession()
  if (!session?.userId) return { error: "Your session has expired. Sign in again." }
  const problems = await storeScreenshots(siteId, requestId, files)
  refresh()
  return problems.length ? { error: problems.join("; ") } : { ok: files.length === 1 ? "Screenshot added." : `${files.length} screenshots added.` }
}

export async function geoCaptureVoid(siteId: string, requestId: string, reason: string): Promise<Result> {
  const { error } = await geo({ action: "capture_void", siteId, requestId, reason })
  if (error) return { error }
  refresh()
  return { ok: "Voided. It is kept as recorded; the question can be captured again." }
}

export async function geoCaptureClose(siteId: string, runId: string): Promise<Result> {
  const { data, error } = await geo<{ status: string; captured: number; planned: number }>({ action: "capture_close", siteId, runId })
  if (error) return { error }
  refresh()
  return { ok: `Closed: ${data!.captured} of ${data!.planned} questions captured.` }
}
