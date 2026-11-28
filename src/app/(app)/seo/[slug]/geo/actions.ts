"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"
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
}

export interface Preview {
  ok: boolean
  blockers: string[]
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

export interface Metrics {
  planned: number
  usable: number
  coverage: Rate
  mention: Rate
  citation: Rate
  branded: { mention: Rate; citation: Rate }
  nonBranded: { mention: Rate; citation: Rate }
  gaps: Record<string, number>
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
