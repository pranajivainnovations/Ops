import Link from "next/link"
import { ist } from "@/lib/ist"
import { highDiscountWarnBps, listCampaigns, offersReady, shownStatus } from "@/lib/pranajiva/offers-data"
import { getSwitches, myPermissions } from "@/lib/pranajiva/stock-data"
import { getCurrentSession } from "@/lib/auth"
import { SectionHeader } from "../_components/section"
import { CreateCampaign, WarningLevel } from "./create"

export const dynamic = "force-dynamic"

const TONE: Record<string, string> = {
  live: "bg-emerald-100 text-emerald-800",
  scheduled: "bg-sky-100 text-sky-800",
  paused: "bg-amber-100 text-amber-800",
  draft: "bg-slate-100 text-slate-700",
  expired: "bg-slate-100 text-slate-500",
  ended: "bg-slate-100 text-slate-500",
}

/** Promotions & Offers: gifts, money off, set prices, bundles, free delivery and tiers. Drafts are safe; only publishing makes one live. */
export default async function OffersPage() {
  if (!(await offersReady())) {
    return (
      <Shell>
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          The offers tables are not set up on this server yet. Apply the OffersAndStock migration.
        </p>
      </Shell>
    )
  }
  const session = await getCurrentSession()
  const [campaigns, switches, warnBps, perms] = await Promise.all([listCampaigns(), getSwitches(), highDiscountWarnBps(), myPermissions(session?.email ?? "")])
  const hasUbtan = campaigns.some((c) => c.ref === "ubtan-free-refill")

  return (
    <Shell>
      {!switches.offers && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-700">
          Offers are switched <strong>off</strong>: nothing applies on the website, even if published. The switch is on the{" "}
          <Link href="/pranajiva/stock" className="underline">
            Stock page
          </Link>
          .
        </p>
      )}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <CreateCampaign showTemplate={!hasUbtan} />
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        {campaigns.length === 0 ? (
          <p className="text-xs text-slate-500">No campaigns yet.</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[11px] text-slate-400">
                <th className="py-1 text-left font-normal">Campaign</th>
                <th className="py-1 text-left font-normal">Status</th>
                <th className="py-1 text-left font-normal">Runs</th>
                <th className="py-1 text-left font-normal">Last change</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => {
                const st = shownStatus(c)
                return (
                  <tr key={c.id} className="border-t border-slate-100">
                    <td className="py-2 pr-2">
                      <Link href={`/pranajiva/offers/${c.id}`} className="font-semibold text-slate-900 hover:underline">
                        {c.name}
                      </Link>
                      <span className="block text-[11px] text-slate-400">
                        {c.access === "code" ? "code or link only" : `/offers/${c.ref}`}
                        {c.merchantPromotion ? " · Google" : ""}
                      </span>
                    </td>
                    <td className="py-2 pr-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE[st] ?? TONE.draft}`}>{st}</span>
                      {c.liveVersion !== null && <span className="ml-1 text-[11px] text-slate-400">v{c.liveVersion}</span>}
                    </td>
                    <td className="py-2 pr-2 text-slate-600">
                      {c.startsAt ? ist(c.startsAt) : "now"} → {c.endsAt ? ist(c.endsAt) : "no end date"}
                    </td>
                    <td className="py-2 text-slate-500">
                      {ist(c.updatedAt)}
                      {c.updatedBy ? ` · ${c.updatedBy}` : ""}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <WarningLevel percent={warnBps / 100} canEdit={perms.has("offers.publish")} />
      </section>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title="Offers"
        description="Free gifts, money off, set prices, bundles, free delivery and tiers — applied automatically. Build and test as a draft; publishing needs permission."
      />
      <div className="space-y-4 px-6 py-4">{children}</div>
    </div>
  )
}
