import Link from "next/link"
import { notFound } from "next/navigation"

import { loadTeam } from "@/app/(app)/board/data"
import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { geoExternalProposals } from "../../authority-actions"
import { ConfirmExternal } from "../../authority-controls"
import type { ExternalProposal } from "../../authority-types"
import { Chip } from "../../intel-ui"
import { GeoNav } from "../../ui"
import { SourcesTabs } from "../tabs"

export const dynamic = "force-dynamic"

/**
 * Sprint 5D — the two "tracked only" Sprint 5 groups (independent mentions, marketplaces) split into
 * small proposals for the owner to confirm. A confirmed proposal becomes an ordinary proposed
 * improvement; its steps are recorded there. Nothing here contacts anyone, posts, edits a listing or
 * creates a Board task.
 */

const KIND: Record<ExternalProposal["kind"], [string, "slate" | "emerald" | "amber" | "rose" | "sky" | "violet"]> = {
  official_channels: ["Own channels", "emerald"],
  marketplace: ["Marketplaces", "sky"],
  source: ["Independent source", "violet"],
  social: ["Own content on a platform", "emerald"],
  label_first: ["Label first", "amber"],
  learn: ["Learn from — not a target", "rose"],
}

export default async function OutsideWorkPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const [res, team] = await Promise.all([geoExternalProposals(site.id), loadTeam().catch(() => [])])
  const d = res.data
  const people = team.map((t: { id: string; name: string }) => ({ id: t.id, name: t.name }))

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="sources" />
      <SourcesTabs base={base} active="outside" />
      {res.error && <p className="text-xs text-rose-700">{res.error}</p>}
      {d && (
        <>
          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-[11px] text-slate-600">
            <h3 className="text-xs font-bold text-slate-900">How this works</h3>
            <p>
              {d.open} outside opportunit{d.open === 1 ? "y is" : "ies are"} not yet part of an improvement. They are grouped by the kind of website and the action — not one task each. Confirming a group
              makes one <b>proposed</b> improvement with the channel, who it helps and the signal you expect; approval, steps (contacted, replied, published…) and verification happen on the improvement.
            </p>
            <p>
              A reply or an agreement is not a published result: an improvement is verified only when the published page is in the{" "}
              <Link href={`${base}/geo/sources/presence`} className="underline">
                register
              </Link>{" "}
              and verified there. Sponsored, affiliate and gifted mentions and PranaJiva&apos;s own listings are never counted as independent. No link buying, review requests or paid directories.
            </p>
          </section>
          {d.proposals.map((p) => (
            <section key={p.key} className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone={KIND[p.kind][1]}>{KIND[p.kind][0]}</Chip>
                <h3 className="text-xs font-bold text-slate-900">{p.title}</h3>
              </div>
              <p className="text-[11px] text-slate-700">{p.why}</p>
              <p className="text-[11px] text-slate-500">
                {p.promptKeys.length ? `Questions: ${p.promptKeys.join(", ")}` : "No benchmark question — a check of PranaJiva's own channels"}
                {p.opportunityIds.length ? ` · ${p.opportunityIds.length} opportunit${p.opportunityIds.length === 1 ? "y" : "ies"}` : ""}
                {p.answers.api || p.answers.app ? ` · evidence: ${p.answers.api} API answer${p.answers.api === 1 ? "" : "s"}${p.answers.app ? `, ${p.answers.app} app (separate)` : ""}` : ""}
                {p.hosts.length ? ` · ${p.hosts.join(", ")}` : ""}
              </p>
              {p.kind === "label_first" && (
                <Link href={`${base}/geo/sources/review`} className="text-[11px] font-semibold underline">
                  Label them in the Review list →
                </Link>
              )}
              {p.kind === "learn" && (
                <Link href={`${base}/geo/competitors`} className="text-[11px] font-semibold underline">
                  See what competitors publish →
                </Link>
              )}
              <ConfirmExternal siteId={site.id} base={base} p={p} people={people} />
            </section>
          ))}
          {!d.proposals.length && <p className="text-xs text-slate-500">No outside opportunities are waiting.</p>}
        </>
      )}
    </div>
  )
}
