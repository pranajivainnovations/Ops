import Link from "next/link"
import { notFound } from "next/navigation"
import { getCurrentSession } from "@/lib/auth"
import { ist } from "@/lib/ist"
import { campaignEvents, getCampaign, loadPickers, offersReady, shareLink, shownStatus } from "@/lib/pranajiva/offers-data"
import { myPermissions } from "@/lib/pranajiva/stock-data"
import { SectionHeader } from "../../_components/section"
import { CampaignEditor } from "./editor"

export const dynamic = "force-dynamic"

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!(await offersReady())) notFound()
  const c = await getCampaign(id)
  if (!c) notFound()
  const session = await getCurrentSession()
  const [pickers, events, perms] = await Promise.all([loadPickers(), campaignEvents(c.id), myPermissions(session?.email ?? "")])
  const link = shareLink(c)
  const st = shownStatus(c)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader title={c.name} description={`Offer · ${st}${c.liveVersion ? ` · live rules v${c.liveVersion}` : ""} · /offers/${c.ref}`} />
      <div className="space-y-4 px-6 py-4">
        <p className="text-xs">
          <Link href="/pranajiva/offers" className="text-slate-600 hover:underline">
            ← All offers
          </Link>
        </p>

        {c.access === "code" ? (
          <section className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
            <h2 className="text-sm font-semibold text-slate-900">Share links</h2>
            <p className="mt-1 text-[11px] text-slate-500">
              This offer works only with one of its codes. Each code has its own link (in “Codes &amp; links” below), which puts the code in
              the visitor’s bag and opens the product. The offer is not listed on the website and its page is never indexed.
            </p>
          </section>
        ) : (
        <section className="rounded-xl border border-slate-200 bg-white p-4 text-xs">
          <h2 className="text-sm font-semibold text-slate-900">Share link</h2>
          <p className="mt-1 break-all font-mono text-[11px] text-slate-700">{link}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            Orders that arrive through it are counted under “Orders from the campaign link”. While a draft (or with Offers switched
            off) the link shows “not found”; once published, a start date in the future shows “not started yet”, and after it ends
            it says the offer has ended — a shared link never breaks.
          </p>
        </section>
        )}

        <CampaignEditor
          c={{
            id: c.id,
            ref: c.ref,
            status: c.status,
            liveVersion: c.liveVersion,
            draftDiffers: c.liveRules !== null && JSON.stringify(c.liveRules) !== JSON.stringify(c.draftRules),
            rules: c.draftRules,
            settings: {
              name: c.name,
              title: c.title,
              description: c.description,
              terms: c.terms,
              startsAt: c.startsAt,
              endsAt: c.endsAt,
              priority: c.priority,
              combinable: c.combinable,
              requireSignIn: c.requireSignIn,
              prepaidOnly: c.prepaidOnly,
              totalLimit: c.totalLimit,
              perCustomerLimit: c.perCustomerLimit,
              giftAllocation: c.giftAllocation,
              showHome: c.showHome,
              showListing: c.showListing,
              showProduct: c.showProduct,
              showCart: c.showCart,
              showLanding: c.showLanding,
              utmCampaign: c.utmCampaign,
              estShippingPaise: c.estShippingPaise,
              discountBudgetPaise: c.discountBudgetPaise,
              seoIndexable: c.seoIndexable,
              access: c.access,
              merchantPromotion: c.merchantPromotion,
            },
          }}
          pickers={pickers}
          canPublish={perms.has("offers.publish")}
          canOverride={perms.has("offers.margin_override")}
        />

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">History</h2>
          {c.marginOverrideNote && (
            <p className="mt-1 text-[11px] text-rose-700">
              Published past a negative margin by {c.marginOverrideBy}: “{c.marginOverrideNote}”
            </p>
          )}
          <ul className="mt-2 divide-y divide-slate-100 text-xs">
            {events.map((e, i) => (
              <li key={i} className="flex flex-wrap gap-2 py-1.5">
                <span className="w-36 text-slate-500">{ist(e.at)}</span>
                <span className="font-semibold text-slate-800">{e.event}</span>
                <span className="text-slate-500">{e.detail}</span>
                <span className="ml-auto text-slate-400">{e.actor}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
