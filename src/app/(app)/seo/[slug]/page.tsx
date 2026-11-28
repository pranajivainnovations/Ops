import Link from "next/link"
import { notFound } from "next/navigation"

import { loadFindings, loadFixed, loadPages, loadSite, monitorReady, type FindingRow, type SiteRow } from "@/lib/seo/monitor"

import { EnabledToggle, MuteControl, RefreshWhileRunning, RunNow, SiteSettingsForm } from "../controls"
import { CATEGORY_LABEL, SEVERITY, Score, Sparkline, when } from "../ui"

export const dynamic = "force-dynamic"

type View = "problems" | "pages" | "settings" | "history"

function Chip({ children, tone }: { children: React.ReactNode; tone: string }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${tone}`}>{children}</span>
}

function FindingCard({ f, site }: { f: FindingRow; site: SiteRow }) {
  const sev = SEVERITY[f.severity]
  const total = typeof f.evidence?.total === "number" ? (f.evidence.total as number) : f.urls.length
  return (
    <div className={`rounded-xl border bg-white p-4 ${f.muted ? "border-slate-200 opacity-70" : f.isNew ? "border-rose-200" : "border-slate-200"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone={sev.chip}>{sev.label}</Chip>
            <Chip tone="bg-white text-slate-500 ring-slate-200">{CATEGORY_LABEL[f.category] ?? f.category}</Chip>
            {f.isNew && !f.muted && <Chip tone="bg-rose-500 text-white ring-rose-500">New</Chip>}
            {f.muted && <Chip tone="bg-slate-100 text-slate-600 ring-slate-200">Muted</Chip>}
          </div>
          <h3 className="mt-2 text-sm font-semibold text-slate-900">{f.title}</h3>
          {f.detail && <p className="mt-1 text-xs text-slate-600">{f.detail}</p>}
          {f.fix && (
            <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
              <span className="font-semibold">What to do: </span>
              {f.fix}
            </p>
          )}
          {f.muted?.note && <p className="mt-2 text-[11px] text-slate-500">Muted because: {f.muted.note}</p>}
        </div>
        <span className="shrink-0 text-right text-[10px] text-slate-400">First seen {when(f.firstSeenAt)}</span>
      </div>
      {f.urls.length > 0 && (
        <details className="mt-3" open={f.urls.length <= 3}>
          <summary className="cursor-pointer text-[11px] font-semibold text-slate-600">
            {total} {total === 1 ? "page" : "pages"}
            {total > f.urls.length ? ` (first ${f.urls.length} shown)` : ""}
          </summary>
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
            {f.urls.map((u) => {
              const href = u.split(" ")[0]
              return (
                <li key={u} className="break-all font-mono text-[11px] text-slate-600">
                  {/^https?:\/\//.test(href) ? (
                    <a href={href} target="_blank" rel="noreferrer" className="hover:underline">
                      {u.replace(site.baseUrl, "") || "/"}
                    </a>
                  ) : (
                    u
                  )}
                </li>
              )
            })}
          </ul>
        </details>
      )}
      <div className="mt-3 flex justify-end">
        <MuteControl siteId={site.id} fingerprint={f.fingerprint} muted={Boolean(f.muted)} />
      </div>
    </div>
  )
}

