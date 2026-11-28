import { notFound } from "next/navigation"

import { geoReady, loadGeoCompetitors, loadOpsPeople, type GeoSettings } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { geoKeyStatus } from "../actions"
import { ApiKeys, GeoSettingsForm } from "../controls"
import { GeoNav } from "../ui"

export const dynamic = "force-dynamic"

const STATUS: Record<string, string> = { to_verify: "To verify", active: "Measured", inactive: "Not measured" }

export default async function GeoSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const geo = ((site.settings as Record<string, unknown>).geo ?? {}) as GeoSettings
  const [competitors, keys] = await Promise.all([loadGeoCompetitors(site.id), geoKeyStatus()])
  const people = await loadOpsPeople([...(keys.keys ?? []).map((k) => k.savedBy), ...(keys.events ?? []).map((e) => e.actor)])

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="settings" />
      <section className="max-w-4xl rounded-xl border border-slate-200 bg-white p-5">
        <GeoSettingsForm siteId={site.id} settings={geo} />
      </section>

      <section className="max-w-4xl space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-xs font-bold text-slate-900">API keys</h3>
        {keys.error ? <p className="text-xs text-rose-700">{keys.error}</p> : <ApiKeys keys={keys.keys!} events={keys.events ?? []} people={people} />}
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
