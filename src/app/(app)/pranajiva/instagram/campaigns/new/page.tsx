import Link from "next/link"

import { loadCampaigns, loadMedia } from "@/lib/pranajiva/instagram"
import { offersForInstagram } from "@/lib/pranajiva/offers-data"

import { gate } from "../../_gate"
import { CampaignForm } from "../campaign-form"
import { BLANK, CALENDAR_DEFAULTS } from "../defaults"

export const dynamic = "force-dynamic"

export default async function NewCampaignPage() {
  const g = await gate()
  if ("screen" in g) return g.screen
  const [existing, media, offers] = await Promise.all([loadCampaigns(g.account.id, true), loadMedia(g.account.id), offersForInstagram()])

  return (
    <div className="space-y-4 p-6">
      <Link href="/pranajiva/instagram/campaigns" className="text-xs text-slate-500 underline">
        ← Campaigns
      </Link>
      <h2 className="text-sm font-bold text-slate-900">New campaign</h2>
      <CampaignForm accountId={g.account.id} initial={existing.length ? BLANK : CALENDAR_DEFAULTS} media={media} offers={offers} />
    </div>
  )
}
