import Link from "next/link"
import { notFound } from "next/navigation"

import { EmptyRow } from "../../../_components/section"
import { loadCampaign, loadCampaignLog, loadMedia } from "@/lib/pranajiva/instagram"
import { offersForInstagram } from "@/lib/pranajiva/offers-data"

import { gate } from "../../_gate"
import { STEP_LABEL, when } from "../../_format"
import { CampaignForm } from "../campaign-form"
import { CampaignControls } from "../controls"
import { CatchUp } from "./catch-up"

export const dynamic = "force-dynamic"

export default async function EditCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const g = await gate()
  if ("screen" in g) return g.screen
  const { id } = await params
  const [c, media, log, offers] = await Promise.all([loadCampaign(g.account.id, id), loadMedia(g.account.id), loadCampaignLog(id), offersForInstagram()])
  if (!c) notFound()

  const { stats, updatedAt, ...draft } = c
  return (
    <div className="space-y-4 p-6">
      <Link href="/pranajiva/instagram/campaigns" className="text-xs text-slate-500 underline">
        ← Campaigns
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-slate-900">
          {c.name}{" "}
          <span className="font-normal text-slate-400">
            · {stats.matched} matched · {stats.dmSent} DMs · {stats.replies} replies
          </span>
        </h2>
        <CampaignControls id={c.id} name={c.name} status={c.status} />
      </div>
      <CampaignForm key={updatedAt} accountId={g.account.id} initial={draft} media={media} offers={offers} />

      {!c.triggers.some((t) => t.kind === "any_comment") && (
        <CatchUp
          key={`catchup-${updatedAt}`}
          campaignId={c.id}
          active={c.status === "active"}
          hasLateReply={c.lateTemplates.length > 0}
          media={media}
          defaultMediaId={c.mediaIds?.length === 1 ? c.mediaIds[0] : null}
        />
      )}

      <section className="max-w-4xl pt-4">
        <h2 className="text-sm font-bold text-slate-900">Activity</h2>
        <p className="mt-0.5 text-xs text-slate-500">What the automation decided and did for this campaign. Kept 90 days.</p>
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          {log.length === 0 ? (
            <EmptyRow>Nothing yet.</EmptyRow>
          ) : (
            <table className="w-full text-left text-xs">
              <tbody>
                {log.map((l) => (
                  <tr key={l.id} className="border-b border-slate-50 last:border-0">
                    <td className="whitespace-nowrap px-4 py-1.5 text-slate-400">{when(l.at)}</td>
                    <td className="whitespace-nowrap px-4 py-1.5 font-semibold text-slate-800">{STEP_LABEL[l.step] ?? l.step}</td>
                    <td className="whitespace-nowrap px-4 py-1.5 text-slate-600">{l.username ? `@${l.username}` : ""}</td>
                    <td className="px-4 py-1.5 text-slate-500">{l.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  )
}
