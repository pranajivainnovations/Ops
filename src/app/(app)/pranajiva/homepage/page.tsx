import {
  homepageCatalogue,
  homepageReady,
  loadHomepage,
  publishedArticles,
} from "@/lib/pranajiva/homepage-data"
import { HomepageEditor, VersionButton } from "./editor"

export const dynamic = "force-dynamic"

/**
 * PranaJiva → Homepage (Phase 2B). Edits what pranajiva.in's homepage shows: hero wording and
 * photographs, which products and articles appear and in what order, the routine, gift hampers, a
 * dated campaign and the order of sections. Prices, stock and ingredients are never entered here —
 * the site reads them live from the catalogue. Every save is a version; publishing one replaces the
 * live page within five minutes, and any older version can be copied back into a draft.
 */

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })

const STATE_PILL: Record<string, string> = {
  published: "bg-emerald-100 text-emerald-800",
  draft: "bg-amber-100 text-amber-800",
  archived: "bg-slate-100 text-slate-600",
}

export default async function PranajivaHomepagePage() {
  if (!(await homepageReady())) {
    return (
      <main className="min-h-screen flex-1 bg-slate-50 px-6 py-6">
        <h1 className="text-base font-bold text-slate-900">Homepage</h1>
        <p className="mt-2 text-sm text-slate-600">
          Not set up yet. The homepage tables arrive with the next backend release; until then pranajiva.in shows the
          approved homepage from its built-in defaults.
        </p>
      </main>
    )
  }

  const [state, catalogue, articles] = await Promise.all([loadHomepage(), homepageCatalogue(), publishedArticles()])

  return (
    <main className="min-h-screen flex-1 bg-slate-50 px-6 py-6">
      <header className="mb-5">
        <h1 className="text-base font-bold text-slate-900">Homepage</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          What pranajiva.in&apos;s front page shows and in what order. Prices, packs and stock are always read live from
          the catalogue; the four pillars come from Taxonomy.
        </p>
        <p className="mt-2 text-xs text-slate-500">
          {state.published
            ? <>Live since {fmt(state.published.publishedAt ?? state.published.createdAt)}{state.published.publishedBy ? ` · ${state.published.publishedBy}` : ""}.</>
            : <>Nothing published yet — the site shows the approved defaults.</>}{" "}
          {state.editingState === "draft" && (
            <>
              You are editing an unpublished draft
              {state.editingPreviewUrl && (
                <>
                  {" "}·{" "}
                  <a className="underline" href={state.editingPreviewUrl} target="_blank" rel="noopener noreferrer">preview it ↗</a>
                </>
              )}
              .
            </>
          )}
        </p>
      </header>

      <HomepageEditor
        key={state.editingId ?? "new"}
        initial={state.config}
        catalogue={catalogue}
        articles={articles}
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-bold text-slate-900">Saved versions</h2>
          <ul className="divide-y divide-slate-100">
            {state.versions.length === 0 && <li className="px-5 py-3 text-xs text-slate-400">None yet.</li>}
            {state.versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-2 px-5 py-2 text-xs">
                <span className={`rounded-full px-2 py-0.5 font-semibold ${STATE_PILL[v.state]}`}>{v.state}</span>
                <span className="text-slate-700">{fmt(v.createdAt)}</span>
                <span className="text-slate-500">{v.createdBy ?? ""}</span>
                {v.note && <span className="text-slate-600">— {v.note}</span>}
                <span className="ml-auto flex gap-2">
                  {v.previewUrl ? (
                    <a className="rounded-lg border border-slate-300 px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-50" href={v.previewUrl} target="_blank" rel="noopener noreferrer">
                      {v.state === "published" ? "Open ↗" : "Preview ↗"}
                    </a>
                  ) : (
                    <VersionButton id={v.id} kind="preview" />
                  )}
                  {v.state === "draft" && <VersionButton id={v.id} kind="publish" />}
                  {v.state !== "draft" && <VersionButton id={v.id} kind="restore" />}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white">
          <h2 className="border-b border-slate-200 px-5 py-3 text-sm font-bold text-slate-900">Change log</h2>
          <ul className="divide-y divide-slate-100">
            {state.changes.length === 0 && <li className="px-5 py-3 text-xs text-slate-400">No changes yet.</li>}
            {state.changes.map((c, i) => (
              <li key={i} className="px-5 py-2 text-xs">
                <span className="text-slate-500">{fmt(c.at)} · {c.actor}</span>
                <p className="text-slate-800">{c.summary}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}
