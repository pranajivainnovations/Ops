import { notFound } from "next/navigation"

import { geoReady, loadGeoPrompts } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { AddPrompt, PromptEditor } from "../controls"
import { GeoNav } from "../ui"

export const dynamic = "force-dynamic"

/** The benchmark questions. New wording is a new version; old runs keep what they asked. */
export default async function GeoQuestions({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const prompts = await loadGeoPrompts(site.id)
  const prefix = prompts[0]?.key.split("-")[0] ?? site.slug.slice(0, 2).toUpperCase()
  const next = `${prefix}-${String(prompts.reduce((m, p) => Math.max(m, Number(p.key.split("-")[1]) || 0), 0) + 1).padStart(2, "0")}`
  const branded = prompts.filter((p) => p.branded && p.active).length
  const active = prompts.filter((p) => p.active).length

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="questions" />
      <p className="max-w-3xl text-xs text-slate-600">
        {active} active questions — {branded} name {site.name}, {active - branded} do not. Non-branded questions are the real test: they are sent exactly as written, with nothing
        about {site.name} or its competitors added.
      </p>

      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-xs">
          <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">ID</th>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2">Question</th>
              <th className="px-3 py-2 text-right" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 align-top">
            {prompts.map((p) => (
              <tr key={p.id} className={p.active ? undefined : "bg-slate-50 text-slate-400"}>
                <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px]">
                  {p.key} <span className="text-slate-400">v{p.version}</span>
                </td>
                <td className="px-3 py-2 text-slate-500">
                  {p.category}
                  {p.branded && <span className="ml-1 rounded bg-slate-100 px-1 text-[10px] font-semibold text-slate-600">branded</span>}
                </td>
                <td className="px-3 py-2">
                  <span className={p.active ? "text-slate-800" : ""}>{p.text}</span>
                  <span className="block text-[11px] text-slate-400">
                    {p.versions > 1 ? `${p.versions} versions` : "original wording"}
                    {p.repeats ? ` · asked ${p.repeats}× per run` : ""}
                    {p.active ? "" : " · switched off"}
                  </span>
                </td>
                <td className="px-3 py-2 text-right">
                  <PromptEditor siteId={site.id} prompt={p} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-xs font-bold text-slate-900">Add a question</h3>
        <AddPrompt siteId={site.id} nextKey={next} />
      </section>
    </div>
  )
}
