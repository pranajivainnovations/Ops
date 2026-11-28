import Link from "next/link"

import { loadSites, monitorReady, type SiteRow } from "@/lib/seo/monitor"

import { RefreshWhileRunning, RunNow, SiteSettingsForm } from "./controls"
import { Score, Sparkline, when } from "./ui"

export const dynamic = "force-dynamic"

function SiteCard({ site }: { site: SiteRow }) {
  const run = site.lastDone
  const c = run?.counts ?? {}
  const running = site.latest?.status === "running"
  const failed = site.latest?.status === "failed" ? site.latest : null
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/seo/${site.slug}`} className="text-sm font-bold text-slate-900 hover:underline">
            {site.name}
          </Link>
          <a href={site.baseUrl} target="_blank" rel="noreferrer" className="block text-[11px] text-slate-500 hover:underline">
            {site.baseUrl.replace(/^https:\/\//, "")}
          </a>
          {!site.enabled && <span className="mt-1 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">Daily check off</span>}
        </div>
        <Score value={run?.score ?? null} />
      </div>

      {run ? (
        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <Count label="Errors" value={c.error ?? 0} tone="text-rose-700" extra={c.newErrors ? `${c.newErrors} new` : undefined} />
          <Count label="Warnings" value={c.warning ?? 0} tone="text-amber-700" extra={c.newWarnings ? `${c.newWarnings} new` : undefined} />
          <Count label="Fixed" value={c.fixed ?? 0} tone="text-emerald-700" extra="since last run" />
        </div>
      ) : (
        <p className="text-xs text-slate-500">Not checked yet.</p>
      )}

      {site.trend.length > 1 && <Sparkline values={site.trend} />}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <span className="text-[11px] text-slate-500">
          {running ? "Checking now…" : run ? `Checked ${when(run.finishedAt)} · ${run.pagesChecked} pages` : ""}
          {failed && !running && <span className="block text-rose-700">Last attempt failed: {failed.error}</span>}
        </span>
        <span className="flex items-center gap-2">
          <RunNow siteId={site.id} running={running} compact />
          <Link href={`/seo/${site.slug}`} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700">
            Open report
          </Link>
        </span>
      </div>
    </div>
  )
}

function Count({ label, value, tone, extra }: { label: string; value: number; tone: string; extra?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-2 py-2">
      <div className={`text-lg font-bold ${value ? tone : "text-slate-400"}`}>{value}</div>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      {extra && <div className="text-[10px] text-slate-500">{extra}</div>}
    </div>
  )
}

export default async function SeoOverview() {
  if (!(await monitorReady())) {
    return (
      <div className="p-6 text-xs text-slate-600">
        The SEO monitor tables are not in this database yet. They arrive with backend migration 1729700000000-SeoMonitor, which runs on
        the next backend deploy. The <Link href="/seo/live" className="underline">CrossFriend live audit</Link> works meanwhile.
      </div>
    )
  }
  const sites = await loadSites()
  const running = sites.some((s) => s.latest?.status === "running")
  return (
    <div className="space-y-8 p-6">
      <RefreshWhileRunning running={running} />
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sites.map((s) => (
          <SiteCard key={s.id} site={s} />
        ))}
      </section>

      <p className="max-w-3xl text-[11px] text-slate-500">
        Score: 100, minus 8 for each error and 2 for each warning (a problem affecting many pages counts once). Muted problems do not count.
        Checked every morning at 6:30 AM; “Run now” after a deploy or a catalogue change.
      </p>

      <details className="max-w-4xl rounded-xl border border-slate-200 bg-white p-5">
        <summary className="cursor-pointer text-sm font-bold text-slate-900">Add a website</summary>
        <p className="mb-4 mt-2 text-xs text-slate-500">
          Any public website works — the monitor reads it from outside, the way Google does. Product and feed checks are optional.
        </p>
        <SiteSettingsForm />
      </details>
    </div>
  )
}
