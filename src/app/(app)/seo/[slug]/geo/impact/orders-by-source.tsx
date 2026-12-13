import type { AttributionView } from "../../../ga4-types"

/**
 * Orders by source (Sprint 8 Phase E) — from OPS orders, not GA4. Each genuine order is counted once
 * under the visit that placed it; assists are a separate table and never added to the totals.
 * Placed, gross collected, refunds and net collected are four columns, never merged.
 */
const inr = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`

export default function OrdersBySource({ view, error }: { view?: AttributionView; error?: string }) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
      <div>
        <h3 className="text-xs font-bold text-slate-900">Orders by source (OPS)</h3>
        <p className="max-w-3xl text-[11px] text-slate-500">
          {view ? `${view.window.from} to ${view.window.to} (IST). ` : ""}Each genuine order is counted once, under the visit that placed it. Sources are recorded only for visitors who
          accepted analytics; the rest are “Not captured” and still count in every total.
        </p>
      </div>
      {error || !view ? (
        <p className="text-[11px] text-amber-700">Orders by source are unavailable: {error ?? "no answer"}.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[11px] tabular-nums">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="py-1 pr-2 font-semibold">Primary source</th>
                  <th className="py-1 pr-2 text-right font-semibold">Orders</th>
                  <th className="py-1 pr-2 text-right font-semibold">Placed</th>
                  <th className="py-1 pr-2 text-right font-semibold">Gross collected</th>
                  <th className="py-1 pr-2 text-right font-semibold">Refunds</th>
                  <th className="py-1 pr-2 text-right font-semibold">Net collected</th>
                  <th className="py-1 text-right font-semibold">Collection unknown</th>
                </tr>
              </thead>
              <tbody>
                {view.bySource.map((r) => (
                  <tr key={`${r.cls}:${r.provider ?? ""}`} className="border-t border-slate-100">
                    <td className="py-1 pr-2 text-slate-800">
                      {r.label}
                      {r.provider ? <span className="text-slate-500"> · {r.provider}</span> : null}
                    </td>
                    <td className="py-1 pr-2 text-right">{r.orders}</td>
                    <td className="py-1 pr-2 text-right">{inr(r.placedPaise)}</td>
                    <td className="py-1 pr-2 text-right">{inr(r.collectedPaise)}</td>
                    <td className="py-1 pr-2 text-right">{inr(r.refundedPaise)}</td>
                    <td className="py-1 pr-2 text-right font-semibold">{inr(r.netPaise)}</td>
                    <td className="py-1 text-right text-slate-500">{r.unknownCollection || "—"}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-200 font-bold text-slate-900">
                  <td className="py-1 pr-2">All genuine orders</td>
                  <td className="py-1 pr-2 text-right">{view.total.orders}</td>
                  <td className="py-1 pr-2 text-right">{inr(view.total.placedPaise)}</td>
                  <td className="py-1 pr-2 text-right">{inr(view.total.collectedPaise)}</td>
                  <td className="py-1 pr-2 text-right">{inr(view.total.refundedPaise)}</td>
                  <td className="py-1 pr-2 text-right">{inr(view.total.netPaise)}</td>
                  <td className="py-1 text-right">{view.total.unknownCollection || "—"}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div>
            <h4 className="text-[11px] font-bold text-slate-700">Assisted by an earlier visit (not added to the totals above)</h4>
            {view.assists.length ? (
              <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                {view.assists.map((a) => (
                  <li key={`${a.cls}:${a.provider ?? ""}`}>
                    {a.label}
                    {a.provider ? ` · ${a.provider}` : ""}: assisted {a.orders} order{a.orders === 1 ? "" : "s"} ({inr(a.placedPaise)} placed)
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] text-slate-400">None in this period.</p>
            )}
          </div>
          <p className="text-[10px] leading-snug text-slate-500">
            Coverage: {view.coverage.captured} captured · {view.coverage.noConsent} without analytics consent · {view.coverage.consentNoSource} consent but no source sent ·{" "}
            {view.coverage.noRecord} placed before capture · {view.coverage.reconstructed} reconstructed from evidence
            {view.coverage.captureSince ? ` · capture since ${view.coverage.captureSince.slice(0, 10)}` : " · no order captured yet"}. {view.cancelledOrders} cancelled order(s) are left out of
            placed value; {view.excludedTests} test order(s) left out entirely. {view.definitions.unknown}
          </p>
        </>
      )}
    </section>
  )
}
