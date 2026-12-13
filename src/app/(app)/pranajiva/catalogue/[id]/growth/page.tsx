import Link from "next/link"
import { notFound } from "next/navigation"

import { getCurrentSession } from "@/lib/auth"
import { REVIEW_WINDOWS, STAGE_LABEL, type Stage, type WorkItem } from "@/lib/pranajiva/growth"
import { SectionHeader } from "../../../_components/section"
import { ProductTabs } from "../product-tabs"
import { loadGrowth } from "./load"

/**
 * Product Growth workspace (Sprint 8 Phase F): everything that needs attention on one product, who
 * owns it, what was approved and what changed after release. Read-only: each row opens the record's
 * own editor, which stays its only source of truth.
 */
export const dynamic = "force-dynamic"

const SOURCE_LABEL: Record<WorkItem["source"], string> = {
  catalogue: "Catalogue check",
  visibility: "Search & AI visibility",
  readiness: "To-do list",
  links: "Ingredient links",
  improvement: "Improvements register",
}

const STAGE_TONE: Record<Stage, string> = {
  finding: "border-rose-200 bg-rose-50 text-rose-800",
  assigned: "border-amber-200 bg-amber-50 text-amber-800",
  awaiting_approval: "border-violet-200 bg-violet-50 text-violet-800",
  approved: "border-sky-200 bg-sky-50 text-sky-800",
  published: "border-emerald-200 bg-emerald-50 text-emerald-800",
  reviewed: "border-emerald-300 bg-emerald-100 text-emerald-900",
  deferred: "border-slate-300 bg-slate-100 text-slate-700",
  closed: "border-slate-200 bg-white text-slate-500",
}

const EVIDENCE_NOTE: Record<WorkItem["evidenceState"], string | null> = {
  current: null,
  missing: "Evidence missing",
  stale: "Evidence questionable",
  delayed: "Evidence delayed",
}

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
const istDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })

export default async function GrowthPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getCurrentSession()
  const g = await loadGrowth(id, session?.userId ?? null)
  if (!g) notFound()
  const { product, workspace: w, commerce } = g
  const stages = (Object.keys(STAGE_LABEL) as Stage[]).filter((s) => w.counts[s] > 0)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title={product.title}
        description={`Growth · priority ${product.priority}${g.pilot ? " · pilot product" : ""}`}
        action={
          <Link href="/pranajiva/catalogue" className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            Back to Catalogue
          </Link>
        }
      />
      <ProductTabs productId={product.id} active="growth" />

      <div className="space-y-4 px-6 py-4">
        {product.hold && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <p className="font-bold">Held — page changes are Deferred</p>
            <p className="mt-0.5 leading-snug">{product.hold} Measurement of changes already live keeps running.</p>
          </div>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center gap-2">
            {stages.map((s) => (
              <span key={s} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${STAGE_TONE[s]}`}>
                {STAGE_LABEL[s]}: {w.counts[s]}
              </span>
            ))}
            {w.evidenceGaps > 0 && (
              <span className="rounded-full border border-orange-300 bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-800">
                Evidence missing or delayed: {w.evidenceGaps}
              </span>
            )}
          </div>
          <p className="mt-2 text-[11px] leading-snug text-slate-500">
            Read from the catalogue, Search &amp; AI visibility, the readiness list, ingredient-link approvals and the improvements register. Nothing is
            changed here — open a row to act on it in its own screen. Outcome reviews use the register&apos;s frozen baselines and its {REVIEW_WINDOWS.join(
              "/"
            )}-day comparisons (28 days is the review default).
            {w.unavailable.length > 0 && <b className="text-rose-700"> Could not read: {w.unavailable.join(", ")}.</b>}
          </p>
        </section>

        <section className="space-y-2">
          {w.items.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500">No open work found in any source.</p>}
          {w.items.map((it) => (
            <article key={it.key} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{SOURCE_LABEL[it.source]}</p>
                  <h3 className="text-sm font-semibold text-slate-900">{it.issue}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {EVIDENCE_NOTE[it.evidenceState] && (
                    <span className="rounded-full border border-orange-300 bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-800">{EVIDENCE_NOTE[it.evidenceState]}</span>
                  )}
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STAGE_TONE[it.stage]}`}>{it.status}</span>
                </div>
              </div>
              <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs text-slate-700 sm:grid-cols-[110px_minmax(0,1fr)]">
                <dt className="font-semibold text-slate-500">Evidence</dt>
                <dd>
                  <ul className="list-disc space-y-0.5 pl-4">
                    {it.evidence.map((e, n) => (
                      <li key={n}>{e}</li>
                    ))}
                  </ul>
                </dd>
                <dt className="font-semibold text-slate-500">Owner</dt>
                <dd>{it.owner ?? <span className="text-slate-400">Not assigned</span>}</dd>
                <dt className="font-semibold text-slate-500">Next action</dt>
                <dd>{it.nextAction}</dd>
                {it.outcome && (
                  <>
                    <dt className="font-semibold text-slate-500">Outcome</dt>
                    <dd>{it.outcome}</dd>
                  </>
                )}
                {it.history.length > 0 && (
                  <>
                    <dt className="font-semibold text-slate-500">Approvals</dt>
                    <dd>
                      <ul className="space-y-0.5">
                        {it.history.map((h, n) => (
                          <li key={n}>
                            {h.what} — {h.by}, {istDate(h.at)}
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </>
                )}
              </dl>
              <Link href={it.link} className="mt-2 inline-block text-[11px] font-semibold text-sky-700 hover:underline">
                Open in {SOURCE_LABEL[it.source].toLowerCase()} →
              </Link>
            </article>
          ))}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-bold text-slate-900">Whole-order totals for orders containing this product</h2>
          {!commerce ? (
            <p className="mt-1 text-xs text-rose-700">Business Impact could not be read.</p>
          ) : (
            <>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                {commerce.window.from} to {commerce.window.to} (IST, complete days). {commerce.scope?.note}
              </p>
              <p className="mt-2 text-xs text-slate-700">
                {commerce.total.orders} order{commerce.total.orders === 1 ? "" : "s"} · placed {rupees(commerce.total.placedPaise)} · collected {rupees(commerce.total.collectedPaise)} ·
                refunds {rupees(commerce.total.refundedPaise)} · net {rupees(commerce.total.netPaise)}
                {commerce.total.unknownCollection > 0 && ` · ${commerce.total.unknownCollection} with unknown collection`}
              </p>
              {commerce.bySource.length > 0 && (
                <ul className="mt-1 text-xs text-slate-600">
                  {commerce.bySource.map((s) => (
                    <li key={`${s.cls}:${s.provider ?? ""}`}>
                      {s.label}
                      {s.provider ? ` (${s.provider})` : ""}: {s.orders} · {rupees(s.placedPaise)} placed
                    </li>
                  ))}
                </ul>
              )}
              {commerce.assists.length > 0 && (
                <p className="mt-1 text-[11px] text-slate-500">Assisted (not added to totals): {commerce.assists.map((a) => `${a.label}${a.provider ? ` (${a.provider})` : ""} ${a.orders}`).join(", ")}</p>
              )}
              <Link href={`${g.geoBase}/impact`} className="mt-2 inline-block text-[11px] font-semibold text-sky-700 hover:underline">
                Open Business Impact →
              </Link>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
