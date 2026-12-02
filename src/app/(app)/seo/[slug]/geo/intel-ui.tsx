import Link from "next/link"

import { when } from "../../ui"
import type { ScopeRun } from "./intel-types"

/** Shared pieces of the Stage 3 screens. Server-safe. */

/** Which runs a screen covers, and when (and against what) each was last analysed. */
export function ScopeLine({ runs, base, withFacts }: { runs: ScopeRun[]; base: string; withFacts?: boolean }) {
  if (!runs.length) return <p className="text-xs text-slate-500">No finished run with answers yet.</p>
  return (
    <ul className="flex flex-wrap gap-2 text-[11px]">
      {runs.map((r) => (
        <li key={r.runId} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
          <Link href={`${base}/geo/runs/${r.runId}`} className="font-semibold text-slate-800 underline">
            {r.label}
          </Link>
          <span className="text-slate-500">
            {" "}
            · {r.answers} answers · {when(r.at)}
            {r.model ? ` · ${r.model}` : ""}
          </span>
          {r.analysisId === undefined ? null : r.analysisId ? (
            <span className="text-slate-500">
              {" "}
              · analysed {when(r.analysedAt)} (roster v{r.rosterVersion}
              {withFacts ? `, ${r.snapshotVersion ? `facts v${r.snapshotVersion}` : "no fact snapshot"}` : ""})
              {withFacts && r.factBasis === "retrospective" && (
                <b className="ml-1 rounded bg-amber-100 px-1 text-[10px] text-amber-800" title="The answers are older than the fact snapshot they were checked against">
                  retrospectively reviewed snapshot
                </b>
              )}
            </span>
          ) : (
            <b className="ml-1 text-amber-700">not analysed yet</b>
          )}
        </li>
      ))}
    </ul>
  )
}

export function Chip({ tone, children, title }: { tone: "slate" | "emerald" | "amber" | "rose" | "sky" | "violet"; children: React.ReactNode; title?: string }) {
  const t = {
    slate: "bg-slate-100 text-slate-700 ring-slate-200",
    emerald: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    amber: "bg-amber-50 text-amber-800 ring-amber-200",
    rose: "bg-rose-50 text-rose-800 ring-rose-200",
    sky: "bg-sky-50 text-sky-800 ring-sky-200",
    violet: "bg-violet-50 text-violet-800 ring-violet-200",
  }[tone]
  return (
    <span title={title} className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${t}`}>
      {children}
    </span>
  )
}

/** An answer reference: engine · question, linking to the stored answer. */
export function AnswerLink({ base, requestId, engine, promptKey }: { base: string; requestId: string; engine: string; promptKey: string }) {
  return (
    <Link href={`${base}/geo/answers/${requestId}`} className="whitespace-nowrap underline decoration-slate-300 hover:decoration-slate-700">
      {promptKey} · {engine}
    </Link>
  )
}

/** Only http(s) links become links; they open in a new tab and are never fetched by OPS. */
export function SafeLink({ href, children }: { href: string | null; children: React.ReactNode }) {
  if (!href || !/^https?:\/\//i.test(href)) return <span>{children}</span>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline decoration-slate-300 hover:decoration-slate-700">
      {children}
    </a>
  )
}
