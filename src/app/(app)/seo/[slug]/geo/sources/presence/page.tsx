import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../../ui"
import { AFFILIATION_LABEL, SOURCE_LABEL } from "../../intel-labels"
import { Chip, SafeLink } from "../../intel-ui"
import { geoPresences } from "../../presence-actions"
import { AddConnected, CsvExport, CsvImport } from "../../presence-controls"
import { BUCKET_LABEL, CHANNEL_LABEL, DISCLOSURE_LABEL, KIND_LABEL, LINKS_LABEL, STATUS_LABEL, STATUS_TONE } from "../../presence-labels"
import { GeoNav } from "../../ui"
import { SourcesTabs } from "../tabs"

export const dynamic = "force-dynamic"

/**
 * Sprint 5B — the verified external presence register: accounts, listings, pages and mentions
 * outside pranajiva.in that refer to PranaJiva, entered and checked by a person. Official profiles,
 * marketplace listings, partners, independent mentions, paid mentions and same-name organisations are
 * counted in separate groups and never added together. Nothing here fetches a page, edits a listing
 * or profile, or contacts anyone.
 */

const ORDER = ["official", "commercial", "partner", "independent", "paid", "unknown", "unrelated"]

export default async function PresencePage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const res = await geoPresences(site.id)
  const d = res.data

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="sources" />
      <SourcesTabs base={base} active="presence" />
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {d && (
        <>
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xs font-bold text-slate-900">Channel checklist</h3>
              <div className="flex flex-wrap gap-2">
                <Link href={`${base}/geo/sources/presence/new`} className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
                  Record a presence or mention
                </Link>
                <CsvExport siteId={site.id} />
              </div>
            </div>
            <p className="text-[11px] text-slate-500">What has actually been recorded and checked. Nothing is assumed to exist: an empty row means nobody has recorded it, not that it is missing.</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-xs">
                <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-1 pr-3">Channel</th>
                    <th className="py-1 pr-3">Recorded</th>
                    <th className="py-1 pr-3">Verified</th>
                    <th className="py-1 pr-3">Needs review</th>
                    <th className="py-1 pr-3">Guidance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {d.checklist.map((c) => (
                    <tr key={c.key}>
                      <td className="py-1.5 pr-3 font-semibold text-slate-800">{c.label}</td>
                      <td className="py-1.5 pr-3">{c.recorded || <span className="text-slate-400">not recorded</span>}</td>
                      <td className="py-1.5 pr-3">{c.verified || "—"}</td>
                      <td className="py-1.5 pr-3">{c.needsReview ? <b className="text-amber-700">{c.needsReview}</b> : "—"}</td>
                      <td className="py-1.5 pr-3 text-[11px] text-slate-500">{c.hint}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {d.connectable.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-3 text-[11px] text-slate-600">
                <span>Connected through Instagram settings, not in the register yet:</span>
                {d.connectable.map((c) => (
                  <AddConnected key={c.accountId} siteId={site.id} accountId={c.accountId} label={`${c.platform === "instagram" ? "Instagram" : "Facebook Page"} ${c.name}`} />
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Register ({d.entries.length})</h3>
            <p className="text-[11px] text-slate-500">
              {ORDER.map((b) => `${BUCKET_LABEL[b]} ${d.totals.byBucket[b] ?? 0}`).join(" · ")}
              {d.totals.lookalikes ? ` · possible look-alikes ${d.totals.lookalikes}` : ""}
            </p>
            {ORDER.map((b) => {
              const rows = d.entries.filter((e) => e.bucket === b)
              if (!rows.length) return null
              return (
                <div key={b} className="space-y-1 pt-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{BUCKET_LABEL[b]}</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] text-xs">
                      <tbody className="divide-y divide-slate-100 align-top">
                        {rows.map((e) => (
                          <tr key={e.id}>
                            <td className="py-1.5 pr-3">
                              <Link href={`${base}/geo/sources/presence/${e.id}`} className="font-semibold text-slate-900 underline">
                                {e.displayName}
                              </Link>
                              {e.lookalike && (
                                <span className="ml-2">
                                  <Chip tone="amber">possible look-alike</Chip>
                                </span>
                              )}
                              <div className="text-[11px] text-slate-500">
                                <SafeLink href={e.url}>{e.url ?? e.identityKey}</SafeLink>
                              </div>
                            </td>
                            <td className="py-1.5 pr-3 text-[11px]">
                              {CHANNEL_LABEL[e.channel] ?? e.channel} · {KIND_LABEL[e.kind] ?? e.kind}
                              <div className="text-slate-500">
                                {SOURCE_LABEL[e.sourceType] ?? e.sourceType} · {AFFILIATION_LABEL[e.affiliation] ?? e.affiliation}
                              </div>
                            </td>
                            <td className="py-1.5 pr-3">
                              <Chip tone={STATUS_TONE[e.status] ?? "slate"}>{STATUS_LABEL[e.status] ?? e.status}</Chip>
                            </td>
                            <td className="py-1.5 pr-3 text-[11px] text-slate-500">
                              {DISCLOSURE_LABEL[e.disclosure]} · {LINKS_LABEL[e.linksToSite]}
                            </td>
                            <td className="py-1.5 pr-3 text-[11px] text-slate-500">
                              {e.lastCheck ? `checked ${when(e.lastCheck.checkedAt)} (${e.lastCheck.access})` : "not checked yet"}
                              {e.lastVerifiedAt ? ` · verified ${when(e.lastVerifiedAt)}` : ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
            })}
            {!d.entries.length && <p className="text-[11px] text-slate-500">Nothing recorded yet.</p>}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <details>
              <summary className="cursor-pointer text-xs font-bold text-slate-900">Import from a CSV file</summary>
              <div className="mt-3">
                <CsvImport siteId={site.id} />
              </div>
            </details>
          </section>
        </>
      )}
    </div>
  )
}
