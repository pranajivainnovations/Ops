import Link from "next/link"

import { loadOpsPeople } from "@/lib/geo"

import { ga4Status } from "../ga4-actions"
import { Ga4ConsentNote } from "../ga4-consent-note"
import { Ga4Controls, Ga4CsvUpload, Ga4SettingsForm } from "../ga4-controls"
import type { Ga4State } from "../ga4-types"
import { when } from "../ui"

/**
 * Google Analytics 4 (Sprint 6A) inside Search performance: connection, read-only access check, daily
 * import switch and the import history. The figures themselves are on Search & AI → Business impact.
 */

const STATE: Record<Ga4State, [string, string]> = {
  not_configured: ["Not set up", "bg-slate-100 text-slate-700 ring-slate-200"],
  not_verified: ["Access not checked", "bg-amber-50 text-amber-800 ring-amber-200"],
  no_access: ["No access", "bg-rose-50 text-rose-800 ring-rose-200"],
  off: ["Verified · import off", "bg-sky-50 text-sky-800 ring-sky-200"],
  failing: ["Last import failed", "bg-rose-50 text-rose-800 ring-rose-200"],
  awaiting_first_import: ["Waiting for the first import", "bg-sky-50 text-sky-800 ring-sky-200"],
  ready: ["Importing daily", "bg-emerald-50 text-emerald-800 ring-emerald-200"],
}

const day = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "N/A")

export async function Ga4Card({ siteId, slug }: { siteId: string; slug: string }) {
  const res = await ga4Status(siteId)
  if (res.error) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-xs font-bold text-slate-900">Google Analytics 4</h3>
        <p className="text-xs text-rose-700">{res.error}</p>
      </section>
    )
  }
  const v = res.data!
  const { getDbPool } = await import("@/lib/db")
  interface SyncRow {
    trigger: string
    status: string
    rows_read: number
    rows_added: number
    rows_changed: number
    error: string | null
    started_at: Date
    created_by: string | null
  }
  const { rows: syncs } = await getDbPool()
    .query<SyncRow>(
      `SELECT trigger, status, rows_read, rows_added, rows_changed, error, started_at, created_by FROM seo.search_syncs WHERE site_id = $1 AND source = 'ga4' ORDER BY started_at DESC LIMIT 10`,
      [siteId]
    )
    .catch(() => ({ rows: [] as SyncRow[] }))
  const people = await loadOpsPeople([...syncs.map((s) => s.created_by), v.audit?.by ?? null]).catch(() => ({}) as Record<string, string>)
  const [label, tone] = STATE[v.status.state]
  const checks = v.audit?.result?.checks ?? []
  const canEnable = !!v.audit && v.audit.propertyId === v.settings.propertyId && v.audit.status !== "failed"

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-xs font-bold text-slate-900">
            Google Analytics 4
            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${tone}`}>{label}</span>
          </h3>
          <p className="text-[11px] text-slate-500">
            Read-only, with the same Google service account as Search Console (Viewer on the property is enough). Daily totals only — no visitor, e-mail or order IDs are stored. Nothing in GA4
            is changed from here.
          </p>
        </div>
        <Ga4Controls siteId={siteId} configured={!!v.settings.propertyId} enabled={v.settings.enabled} canEnable={canEnable} />
      </div>

      <Ga4ConsentNote compact />

      <Ga4SettingsForm siteId={siteId} propertyId={v.settings.propertyId} streamId={v.settings.streamId} measurementId={v.settings.measurementId} />

      <dl className="grid gap-2 text-[11px] sm:grid-cols-4">
        <div>
          <dt className="text-slate-500">Final data through</dt>
          <dd className="font-semibold text-slate-800">
            {day(v.status.latestFinalDate)}
            {v.status.lagDays != null && <span className="font-normal text-slate-500"> ({v.status.lagDays} days ago; the last 3 days stay provisional)</span>}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Last successful import</dt>
          <dd className="font-semibold text-slate-800">{v.status.lastSuccess ? when(v.status.lastSuccess) : "N/A"}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Property time zone · currency</dt>
          <dd className="font-semibold text-slate-800">
            {v.settings.timeZone ?? "—"} · {v.settings.currency ?? "—"}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Figures</dt>
          <dd>
            <Link href={`/seo/${slug}/geo/impact`} className="font-semibold text-slate-800 underline">
              Search & AI → Business impact
            </Link>
          </dd>
        </div>
      </dl>

      {v.status.lastRun?.status === "failed" && <p className="text-[11px] text-rose-700">Last import failed: {v.status.lastRun.error}</p>}

      {v.audit && (
        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-slate-700">
            Access check · {when(v.audit.at)}
            {v.audit.by ? ` by ${people[v.audit.by] ?? "someone"}` : ""} · property {v.audit.propertyId}
            {v.audit.propertyId !== v.settings.propertyId && <span className="text-amber-700"> (a different property — check again)</span>}
          </p>
          <ul className="space-y-0.5 text-[11px]">
            {checks.map((c) => (
              <li key={c.key} className={c.ok === false ? "text-rose-700" : c.ok === null ? "text-amber-700" : "text-slate-600"}>
                {c.ok === false ? "✗" : c.ok === null ? "–" : "✓"} {c.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!!v.settings.propertyId && <Ga4CsvUpload siteId={siteId} reports={v.reports} />}

      {syncs.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold text-slate-700">GA4 import history</p>
          <ul className="divide-y divide-slate-100 text-[11px] text-slate-600">
            {syncs.map((s) => (
              <li key={new Date(s.started_at).toISOString()} className="py-1.5">
                {when(new Date(s.started_at).toISOString())} ·{" "}
                {s.status === "skipped" ? (s.error ?? "setting changed") : s.trigger === "csv" ? "file upload" : s.trigger === "manual" ? "imported by hand" : "daily import"}
                {s.created_by ? ` by ${people[s.created_by] ?? "someone"}` : ""}
                {s.status !== "skipped" && (
                  <>
                    {" "}
                    · <span className={s.status === "failed" ? "text-rose-700" : s.status === "partial" ? "text-amber-700" : "text-emerald-700"}>{s.status}</span> · {s.rows_read} rows (
                    {s.rows_added} new, {s.rows_changed} revised)
                    {s.error && s.trigger !== "csv" && <span className="block text-rose-700">{s.error}</span>}
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
