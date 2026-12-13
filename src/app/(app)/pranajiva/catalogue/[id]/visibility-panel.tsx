import Link from "next/link"

import { formatIst } from "@/lib/pranajiva/readiness"
import { proposalText, type Cell, type Signal, type SignalStatus, type VisibilityEvidence } from "@/lib/pranajiva/visibility"

/**
 * Search & AI visibility — read-only (Sprint 8 Phase D). Where this product can be found, what
 * evidence says so, and what needs attention. Page-level signals have one cell; offer-level signals
 * (the feed and Merchant Center) have one cell per size, side by side.
 *
 * Nothing here writes. The GEO proposal shows the planned cost only; the run itself is started (or
 * not) on the GEO runs screen, behind its own confirm step and budget caps.
 */

const CHIP: Record<SignalStatus, { label: string; cls: string }> = {
  ok: { label: "OK", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  attention: { label: "Needs attention", cls: "bg-amber-50 text-amber-900 ring-amber-200" },
  unknown: { label: "Unknown", cls: "bg-sky-50 text-sky-800 ring-sky-200" },
  not_connected: { label: "Not connected", cls: "bg-slate-100 text-slate-600 ring-slate-200" },
}

function CellView({ cell, offerLabel }: { cell: Cell; offerLabel?: string }) {
  const chip = CHIP[cell.status]
  return (
    <div className="min-w-0 space-y-1">
      {offerLabel && <p className="font-mono text-[10px] text-slate-500">{offerLabel}</p>}
      <p className="flex flex-wrap items-center gap-1.5">
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${chip.cls}`}>{chip.label}</span>
        <span className="text-[11px] font-semibold text-slate-800">{cell.headline}</span>
      </p>
      {cell.evidence.length > 0 && (
        <ul className="space-y-0.5">
          {cell.evidence.map((e, i) => (
            <li key={i} className="text-[11px] leading-snug text-slate-600">
              {e}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[10px] text-slate-400">
        {cell.source} · {cell.checkedAt ? `checked ${formatIst(cell.checkedAt)}` : "never checked"}
      </p>
    </div>
  )
}

function SignalRow({ signal, offers }: { signal: Signal; offers: VisibilityEvidence["offers"] }) {
  return (
    <li className="border-t border-slate-100 py-3 first:border-t-0 first:pt-0">
      <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-700">{signal.label}</h3>
      {signal.caveat && <p className="text-[10px] italic text-slate-400">{signal.caveat}</p>}
      <div className={`mt-1.5 grid gap-3 ${signal.scope === "offer" && offers.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {signal.cells.map((c, i) => {
          const o = offers.find((x) => x.sku === c.offer)
          return <CellView key={c.offer ?? i} cell={c} offerLabel={o ? `${o.title} · ${o.sku}` : undefined} />
        })}
      </div>
    </li>
  )
}

export default function VisibilityPanel({
  signals,
  gaps,
  proposal,
  offers,
  pageUrl,
  siteSlug,
}: {
  signals: Signal[]
  gaps: string[]
  proposal: VisibilityEvidence["proposal"]
  offers: VisibilityEvidence["offers"]
  pageUrl: string
  siteSlug: string
}) {
  const geo = signals.find((s) => s.key === "geo")?.cells[0]
  const showProposal = proposal && geo && geo.status !== "ok"
  return (
    <section id="visibility" className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-bold text-slate-900">Search &amp; AI visibility</h2>
      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
        Read-only. Each signal proves one thing; Unknown means the evidence is missing or stale, never a pass. Page:{" "}
        <span className="font-mono">{pageUrl}</span>
      </p>

      <ul className="mt-3">
        {signals.map((s) => (
          <SignalRow key={s.key} signal={s} offers={offers} />
        ))}
      </ul>

      {showProposal && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-[11px] font-bold text-slate-700">Proposed benchmark — for review, not started</p>
          {"error" in proposal ? (
            <p className="text-[11px] text-slate-600">Cost preview unavailable: {proposal.error}</p>
          ) : (
            <>
              <p className="text-[11px] leading-snug text-slate-600">{proposalText(proposal)}</p>
              {proposal.blockers.length > 0 && (
                <ul className="mt-1 list-disc pl-4 text-[11px] text-amber-900">
                  {proposal.blockers.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              )}
              <p className="mt-1 text-[10px] text-slate-500">
                Paid run. Nothing is spent from this page — review and start it on{" "}
                <Link href={`/seo/${siteSlug}/geo/runs`} className="underline underline-offset-2">
                  Search & AI → AI answers
                </Link>
                , where the confirm step and the monthly and per-run caps apply.
              </p>
            </>
          )}
        </div>
      )}

      {gaps.length > 0 && (
        <div className="mt-3">
          <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Missing data sources</h3>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {gaps.map((g, i) => (
              <li key={i} className="text-[11px] leading-snug text-slate-600">
                {g}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
