import Link from "next/link"
import { notFound } from "next/navigation"

import { APP_LABEL, geoReady, loadGeoRun } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { CaptureForm, CaptureNoAnswer } from "../../../controls"
import { GeoNav } from "../../../ui"

export const dynamic = "force-dynamic"

/** Capture one answer: the question to ask, word for word, and the form to paste what the app said. */
export default async function GeoCapturePage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ key?: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug, id } = await params
  const { key } = await searchParams
  const site = await loadSite(slug)
  if (!site || !/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const data = await loadGeoRun(site.id, id)
  if (!data || data.run.trigger !== "capture") notFound()
  const prompt = (data.prompts ?? []).find((p) => p.key === String(key ?? "").toUpperCase())
  if (!prompt) notFound()
  const base = `/seo/${site.slug}`
  const app = APP_LABEL[data.config.provider] ?? data.config.provider

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="run" />
      <section className="max-w-4xl space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
        <Link href={`${base}/geo/runs/${id}`} className="text-[11px] font-semibold text-slate-500 underline">
          ← the capture session
        </Link>
        <h2 className="text-sm font-bold text-slate-900">
          Capture from {app}: <span className="font-mono">{prompt.key} v{prompt.version}</span>
        </h2>
        <p>Open a fresh chat in {app} — signed out if you can, no earlier messages — and ask exactly:</p>
        <p className="select-all rounded-lg bg-slate-50 p-3 text-[13px] text-slate-900">{prompt.text}</p>
        <p className="text-[11px] text-slate-500">Nothing else in the message: no mention of {site.name}, no follow-up questions.</p>
      </section>
      <section className="max-w-4xl rounded-xl border border-slate-200 bg-white p-5">
        <CaptureForm siteId={site.id} runId={id} questionKey={prompt.key} base={base} appLabel={app} />
      </section>
      <section className="max-w-4xl space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
        <h3 className="text-xs font-bold text-slate-900">{app} gave no usable answer?</h3>
        <p className="text-[11px] text-slate-500">
          A sign-in wall, an error or a blank is recorded as a coverage gap — it is never counted as {site.name} not being mentioned.
        </p>
        <CaptureNoAnswer siteId={site.id} runId={id} questionKey={prompt.key} />
      </section>
    </div>
  )
}
