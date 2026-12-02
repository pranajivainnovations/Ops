import { notFound } from "next/navigation"

import { geoReady, loadGeoCompetitors, loadOpsPeople, type GeoSettings } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { geoKeyStatus, geoReconList } from "../actions"
import { ApiKeys, GeoSettingsForm, ReconForm } from "../controls"
import { AiSettingsForm } from "../intel-controls"
import type { AiSettings } from "../intel-types"
import { GeoNav, usd } from "../ui"

/** A bill shown to four decimals, with the full figure on hover. */
const billShown = (b: string) => `$${Number(b).toFixed(4)}`

export const dynamic = "force-dynamic"

const STATUS: Record<string, string> = { to_verify: "To verify", active: "Measured", inactive: "Not measured" }

export default async function GeoSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const geo = ((site.settings as Record<string, unknown>).geo ?? {}) as GeoSettings
  const rawAi = ((geo as unknown as { aiExtraction?: Partial<AiSettings> }).aiExtraction ?? {}) as Partial<AiSettings>
  const aiSettings: AiSettings = {
    enabled: rawAi.enabled === true,
    provider: "openai",
    model: rawAi.model ?? "gpt-4.1-mini",
    monthlyCapUsd: typeof rawAi.monthlyCapUsd === "number" ? rawAi.monthlyCapUsd : 0.5,
    runCapUsd: typeof rawAi.runCapUsd === "number" ? rawAi.runCapUsd : 0.25,
    maxOutputTokens: typeof rawAi.maxOutputTokens === "number" ? rawAi.maxOutputTokens : 700,
  }
  const [competitors, keys, recon] = await Promise.all([loadGeoCompetitors(site.id), geoKeyStatus(), geoReconList(site.id)])
  const people = await loadOpsPeople([
    ...(keys.keys ?? []).map((k) => k.savedBy),
    ...(keys.events ?? []).map((e) => e.actor),
    ...(recon.entries ?? []).map((e) => e.enteredBy),
  ])

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="settings" />
      <section className="max-w-4xl rounded-xl border border-slate-200 bg-white p-5">
        <GeoSettingsForm siteId={site.id} settings={geo} />
      </section>

      <section className="max-w-4xl space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-xs font-bold text-slate-900">Optional AI extraction</h3>
        <p className="text-[11px] text-slate-500">
          Off by default. When on, a person can preview and confirm an AI pass over one run&apos;s stored answers (Competitors tab). It never searches the web, never sees keys,
          the CMS or customer data, and its results are only proposals.
        </p>
        <AiSettingsForm siteId={site.id} value={aiSettings} siteMonthlyCap={Number(geo.monthlyCapUsd ?? 0)} />
      </section>

      <section className="max-w-4xl space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-xs font-bold text-slate-900">API keys</h3>
        {keys.error ? <p className="text-xs text-rose-700">{keys.error}</p> : <ApiKeys keys={keys.keys!} events={keys.events ?? []} people={people} />}
      </section>

      <section className="max-w-4xl space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-xs font-bold text-slate-900">Billing reconciliation</h3>
        <p className="text-[11px] text-slate-500">
          Type in what the provider actually billed for a period (its usage page or invoice), and where you read it. It sits beside what OPS recorded for the same days, counted in the
          time zone you choose (OpenAI&apos;s cost export counts UTC days). Provider dashboards can lag by a day — say so in the note when it matters. Entries are kept as entered.
          A bill matches when it is within $0.0005 or 0.1% (whichever is larger) of OPS&apos;s total; runs inside a matching period show “Reconciled”, others stay
          “Provisional”. A new entry for the same period replaces the old one in the comparison; both are kept.
        </p>
        {recon.error && <p className="text-xs text-rose-700">{recon.error}</p>}
        {(recon.entries ?? []).length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-xs">
              <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-1 pr-3">Provider · period</th>
                  <th className="py-1 pr-3">Billed</th>
                  <th className="py-1 pr-3">OPS cost-v1</th>
                  <th className="py-1 pr-3">OPS cost-v2</th>
                  <th className="py-1 pr-3">Searches billed / OPS</th>
                  <th className="py-1 pr-3">Status</th>
                  <th className="py-1 pr-3">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 align-top tabular-nums">
                {recon.entries!.map((e) => (
                  <tr key={e.id} className={e.current ? "" : "text-slate-400"}>
                    <td className="py-2 pr-3">
                      <b>{e.provider}</b> · {e.periodStart} → {e.periodEnd} <span className="text-[10px] text-slate-500">{e.periodTz === "UTC" ? "UTC" : "India time"}</span>
                    </td>
                    <td className="py-2 pr-3 font-semibold" title={`$${e.billed} exactly`}>
                      {billShown(e.billed)}
                    </td>
                    <td className="py-2 pr-3">{usd(e.ops.recordedV1)}</td>
                    <td className="py-2 pr-3">{usd(e.ops.provisionalV2)}</td>
                    <td className="py-2 pr-3">
                      {e.billedSearchCalls ?? "—"} / {e.ops.searchCalls}
                    </td>
                    <td className="py-2 pr-3 text-[11px]">
                      {!e.current ? (
                        "Replaced by a later entry"
                      ) : e.match === "v2" ? (
                        <b className="text-emerald-700">Matches cost-v2</b>
                      ) : e.match === "v1" ? (
                        <b className="text-emerald-700">Matches cost-v1</b>
                      ) : e.ops.requests === 0 ? (
                        <span className="text-slate-500">No OPS answers on these days</span>
                      ) : (
                        <span className="text-amber-700">Differs by ${Math.abs(e.difference ?? 0).toFixed(4)}</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 text-[11px] text-slate-500">
                      {e.provenance}
                      {e.note ? ` — ${e.note}` : ""} · {people[e.enteredBy] ?? "someone"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <ReconForm siteId={site.id} />
      </section>

      <section className="max-w-4xl space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-xs font-bold text-slate-900">Competitors ({competitors.length})</h3>
        <p className="text-[11px] text-slate-500">
          Researched candidates. None is measured until approved — approval and competitor share arrive in Sprint 2.
        </p>
        <ul className="divide-y divide-slate-100">
          {competitors.map((c) => (
            <li key={c.id} className="py-2 text-xs">
              <p className="flex flex-wrap items-center gap-2">
                <b className="text-slate-900">{c.name}</b>
                <span className="font-mono text-[11px] text-slate-600">{c.domains.length ? c.domains.join(", ") : "no website found"}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{STATUS[c.status] ?? c.status}</span>
              </p>
              {c.evidence && <p className="text-[11px] text-slate-500">{c.evidence}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