export default async function SiteReport({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ view?: string; sev?: string; cat?: string }>
}) {
  if (!(await monitorReady())) notFound()
  const { slug } = await params
  const sp = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const view: View = (["problems", "pages", "settings", "history"] as const).includes(sp.view as View) ? (sp.view as View) : "problems"

  const run = site.lastDone
  const running = site.latest?.status === "running"
  const c = run?.counts ?? {}
  const base = `/seo/${site.slug}`
  const q = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries({ view, sev: sp.sev, cat: sp.cat, ...extra })) if (v && !(k === "view" && v === "problems")) p.set(k, v)
    const s = p.toString()
    return s ? `${base}?${s}` : base
  }

  const views: Array<[View, string]> = [
    ["problems", "Problems"],
    ["pages", "Pages"],
    ["settings", "Settings"],
    ["history", "History"],
  ]

  return (
    <div className="space-y-6 p-6">
      <RefreshWhileRunning running={running} />

      <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-4">
          <Score value={run?.score ?? null} />
          <div>
            <h2 className="text-sm font-bold text-slate-900">{site.name}</h2>
            <a href={site.baseUrl} target="_blank" rel="noreferrer" className="text-[11px] text-slate-500 hover:underline">
              {site.baseUrl.replace(/^https:\/\//, "")}
            </a>
            <p className="mt-2 text-xs tabular-nums text-slate-600">
              {run ? (
                <>
                  <b className="text-rose-700">{c.error ?? 0} errors</b> · <b className="text-amber-700">{c.warning ?? 0} warnings</b> · {c.info ?? 0} info
                  {c.muted ? ` · ${c.muted} muted` : ""}
                  <span className="block text-[11px] text-slate-500">
                    {c.newErrors || c.newWarnings ? `New since last run: ${c.newErrors ?? 0} errors, ${c.newWarnings ?? 0} warnings. ` : ""}
                    {c.fixed ? `${c.fixed} fixed since last run. ` : ""}
                    Checked {when(run.finishedAt)} · {run.pagesChecked} pages
                    {run.summary.sitemapUrls != null ? ` (${run.summary.sitemapUrls} in sitemap)` : ""}
                    {run.summary.feedItems != null ? ` · ${run.summary.feedItems} feed items` : ""}
                  </span>
                </>
              ) : (
                "Not checked yet — press Run now."
              )}
            </p>
            {site.latest?.status === "failed" && <p className="mt-1 text-[11px] text-rose-700">Last attempt failed: {site.latest.error}</p>}
          </div>
        </div>
        <div className="flex flex-col items-end gap-3">
          <RunNow siteId={site.id} running={running} />
          {site.trend.length > 1 && (
            <div className="w-60">
              <Sparkline values={site.trend} />
            </div>
          )}
        </div>
      </section>

      <nav className="flex flex-wrap gap-2" aria-label="Report views">
        {views.map(([v, label]) => (
          <Link
            key={v}
            href={v === "problems" ? base : `${base}?view=${v}`}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${v === view ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {view === "problems" && <Problems site={site} sev={sp.sev} cat={sp.cat} q={q} />}
      {view === "pages" && <Pages site={site} />}
      {view === "settings" && (
        <section className="max-w-4xl space-y-5 rounded-xl border border-slate-200 bg-white p-5">
          <EnabledToggle siteId={site.id} enabled={site.enabled} />
          <SiteSettingsForm site={site} />
        </section>
      )}
      {view === "history" && <History site={site} />}
    </div>
  )
}

async function Problems({ site, sev, cat, q }: { site: SiteRow; sev?: string; cat?: string; q: (e: Record<string, string | undefined>) => string }) {
  const all = await loadFindings(site)
  const fixed = await loadFixed(site)
  const active = all.filter((f) => !f.muted)
  const muted = all.filter((f) => f.muted)
  const shown = active.filter((f) => (!sev || f.severity === sev) && (!cat || f.category === cat))
  const cats = Array.from(new Set(active.map((f) => f.category)))
  const pill = (on: boolean) =>
    `rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${on ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:ring-slate-300"}`

  if (!site.lastDone) return <p className="text-xs text-slate-500">No finished check yet.</p>

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Link href={q({ sev: undefined })} className={pill(!sev)}>All ({active.length})</Link>
        {(["error", "warning", "info"] as const).map((s) => (
          <Link key={s} href={q({ sev: s })} className={pill(sev === s)}>
            {SEVERITY[s].label}s ({active.filter((f) => f.severity === s).length})
          </Link>
        ))}
        <span className="mx-1 h-4 w-px bg-slate-200" />
        <Link href={q({ cat: undefined })} className={pill(!cat)}>Every area</Link>
        {cats.map((c) => (
          <Link key={c} href={q({ cat: c })} className={pill(cat === c)}>
            {CATEGORY_LABEL[c] ?? c}
          </Link>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">Nothing here. 🎉</p>
      ) : (
        <div className="space-y-3">
          {shown.map((f) => (
            <FindingCard key={f.id} f={f} site={site} />
          ))}
        </div>
      )}

      {fixed.length > 0 && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <h3 className="text-xs font-bold text-emerald-900">Fixed since the previous run</h3>
          <ul className="mt-2 space-y-1 text-xs text-emerald-900">
            {fixed.map((f) => (
              <li key={f.title}>✓ {f.title}</li>
            ))}
          </ul>
        </section>
      )}

      {muted.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-bold text-slate-700">Muted ({muted.length}) — accepted, not counted in the score</h3>
          {muted.map((f) => (
            <FindingCard key={f.id} f={f} site={site} />
          ))}
        </section>
      )}
    </div>
  )
}

async function Pages({ site }: { site: SiteRow }) {
  const pages = await loadPages(site.id)
  if (!pages.length) return <p className="text-xs text-slate-500">No pages checked yet.</p>
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[1000px] text-xs">
        <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Page</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">Title</th>
            <th className="px-3 py-2 text-right">Words</th>
            <th className="px-3 py-2 text-right">H1</th>
            <th className="px-3 py-2 text-right">Links in</th>
            <th className="px-3 py-2">Structured data</th>
            <th className="px-3 py-2 text-right">Time</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 tabular-nums">
          {pages.map((p) => {
            const bad = p.status !== 200 || /noindex/i.test(p.robots ?? "")
            return (
              <tr key={p.url} className={bad ? "bg-rose-50/50" : undefined}>
                <td className="max-w-xs px-3 py-2 align-top">
                  <a href={p.url} target="_blank" rel="noreferrer" className="break-all font-mono text-[11px] text-slate-800 hover:underline">
                    {p.url.replace(site.baseUrl, "") || "/"}
                  </a>
                  {!p.inSitemap && <span className="block text-[10px] text-slate-400">linked, not in sitemap</span>}
                  {p.robots && <span className="block text-[10px] text-rose-700">{p.robots}</span>}
                </td>
                <td className="px-3 py-2 align-top">{p.status || "—"}</td>
                <td className="max-w-sm px-3 py-2 align-top text-slate-700">{p.title ?? <span className="text-rose-700">none</span>}</td>
                <td className="px-3 py-2 text-right align-top">{p.words ?? "—"}</td>
                <td className={`px-3 py-2 text-right align-top ${p.h1Count === 1 ? "" : "text-amber-700"}`}>{p.h1Count ?? "—"}</td>
                <td className={`px-3 py-2 text-right align-top ${p.inSitemap && p.inlinks === 0 ? "text-amber-700" : ""}`}>{p.inlinks}</td>
                <td className="px-3 py-2 align-top text-[11px] text-slate-600">{p.schemaTypes.join(", ") || "—"}</td>
                <td className={`px-3 py-2 text-right align-top ${(p.loadMs ?? 0) > 3000 ? "text-amber-700" : ""}`}>
                  {p.loadMs != null ? `${(p.loadMs / 1000).toFixed(1)} s` : "—"}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

async function History({ site }: { site: SiteRow }) {
  const { getDbPool } = await import("@/lib/db")
  const { rows } = await getDbPool().query(
    `SELECT id, status, trigger, started_at, finished_at, pages_checked, score, counts, error FROM seo.runs WHERE site_id = $1 ORDER BY started_at DESC LIMIT 60`,
    [site.id]
  )
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[700px] text-xs">
        <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Started</th>
            <th className="px-3 py-2">How</th>
            <th className="px-3 py-2 text-right">Score</th>
            <th className="px-3 py-2 text-right">Errors</th>
            <th className="px-3 py-2 text-right">Warnings</th>
            <th className="px-3 py-2 text-right">New</th>
            <th className="px-3 py-2 text-right">Fixed</th>
            <th className="px-3 py-2 text-right">Pages</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 tabular-nums">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-3 py-2">
                {when(r.started_at.toISOString())}
                {r.status !== "done" && <span className={`ml-2 text-[10px] ${r.status === "failed" ? "text-rose-700" : "text-slate-500"}`}>{r.status === "failed" ? `failed: ${r.error}` : "running"}</span>}
              </td>
              <td className="px-3 py-2 text-slate-500">{r.trigger === "manual" ? "Run now" : "Daily"}</td>
              <td className="px-3 py-2 text-right font-semibold">{r.score ?? "—"}</td>
              <td className="px-3 py-2 text-right text-rose-700">{r.counts?.error ?? "—"}</td>
              <td className="px-3 py-2 text-right text-amber-700">{r.counts?.warning ?? "—"}</td>
              <td className="px-3 py-2 text-right">{(r.counts?.newErrors ?? 0) + (r.counts?.newWarnings ?? 0) || "—"}</td>
              <td className="px-3 py-2 text-right text-emerald-700">{r.counts?.fixed || "—"}</td>
              <td className="px-3 py-2 text-right">{r.pages_checked || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
