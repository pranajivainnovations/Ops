import Link from "next/link"

import { formatPaise, listCatalogue } from "@/lib/pranajiva/catalogue"
import { assessReadiness, DEFAULT_PRIORITY, PRIORITIES, readinessCounts } from "@/lib/pranajiva/readiness"
import { loadControls, loadFeedEvidence, loadReadinessProducts } from "@/lib/pranajiva/readiness-data"
import { SectionHeader, StatCard } from "../_components/section"

/**
 * The live PranaJiva catalogue.
 *
 * Distinct from /pranajiva/products next door, which is the research portfolio — eighteen product
 * *concepts* and what was decided about each. This is the seventeen things customers can actually
 * see and buy, read from Medusa rather than from Drive.
 *
 * ── Why the warnings are the main column ──────────────────────────────────────────────────────
 * Medusa's own admin shows every one of these products as a perfectly healthy row. It has no
 * opinion about a product with no photograph, which is silently dropped from the Google Merchant
 * feed, or one with no INR price, which cannot be added to a cart, or one whose `brand` is unset
 * and which therefore reaches the site only through its collection. All three are live in the
 * catalogue right now and none of them is visible anywhere else.
 */
export const dynamic = "force-dynamic"

const STATUS_CHIP: Record<string, string> = {
  published: "bg-emerald-100 text-emerald-800",
  draft: "bg-slate-100 text-slate-600",
  proposed: "bg-amber-100 text-amber-800",
  rejected: "bg-rose-100 text-rose-700",
}

const STATUS_LABEL: Record<string, string> = {
  published: "on the site",
  draft: "draft",
  proposed: "proposed",
  rejected: "off the site",
}

const PRIORITY_CHIP: Record<string, string> = {
  P1: "bg-slate-900 text-white",
  P2: "bg-slate-200 text-slate-800",
  P3: "bg-slate-100 text-slate-500",
}

export default async function CataloguePage() {
  const [listed, records, feed] = await Promise.all([listCatalogue(), loadReadinessProducts(), loadFeedEvidence()])
  const controls = await loadControls(listed.map((p) => p.id))

  const byId = new Map(records.map((r) => [r.id, r]))
  const products = listed
    .map((p) => {
      const record = byId.get(p.id)
      const counts = record ? readinessCounts(assessReadiness(record, feed)) : null
      const c = controls?.get(p.id)
      return { ...p, counts, priority: c?.priority ?? DEFAULT_PRIORITY, held: Boolean(c?.saveHold) }
    })
    /* Priority order first, then the existing newest-first order. Every product stays listed. */
    .sort((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority))

  const live = products.filter((p) => p.status === "published").length
  const withBlockers = products.filter((p) => (p.counts?.blockers ?? 0) > 0).length
  const withUnknown = products.filter((p) => p.counts === null || p.counts.unknown > 0).length
  const held = products.filter((p) => p.held).length
  const feedNote =
    feed.state === "fresh"
      ? "Google Shopping checks are from the storefront's current feed report."
      : feed.state === "stale"
        ? `Google Shopping checks are NOT current: ${feed.reason}. Showing the last report as unknown or stale.`
        : `Google Shopping checks are unknown: ${feed.reason}.`

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title="Catalogue"
        description="The products on pranajiva.in. Everything here is read from Medusa; changes made on this screen go through it too, so the storefront, sitemap and Google feed all follow."
        action={
          <Link
            href="/pranajiva/catalogue/new"
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
          >
            New product
          </Link>
        }
      />

      <div className="grid gap-3 px-6 py-4 sm:grid-cols-4">
        <StatCard label="On the site" value={String(live)} />
        <StatCard label="With a Google Shopping blocker" value={feed.state === "fresh" ? String(withBlockers) : "unknown"} />
        <StatCard label="With unknown or stale checks" value={String(withUnknown)} />
        <StatCard label="Held for measurement" value={controls ? String(held) : "unknown"} />
      </div>
      <p className="px-6 text-[11px] text-slate-500">
        {feedNote} Readiness is advice only; it never stops a save or a publish.
        {!controls && " Priorities and holds are not set up on this server yet (CatalogueControls migration)."}
      </p>

      <div className="px-6 pb-8">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Priority</th>
                <th className="px-4 py-2 font-medium">Product</th>
                <th className="px-4 py-2 font-medium">Collection</th>
                <th className="px-4 py-2 font-medium">From</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Readiness</th>
                <th className="px-4 py-2 font-medium">Needs attention</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No PranaJiva products found. That means nothing in Medusa carries
                    <code className="mx-1 rounded bg-slate-100 px-1">brand: pranajiva</code>
                    and no collection does either.
                  </td>
                </tr>
              )}

              {products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${PRIORITY_CHIP[p.priority]}`}>{p.priority}</span>
                    {p.held && <span className="mt-1 block text-[10px] text-amber-700">held</span>}
                  </td>
                  <td className="px-4 py-2">
                    <Link
                      href={`/pranajiva/catalogue/${p.id}`}
                      className="flex items-center gap-3 font-medium text-slate-900 hover:underline"
                    >
                      {/* Deliberately a plain img: these are S3 urls on an internal tool, and
                          next/image would need every bucket in remotePatterns to show a thumbnail. */}
                      {p.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.thumbnail}
                          alt=""
                          className="h-8 w-8 shrink-0 rounded border border-slate-200 object-cover"
                        />
                      ) : (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-dashed border-slate-300 text-[10px] text-slate-400">
                          —
                        </span>
                      )}
                      <span>
                        {p.title}
                        <span className="block font-normal text-slate-400">{p.handle}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-slate-600">{p.collectionTitle ?? "—"}</td>
                  <td className="px-4 py-2 tabular-nums text-slate-700">
                    {formatPaise(p.fromPaise)}
                    {p.variantCount > 1 && (
                      <span className="ml-1 text-slate-400">({p.variantCount} sizes)</span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        STATUS_CHIP[p.status] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {STATUS_LABEL[p.status] ?? p.status}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-[11px] tabular-nums">
                    {p.counts === null ? (
                      <span className="text-slate-400">unknown</span>
                    ) : (
                      <Link href={`/pranajiva/catalogue/${p.id}#readiness`} className="space-y-0.5 hover:underline">
                        <span className={`block ${p.counts.blockers ? "font-semibold text-rose-700" : "text-slate-400"}`}>
                          {p.counts.blockers} Google Shopping blocker{p.counts.blockers === 1 ? "" : "s"}
                        </span>
                        <span className={`block ${p.counts.improvements ? "text-amber-700" : "text-slate-400"}`}>
                          {p.counts.improvements} improvement{p.counts.improvements === 1 ? "" : "s"}
                        </span>
                        <span className={`block ${p.counts.unknown ? "text-slate-600" : "text-slate-400"}`}>
                          {p.counts.unknown} unknown or stale
                        </span>
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {p.warnings.length === 0 ? (
                      <span className="text-slate-300">—</span>
                    ) : (
                      <ul className="space-y-0.5">
                        {p.warnings.map((w) => (
                          <li key={w} className="text-amber-700">
                            {w}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
          New sizes and packed weights are set on each product&rsquo;s page; removing a size, options and
          inventory are still managed in Medusa&rsquo;s own admin. Removing a product here
          takes it off the site and is reversible; it never deletes, because past orders reference
          its variants.
        </p>
      </div>
    </div>
  )
}
