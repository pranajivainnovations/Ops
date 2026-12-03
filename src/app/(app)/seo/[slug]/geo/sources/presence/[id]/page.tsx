import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../../../ui"
import { AFFILIATION_LABEL, SOURCE_LABEL } from "../../../intel-labels"
import { AnswerLink, Chip, SafeLink } from "../../../intel-ui"
import { geoPresence, geoPresences } from "../../../presence-actions"
import { CheckForm, CorrectForm, EditPresence, StatusForm } from "../../../presence-controls"
import { ACCESS_LABEL, CHANNEL_LABEL, DISCLOSURE_LABEL, FIELD_LABEL, KIND_LABEL, LINKS_LABEL, RESULT_LABEL, RESULT_TONE, STATUS_LABEL, STATUS_TONE } from "../../../presence-labels"
import { GeoNav } from "../../../ui"
import { SourcesTabs } from "../../tabs"

export const dynamic = "force-dynamic"

const OBS_KIND: Record<string, string> = { created: "Recorded", check: "Checked", correction: "Comparison corrected", status: "Status changed", details: "Details edited" }

/** One register entry: what was recorded, how it compares with the approved facts, every check and change (append-only), and AI answers citing it. */
export default async function PresenceDetailPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug, id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const [res, view] = await Promise.all([geoPresence(site.id, id), geoPresences(site.id)])
  const d = res.data
  const p = d?.presence
  const products = view.data?.snapshot?.products ?? []

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="sources" />
      <SourcesTabs base={base} active="presence" />
      <Link href={`${base}/geo/sources/presence`} className="text-[11px] font-semibold underline">
        ← Register
      </Link>
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {d && p && (
        <>
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">{p.displayName}</h2>
              <Chip tone={STATUS_TONE[p.status] ?? "slate"}>{STATUS_LABEL[p.status] ?? p.status}</Chip>
              {p.lookalike && <Chip tone="amber">possible look-alike</Chip>}
            </div>
            <p className="text-[11px]">
              <SafeLink href={p.url}>{p.url ?? p.identityKey}</SafeLink>
            </p>
            <dl className="grid gap-x-6 gap-y-1 text-[11px] sm:grid-cols-2">
              <div><dt className="inline text-slate-500">Channel: </dt><dd className="inline">{CHANNEL_LABEL[p.channel] ?? p.channel} · {KIND_LABEL[p.kind] ?? p.kind}</dd></div>
              <div><dt className="inline text-slate-500">Kind of website: </dt><dd className="inline">{SOURCE_LABEL[p.sourceType] ?? p.sourceType}</dd></div>
              <div><dt className="inline text-slate-500">Belongs to: </dt><dd className="inline">{AFFILIATION_LABEL[p.affiliation] ?? p.affiliation}</dd></div>
              <div><dt className="inline text-slate-500">Disclosure: </dt><dd className="inline">{DISCLOSURE_LABEL[p.disclosure] ?? p.disclosure}</dd></div>
              <div><dt className="inline text-slate-500">Link to our website: </dt><dd className="inline">{LINKS_LABEL[p.linksToSite] ?? p.linksToSite}</dd></div>
              <div><dt className="inline text-slate-500">Identity key: </dt><dd className="inline font-mono">{p.identityKey}</dd></div>
              <div><dt className="inline text-slate-500">First recorded: </dt><dd className="inline">{when(p.firstObservedAt)} by {p.createdBy}</dd></div>
              <div><dt className="inline text-slate-500">Last verified: </dt><dd className="inline">{p.lastVerifiedAt ? when(p.lastVerifiedAt) : "never"}</dd></div>
              {p.publishedOn && <div><dt className="inline text-slate-500">Published on: </dt><dd className="inline">{p.publishedOn}</dd></div>}
              {p.topics.length > 0 && <div><dt className="inline text-slate-500">Topics: </dt><dd className="inline">{p.topics.join(", ")}</dd></div>}
              {p.productIds.length > 0 && <div><dt className="inline text-slate-500">Products: </dt><dd className="inline">{p.productIds.join(", ")}</dd></div>}
            </dl>
            {p.note && <p className="whitespace-pre-wrap text-[11px] text-slate-600">{p.note}</p>}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Compared with the approved facts</h3>
            {d.comparison.length ? (
              <table className="w-full text-xs">
                <thead className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-1 pr-3">Field</th>
                    <th className="py-1 pr-3">Seen there</th>
                    <th className="py-1 pr-3">Approved</th>
                    <th className="py-1 pr-3">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 align-top">
                  {d.comparison.map((c) => (
                    <tr key={c.field}>
                      <td className="py-1.5 pr-3 font-semibold">{FIELD_LABEL[c.field] ?? c.field}</td>
                      <td className="py-1.5 pr-3 whitespace-pre-wrap">{c.observed}</td>
                      <td className="py-1.5 pr-3 text-slate-600">{c.approved ?? "—"}</td>
                      <td className="py-1.5 pr-3">
                        <Chip tone={RESULT_TONE[c.result] ?? "slate"}>{RESULT_LABEL[c.result] ?? c.result}</Chip>
                        {c.note && <div className="mt-1 text-[11px] text-slate-500">{c.note}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-[11px] text-slate-500">No check recorded yet. Record what you saw below.</p>
            )}
            <CorrectForm siteId={site.id} presenceId={p.id} comparison={d.comparison} />
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Record a check</h3>
            <p className="text-[11px] text-slate-500">Open the page yourself and record what you saw. OPS does not fetch it.</p>
            <CheckForm siteId={site.id} presence={p} products={products} />
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-xs font-bold text-slate-900">Status</h3>
              <StatusForm siteId={site.id} presence={p} />
            </div>
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-xs font-bold text-slate-900">Edit details</h3>
              <EditPresence siteId={site.id} presence={p} />
            </div>
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">AI answers citing this address</h3>
            {d.aiCitations.length ? (
              <p className="text-[11px] text-slate-600">
                {d.aiCitations.map((a, i) => (
                  <span key={`${a.requestId}-${a.kind}`}>
                    {i ? ", " : ""}
                    <AnswerLink base={base} requestId={a.requestId} engine={a.engine} promptKey={a.promptKey} /> <span className="text-slate-500">({a.window})</span>
                  </span>
                ))}
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">None in the stored answers.</p>
            )}
          </section>

          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">History ({d.observations.length})</h3>
            <p className="text-[11px] text-slate-500">Kept permanently; nothing here can be edited or deleted.</p>
            <ol className="space-y-2 text-[11px] text-slate-700">
              {d.observations.map((o) => (
                <li key={o.id} className="border-l-2 border-slate-200 pl-3">
                  <b>{OBS_KIND[o.kind] ?? o.kind}</b> · {when(o.at)} · {o.by}
                  {o.access && ` · ${ACCESS_LABEL[o.access] ?? o.access}`}
                  {o.statusAfter && o.statusBefore !== o.statusAfter && ` · ${STATUS_LABEL[o.statusBefore ?? ""] ?? o.statusBefore ?? "—"} → ${STATUS_LABEL[o.statusAfter] ?? o.statusAfter}`}
                  {o.factSnapshotVersion != null && ` · facts v${o.factSnapshotVersion}`}
                  {o.evidenceUrl && (
                    <div>
                      Evidence: <SafeLink href={o.evidenceUrl}>{o.evidenceUrl}</SafeLink>
                    </div>
                  )}
                  {o.excerpt && <div className="whitespace-pre-wrap text-slate-500">“{o.excerpt}”</div>}
                  {o.comparison.length > 0 && (
                    <div className="text-slate-500">
                      {o.comparison.map((c) => `${FIELD_LABEL[c.field ?? ""] ?? c.field}: ${RESULT_LABEL[c.result ?? ""] ?? c.result}`).join(" · ")}
                    </div>
                  )}
                  {o.changes && (
                    <div className="text-slate-500">
                      {Object.entries(o.changes)
                        .map(([k, v]) => `${k}: ${String(v.from ?? "—")} → ${String(v.to ?? "—")}`)
                        .join(" · ")}
                    </div>
                  )}
                  {o.note && <div className="whitespace-pre-wrap">{o.note}</div>}
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  )
}
