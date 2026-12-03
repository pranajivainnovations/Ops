import { notFound } from "next/navigation"

import { geoReady } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { PresenceForm } from "../../../presence-controls"
import { GeoNav } from "../../../ui"
import { SourcesTabs } from "../../tabs"

export const dynamic = "force-dynamic"

/** Record an external account, listing, page or mention. Nothing is fetched or changed outside OPS. */
export default async function NewPresencePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ url?: string; channel?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug } = await params
  const { url, channel } = await searchParams
  const site = await loadSite(slug)
  if (!site) notFound()
  const base = `/seo/${site.slug}`
  const initial: Record<string, string> = {}
  if (url && /^https?:\/\//i.test(url) && url.length < 2000) initial.url = url
  if (channel && /^[a-z_]{1,20}$/.test(channel)) initial.channel = channel
  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="sources" />
      <SourcesTabs base={base} active="presence" />
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-bold text-slate-900">Record a presence or mention</h2>
        <PresenceForm siteId={site.id} base={base} initial={initial} />
      </section>
    </div>
  )
}
