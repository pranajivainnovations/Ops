import Link from "next/link"
import { notFound } from "next/navigation"

import { loadTeam } from "@/app/(app)/board/data"
import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { geoOpportunities } from "../../../intel-actions"
import { CreateIntervention, type Candidate } from "../../../intervention-controls"
import { ACTION_LABEL } from "../../../intervention-labels"
import type { ActionType } from "../../../intervention-types"
import { GeoNav } from "../../../ui"

export const dynamic = "force-dynamic"

/** Plan an improvement from one or more opportunities (?opp=<id>, repeatable). Recording only. */
export default async function NewImprovementPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ opp?: string | string[]; type?: string; priority?: string; title?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const { opp, type, priority, title } = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const res = await geoOpportunities(site.id)
  const pre = (Array.isArray(opp) ? opp : opp ? [opp] : []).filter((x) => /^[0-9a-f-]{36}$/i.test(x))
  const chosenTargets = new Set((res.opportunities ?? []).filter((o) => pre.includes(o.id) && o.targetUrl).map((o) => o.targetUrl!))
  const rank = (c: Candidate) => (pre.includes(c.id) ? 0 : c.targetUrl && chosenTargets.has(c.targetUrl) ? 1 : 2)
  const candidates: Candidate[] = (res.opportunities ?? [])
    .filter((o) => (o.current && o.status !== "rejected") || pre.includes(o.id))
    .map((o) => ({ id: o.id, title: o.title, promptKeys: o.promptKeys, targetUrl: o.targetUrl, cohort: (o.evidence.cohort ?? (o.ruleKey.startsWith("app:") ? "app" : "api")) as "api" | "app", status: o.status }))
    /* The chosen ones first, then those on the same page, then the rest by question. */
    .sort((a, b) => rank(a) - rank(b) || a.promptKeys.join().localeCompare(b.promptKeys.join(), "en", { numeric: true }))
  const people = await loadTeam().catch(() => [])

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="opportunities" />
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <Link href={`${base}/geo/opportunities/improvements`} className="text-[11px] font-semibold text-slate-500 underline">
            ← Improvements
          </Link>
          <h3 className="mt-1 text-xs font-bold text-slate-900">New improvement</h3>
          <p className="max-w-3xl text-[11px] text-slate-500">
            Group the opportunities one change would answer — for example two questions answered by the same page. Keep different kinds of change apart (a factual correction
            and internal linking on the same page are two improvements). Product facts stay in the Catalogue; disclosure, pricing and range questions are business decisions.
          </p>
        </div>
        {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
        <CreateIntervention
          siteId={site.id}
          base={base}
          candidates={candidates}
          preselected={pre}
          people={people}
          defaults={{ title: title?.slice(0, 200), type: type && type in ACTION_LABEL ? (type as ActionType) : undefined, priority: priority && /^[012]$/.test(priority) ? priority : undefined }}
        />
      </section>
    </div>
  )
}

