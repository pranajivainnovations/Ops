import Link from "next/link"
import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { Chip, SafeLink } from "../intel-ui"
import { geoTrends, geoValidation, geoValidationSets } from "../measure-actions"
import { AddMissed, CloseValidation, CreateValidation, LabelItem } from "../measure-controls"
import type { Rate } from "../measure-types"
import { GeoNav } from "../ui"

export const dynamic = "force-dynamic"

/**
 * Independent accuracy check (Sprint 3B). rules-v2 was tuned on the two baselines, so its accuracy
 * there is in-sample. Here a person labels what the frozen rules found in FRESH weekly answers — every
 * name, every page target, and any brand they missed — and the precision, recall and page accuracy
 * come from those labels. Closing a check freezes it as the holdout for the next rules version.
 */

const pct = (r: Rate) => (r.den ? `${r.num}/${r.den} (${r.pct}%)` : "N/A")

export default async function GeoAccuracyPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ set?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const { set } = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const [sets, trends, detail] = await Promise.all([geoValidationSets(site.id), geoTrends(site.id), set ? geoValidation(site.id, set) : Promise.resolve(null)])
  const weekly = (trends.data?.engines ?? []).flatMap((e) => e.observations.filter((o) => o.purpose === "weekly").map((o) => ({ id: o.runId, label: `${e.provider} · week of ${o.window} · ${o.metrics.usable} answers` })))
  const d = detail?.data
  const closed = Boolean(d?.closedAt)

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="accuracy" />
      <section className="space-y-1 rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
        <h2 className="text-sm font-bold text-slate-900">Independent accuracy check</h2>
        <p>
          The rules are measured on weekly answers they have never seen. Label every name and page target below, and add any brand the rules missed. Nothing here changes an
          answer, and an unverified name is not called fictional — only whether the rules read the answer correctly.
        </p>
      </section>

      {!set && (
        <>
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Start a check</h3>
            <CreateValidation siteId={site.id} base={base} runs={weekly} />
          </section>
          {sets.sets && sets.sets.length > 0 && (
            <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs">
              <h3 className="text-xs font-bold text-slate-900">Checks</h3>
              <ul className="space-y-1">
                {sets.sets.map((x) => (
                  <li key={x.id}>
                    <Link href={`${base}/geo/accuracy?set=${x.id}`} className="underline">
                      {x.name}
                    </Link>{" "}
                    <span className="text-slate-500">
                      · {x.extractor} · {x.items} items · {x.closedAt ? "closed" : "open"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {detail?.error && <p className="text-xs text-rose-700">{detail.error}</p>}
      {d && (
        <>
          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs font-bold text-slate-900">{d.name}</h3>
              {closed ? <Chip tone="slate">Closed — frozen holdout</Chip> : <Chip tone="sky">Open</Chip>}
              <Link href={`${base}/geo/accuracy`} className="text-slate-500 underline">
                all checks
              </Link>
            </div>
            <p className="tabular-nums">
              Precision <b>{pct(d.summary.precision)}</b> · recall <b>{pct(d.summary.recall)}</b> · page targets <b>{pct(d.summary.pageAccuracy)}</b> · rules {d.summary.extractor} /{" "}
              {d.summary.generator}
            </p>
            <p className="text-slate-500">
              Names: {Object.entries(d.summary.mentions).map(([k, v]) => `${k.replace("_", " ")} ${v}`).join(", ")}. Pages:{" "}
              {Object.entries(d.summary.pages).map(([k, v]) => `${k.replace("_", " ")} ${v}`).join(", ")}. Still to label: {d.unlabelled.mentions} name(s), {d.unlabelled.pages}{" "}
              page target(s).
            </p>
            {!closed && <CloseValidation siteId={site.id} setId={d.id} />}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Names found, answer by answer</h3>
            <ul className="divide-y divide-slate-100">
              {d.items
                .filter((i) => i.kind === "answer")
                .map((a) => (
                  <li key={a.key} className="space-y-2 py-3 text-xs">
                    <p>
                      <Link href={`${base}/geo/answers/${a.requestId}`} className="font-semibold underline">
                        {a.promptKey} · {a.provider}
                      </Link>{" "}
                      <span className="text-slate-500">{a.question}</span>
                    </p>
                    <ul className="space-y-1.5 pl-3">
                      {d.items
                        .filter((m) => m.kind === "mention" && m.requestId === a.requestId)
                        .map((m) => (
                          <li key={m.key} className="space-y-1">
                            <p>
                              <b>{m.name}</b> <span className="text-slate-500">({m.entityType})</span> {m.quote && <span className="text-slate-500">— “{m.quote}”</span>}
                            </p>
                            <LabelItem siteId={site.id} setId={d.id} itemKey={m.key} kind="mention" current={m.label?.verdict ?? null} disabled={closed} />
                          </li>
                        ))}
                    </ul>
                    {d.missed.filter((x) => x.key.startsWith(`miss:${a.requestId}:`)).length > 0 && (
                      <p className="pl-3 text-slate-600">Missed: {d.missed.filter((x) => x.key.startsWith(`miss:${a.requestId}:`)).map((x) => x.name).join(", ")}</p>
                    )}
                    <div className="pl-3">
                      <AddMissed siteId={site.id} setId={d.id} itemKey={a.key} disabled={closed} />
                    </div>
                  </li>
                ))}
            </ul>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-xs font-bold text-slate-900">Page targets</h3>
            <ul className="divide-y divide-slate-100">
              {d.items
                .filter((i) => i.kind === "page")
                .map((p) => (
                  <li key={p.key} className="space-y-1 py-2 text-xs">
                    <p>
                      <b>{p.promptKey}</b> <span className="text-slate-500">{p.question}</span> →{" "}
                      {p.target ? (
                        <>
                          <SafeLink href={p.target}>{p.target}</SafeLink> <span className="text-slate-500">({Math.round((p.confidence ?? 0) * 100)}%)</span>
                        </>
                      ) : (
                        <span className="text-slate-500">no confident page (a new page would be proposed)</span>
                      )}
                    </p>
                    <LabelItem siteId={site.id} setId={d.id} itemKey={p.key} kind="page" current={p.label?.verdict ?? null} disabled={closed} />
                  </li>
                ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}
