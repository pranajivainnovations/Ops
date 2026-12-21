import { SectionHeader } from "../../pranajiva/_components/section"
import { consentWording, permissionCounts } from "@/lib/customers/intel-data"
import { BRAND_LABEL, CHANNEL_LABEL } from "@/lib/customers/intel"
import { CustomerTabs, Panel, Table } from "../parts"
import { approveWordingAction } from "./actions"

export const dynamic = "force-dynamic"

const SCOPE = { brand: "Offers from this brand", cross_brand: "Offers from the sister brand" } as const
const STATUS = {
  draft: "bg-amber-50 text-amber-800 ring-amber-200",
  approved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  retired: "bg-slate-100 text-slate-500 ring-slate-200",
} as const
const channel = (c: string) => (c === "unspecified" ? "Not stated (earlier sample form)" : (CHANNEL_LABEL as Record<string, string>)[c] ?? c)

export default async function PermissionsPage() {
  const [wording, counts] = await Promise.all([consentWording(), permissionCounts()])

  return (
    <div className="flex min-h-full flex-col">
      <SectionHeader
        title="Customers · Marketing permission"
        description="What customers have said yes or no to, per brand and channel, and the exact words they were shown. Nothing is sent from here, and no message goes out automatically."
      />
      <CustomerTabs active="permissions" />
      <div className="space-y-5 p-6">
        {wording === null ? (
          <Panel title="Not set up yet">
            <p className="text-sm text-slate-600">The permission records arrive with the next backend release. Until then this screen has nothing to show.</p>
          </Panel>
        ) : (
          <Panel
            title="Wording customers see"
            note="The tick boxes appear on the website only after a brand's wording is approved here. Approved words are never edited: a change becomes a new version, so every yes keeps the exact words it was given to."
          >
            <div className="grid gap-4 lg:grid-cols-2">
              {wording.map((w) => (
                <article key={w.version} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                  <header className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {BRAND_LABEL[w.brand]} · {SCOPE[w.scope]}
                    </p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${STATUS[w.status]}`}>
                      {w.status === "draft" ? "Draft, not shown" : w.status === "approved" ? "Approved, live" : "Retired"}
                    </span>
                  </header>
                  <p className="text-sm leading-relaxed text-slate-800">{w.en}</p>
                  <p lang="hi" className="text-sm leading-relaxed text-slate-800">
                    {w.hi}
                  </p>
                  <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      Version {w.version}
                      {w.approvedBy ? ` · approved by ${w.approvedBy} on ${new Date(w.approvedAt!).toLocaleDateString("en-IN")}` : ""}
                    </span>
                    {w.status === "draft" && (
                      <form action={approveWordingAction}>
                        <input type="hidden" name="version" value={w.version} />
                        <button className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700">Approve and show on the website</button>
                      </form>
                    )}
                  </footer>
                </article>
              ))}
            </div>
          </Panel>
        )}

        {counts && (
          <Panel
            title="Current permissions"
            note="Each customer's latest choice. Permissions carried over from before were kept within what the customer actually agreed to: an email sign-up counts for email only, a notification sign-up for notifications only."
          >
            <Table
              head={["Brand", "Kind", "Channel", "Yes", "Withdrawn"]}
              empty="No permissions on record yet."
              rows={counts.map((r) => [BRAND_LABEL[r.brand], SCOPE[r.scope as keyof typeof SCOPE] ?? r.scope, channel(r.channel), r.allowed, r.withdrawn])}
            />
          </Panel>
        )}
      </div>
    </div>
  )
}
