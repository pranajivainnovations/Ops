import Link from "next/link"

import { EmptyRow } from "../../_components/section"
import { loadCampaigns } from "@/lib/pranajiva/instagram"

import { gate } from "../_gate"
import { describeActions, describeTriggers } from "../_format"
import { CampaignControls } from "./controls"

export const dynamic = "force-dynamic"

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ archived?: string }> }) {
  const g = await gate()
  if ("screen" in g) return g.screen
  const showArchived = (await searchParams).archived === "1"
  const campaigns = await loadCampaigns(g.account.id, showArchived)

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-xs text-slate-500">
          A comment triggers at most one campaign: keyword campaigns are checked first (instantly), then intent and
          any-comment campaigns after the AI has read the comment. Lower priority numbers win ties.
        </p>
        <div className="flex items-center gap-3">
          <Link href={`/pranajiva/instagram/campaigns${showArchived ? "" : "?archived=1"}`} className="text-xs text-slate-500 underline">
            {showArchived ? "Hide archived" : "Show archived"}
          </Link>
          <Link
            href="/pranajiva/instagram/campaigns/new"
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
          >
            New campaign
          </Link>
        </div>
      </div>

      {campaigns.length === 0 ? (
        <EmptyRow>No campaigns yet. “New campaign” opens one prefilled for the 2027 Aahar Calendar.</EmptyRow>
      ) : (
        <div className="space-y-3">
          {campaigns.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/pranajiva/instagram/campaigns/${c.id}`} className="text-sm font-bold text-slate-900 hover:underline">
                      {c.name}
                    </Link>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        c.status === "active"
                          ? "bg-emerald-100 text-emerald-800"
                          : c.status === "archived"
                          ? "bg-slate-200 text-slate-500"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {c.status === "active" ? "Live" : c.status === "archived" ? "Archived" : "Paused"}
                    </span>
                    <span className="text-[11px] text-slate-400">priority {c.priority}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {describeTriggers(c.triggers)}
                    {" · "}
                    {c.mediaIds?.length ? `${c.mediaIds.length} selected post(s)` : "every post"}
                    {" · "}
                    {describeActions(c)}
                  </p>
                </div>
                <CampaignControls id={c.id} name={c.name} status={c.status} />
              </div>
              <div className="grid grid-cols-3 gap-px border-t border-slate-100 bg-slate-100 text-center sm:grid-cols-6">
                {[
                  ["Matched", c.stats.matched],
                  ["Last 7 days", c.stats.matched7],
                  ["DMs sent", c.stats.dmSent],
                  ["Replies", c.stats.replies],
                  ["Queued", c.stats.dmPending],
                  ["Failed", c.stats.dmFailed],
                ].map(([k, v]) => (
                  <div key={k as string} className="bg-white px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">{k}</p>
                    <p className="text-sm font-bold tabular-nums text-slate-900">{v}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
