import Link from "next/link"
import { notFound } from "next/navigation"

import { APP_LABEL, geoReady, loadGeoAnswer, loadOpsPeople, type GeoCitation } from "@/lib/geo"
import { loadSite, monitorReady } from "@/lib/seo/monitor"

import { when } from "../../../../ui"
import { AddScreenshots, BrandReview, VoidCapture } from "../../controls"
import { BrandVerdict, GeoNav, StateChip, Yes, usd } from "../../ui"

export const dynamic = "force-dynamic"

/**
 * One answer exactly as the engine gave it. The text is shown as plain text (React escapes it —
 * an answer is data, never markup), with the brand mention highlighted. Links are shown only for
 * http(s) URLs, open in a new tab, and are never fetched by OPS.
 */

const safeHref = (u: string) => (/^https?:\/\//i.test(u) ? u : null)

function Cite({ c }: { c: GeoCitation }) {
  const href = safeHref(c.rawUrl)
  return (
    <li className="flex flex-wrap items-baseline gap-2 text-[11px]">
      {c.owned && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">own site</span>}
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-mono text-slate-700 underline">
          {c.url.replace(/^https:\/\//, "")}
        </a>
      ) : (
        <span className="break-all font-mono text-slate-700">{c.url}</span>
      )}
      {c.title && <span className="text-slate-500">— {c.title}</span>}
    </li>
  )
}

export default async function GeoAnswerPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  if (!(await monitorReady()) || !(await geoReady())) notFound()
  const { slug, id } = await params
  const site = await loadSite(slug)
  if (!site || !/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const a = await loadGeoAnswer(site.id, id)
  if (!a) notFound()
  const people = await loadOpsPeople([...a.corrections.map((c) => c.actor), a.observer, ...a.attachments.map((x) => x.uploadedBy)])
  const app = a.mode === "app" ? (APP_LABEL[a.provider] ?? a.provider) : null
  const base = `/seo/${site.slug}`
  const inline = a.citations.filter((c) => c.kind === "inline")
  const sources = a.citations.filter((c) => c.kind === "source")
  const links = a.citations.filter((c) => c.kind === "text_link")
  const text = a.answer ?? ""
  const m = a.brandMatch && text.normalize("NFKC") === text ? a.brandMatch : null

  return (
    <div className="space-y-6 p-6">
      <GeoNav base={base} active="answer" />

      <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
        <p>
          <Link href={`${base}/geo/runs/${a.runId}`} className="text-[11px] font-semibold text-slate-500 underline">
            ← the run
          </Link>
        </p>
        <h2 className="text-sm font-bold text-slate-900">
          <span className="font-mono">
            {a.key} v{a.version}
            {a.replicate > 1 ? ` #${a.replicate}` : ""}
          </span>{" "}
          — “{a.text}”
        </h2>
        <p className="flex flex-wrap items-center gap-2">
          <StateChip state={a.state} /> {a.branded ? "Branded question" : "Non-branded question"} · {app ? `${app} app, captured by hand · model shown: ${a.model}` : `${a.provider} · asked ${a.model}`}
          {a.actualModel && a.actualModel !== a.model ? ` (answered by ${a.actualModel})` : ""} · {when(a.finishedAt ?? a.startedAt)}
        </p>
        <p>
          Searched the web: <Yes value={a.searchObserved} /> ({app ? "as seen in the app" : a.searchMode === "required" ? "required" : "engine decided"}) · Brand:{" "}
          <BrandVerdict entity={a.brandEntity} keyword={a.brandMentioned} /> · Own site cited inline:{" "}
          <Yes value={a.brandMentioned == null ? null : inline.some((c) => c.owned)} />
        </p>
        <p className="tabular-nums">
          {app ? "Captured by hand — no API call, no cost" : <>Cost: {a.actualCost != null ? usd(a.actualCost) : `held ${usd(a.reservedCost)} (not settled)`}</>}
          {a.usage && typeof a.usage === "object" && "inputTokens" in a.usage
            ? ` · ${a.usage.inputTokens} input + ${a.usage.outputTokens} output tokens, ${a.usage.searchCalls} ${a.usage.searchCalls === 1 ? "search" : "searches"} (${a.usage.basis})`
            : ""}
          {a.providerRequestId ? ` · provider ID ${a.providerRequestId}` : ""}
        </p>
        {a.error && <p className="text-rose-700">{a.error}</p>}
        {a.instruction && <p className="text-[11px] text-slate-500">Sent with the instruction ({a.instruction.version}): “{a.instruction.text}”</p>}
      </section>

      {app && (
        <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
          <h3 className="text-xs font-bold text-slate-900">Evidence</h3>
          <p className="tabular-nums">
            Seen in {app} at {when(a.observedAt)} by {people[a.observer ?? ""] ?? "someone"} · stored {when(a.finishedAt)}
          </p>
          {a.captureNote && <p>Note: {a.captureNote}</p>}
          <p className="break-all font-mono text-[11px] text-slate-500">SHA-256 of the answer text: {a.answerSha256}</p>
          {a.attachments.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {a.attachments.map((x) => (
                <a key={x.id} href={`/api/geo/evidence/${x.id}`} target="_blank" rel="noopener noreferrer" className="block w-48 rounded-lg border border-slate-200 p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private evidence served by OPS itself, not the image optimiser */}
                  <img src={`/api/geo/evidence/${x.id}`} alt={`Screenshot uploaded ${when(x.uploadedAt)}`} className="h-32 w-full rounded object-cover object-top" />
                  <span className="mt-1 block text-[10px] text-slate-500">
                    {Math.round(x.bytes / 1024)} KB · {people[x.uploadedBy] ?? "someone"} · {when(x.uploadedAt)}
                  </span>
                </a>
              ))}
            </div>
          )}
          {a.state !== "cancelled" && a.attachments.length < 5 && <AddScreenshots siteId={site.id} requestId={a.id} />}
          {a.state !== "cancelled" && a.runStatus === "running" && <VoidCapture siteId={site.id} requestId={a.id} />}
          <p className="text-[11px] text-slate-500">
            The answer, app, model, time and observer cannot be changed. Screenshots are private and shown only if their bytes still match the fingerprint recorded at upload.
          </p>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-xs font-bold text-slate-900">The answer, as received</h3>
        {text ? (
          <p className="mt-2 max-w-3xl whitespace-pre-wrap text-[13px] leading-relaxed text-slate-800">
            {m ? (
              <>
                {text.slice(0, m.start)}
                <mark className="rounded bg-amber-100 px-0.5">{text.slice(m.start, m.end)}</mark>
                {text.slice(m.end)}
              </>
            ) : (
              text
            )}
          </p>
        ) : (
          <p className="mt-2 text-xs text-slate-500">No answer text.</p>
        )}
      </section>

      {a.brandMentioned && (
        <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
          <h3 className="text-xs font-bold text-slate-900">Is this {site.name} the brand?</h3>
          <p>
            Automatic verdict ({a.extractorVersion ?? "—"}): <BrandVerdict entity={a.autoEntity} keyword={a.brandMentioned} />
            {a.brandSignals && (
              <span className="text-[11px] text-slate-500">
                {" "}
                — named {a.brandSignals.occurrences}×{a.brandSignals.ownCited ? " · own site cited" : ""}
                {a.brandSignals.ownInText ? " · own domain in the text" : ""}
                {a.brandSignals.brandWords.length ? ` · company words: ${a.brandSignals.brandWords.join(", ")}` : ""}
                {a.brandSignals.conceptWords.length ? ` · concept words: ${a.brandSignals.conceptWords.join(", ")}` : ""}
              </span>
            )}
          </p>
          {a.corrections.length > 0 && (
            <ul className="space-y-0.5 text-[11px]">
              {a.corrections.map((c, i) => (
                <li key={i} className="tabular-nums">
                  {when(c.at)} · changed from {c.from ?? "—"} to <b>{c.to}</b> by {people[c.actor] ?? "someone"}
                  {c.reason ? ` — “${c.reason}”` : ""}
                  {i === 0 ? " (counts)" : ""}
                </li>
              ))}
            </ul>
          )}
          <BrandReview siteId={site.id} requestId={a.id} current={a.brandEntity} />
          <p className="text-[11px] text-slate-500">Only “the brand” counts as a mention. The answer and the automatic verdict stay as recorded.</p>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-xs font-bold text-slate-900">Cited in the answer ({inline.length})</h3>
          <p className="text-[11px] text-slate-500">What the citation rate counts.</p>
          <ul className="mt-2 space-y-1">{inline.map((c, i) => <Cite key={`i${i}`} c={c} />)}</ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-xs font-bold text-slate-900">Found by the search, not cited ({sources.length})</h3>
          <p className="text-[11px] text-slate-500">Read by the engine; not a citation.</p>
          <ul className="mt-2 space-y-1">{sources.map((c, i) => <Cite key={`s${i}`} c={c} />)}</ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-xs font-bold text-slate-900">Other links in the text ({links.length})</h3>
          <ul className="mt-2 space-y-1">{links.map((c, i) => <Cite key={`l${i}`} c={c} />)}</ul>
        </div>
      </section>

      {a.attemptLog.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-xs font-bold text-slate-900">Attempts</h3>
          <ul className="mt-2 space-y-0.5 text-[11px] text-slate-600">
            {a.attemptLog.map((l, i) => (
              <li key={i} className="tabular-nums">
                {when(l.at)} · try {l.attempt} · {l.outcome}
                {l.code ? ` · ${l.code}` : ""}
                {l.message ? ` — ${l.message}` : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
