import Link from "next/link"

import { MatrixGrid } from "../../_components/matrix-grid"
import {
  auditTaxonomy,
  buildPreview,
  byOrder,
  isHamper,
  isLive,
  pairKey,
  pairOptions,
  placementsOf,
  type Taxonomy,
} from "@/lib/pranajiva/taxonomy"
import { loadTaxonomyIfReady, recentChanges } from "@/lib/pranajiva/taxonomy-data"
import { AddEntryForm, BulkHomeForm, EntryRow, PairToggle, PlacementForm } from "./forms"

export const dynamic = "force-dynamic"

/**
 * PranaJiva → Taxonomy: pillars, sub-groups, the matrix pairing them, and where each product sits.
 *
 * Built on CrossFriend's taxonomy (/taxonomy): same matrix component, retire-never-delete, no list of
 * pillars in code. It differs where the brands differ — a PranaJiva product has one home plus any
 * number of "also in" places, so placements are their own rows (lib/pranajiva/taxonomy.ts).
 *
 * pranajiva.in renders from this since the switch-over (14 Dec 2026): pillar and sub-group pages,
 * breadcrumbs, the homepage tiles, the Journey, search, the sitemap and llms.txt. Saves show on the
 * site within five minutes.
 */

const TABS = [
  { key: "structure", label: "Pillars & sub-groups" },
  { key: "products", label: "Product mapping" },
  { key: "preview", label: "Preview" },
  { key: "audit", label: "Audit" },
] as const

type TabKey = (typeof TABS)[number]["key"]

export default async function PranajivaTaxonomyPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; pillar?: string; sub?: string; show?: string }>
}) {
  const params = await searchParams
  const tab: TabKey = TABS.some((t) => t.key === params.tab) ? (params.tab as TabKey) : "structure"
  const t = await loadTaxonomyIfReady()
  if (!t) {
    return (
      <main className="min-h-screen flex-1 bg-slate-50 px-6 py-6">
        <h1 className="text-base font-bold text-slate-900">Taxonomy</h1>
        <p className="mt-2 text-sm text-slate-600">
          Not set up yet. The taxonomy tables arrive with the next backend release; this page works as soon as
          they exist.
        </p>
      </main>
    )
  }
  const findings = auditTaxonomy(t)
  const fixes = findings.filter((f) => f.level === "fix").length

  return (
    <main className="min-h-screen flex-1 bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-6 py-4">
        <h1 className="text-base font-bold text-slate-900">Taxonomy</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Pillars, sub-groups and where each product sits. Live on pranajiva.in: saves show on the site
          within five minutes.{" "}
          <Link href="/help/pranajiva-taxonomy" className="font-semibold text-slate-700 underline">
            How this works
          </Link>
        </p>
        <nav className="mt-3 flex flex-wrap gap-1" aria-label="Taxonomy sections">
          {TABS.map((x) => (
            <Link
              key={x.key}
              href={`?tab=${x.key}`}
              aria-current={x.key === tab ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                x.key === tab ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {x.label}
              {x.key === "audit" && fixes > 0 && (
                <span className="ml-1.5 rounded-full bg-rose-600 px-1.5 text-[10px] text-white">{fixes}</span>
              )}
            </Link>
          ))}
        </nav>
      </header>

      <div className="mx-auto max-w-[1600px] px-6 py-6">
        {tab === "structure" && <Structure t={t} />}
        {tab === "products" && <Products t={t} params={params} />}
        {tab === "preview" && <Preview t={t} />}
        {tab === "audit" && <Audit t={t} findings={findings} />}
      </div>
    </main>
  )
}

/* ── Pillars & sub-groups ────────────────────────────────────────────────────────────────────── */

function Structure({ t }: { t: Taxonomy }) {
  const pillars = [...t.pillars].sort(byOrder)
  const subgroups = [...t.subgroups].sort(byOrder)
  const paired = new Set(t.pairs.map((p) => pairKey(p.pillarId, p.subgroupId)))
  const placedIn = new Map<string, number>()
  for (const p of t.placements) {
    const k = pairKey(p.pillarId, p.subgroupId)
    placedIn.set(k, (placedIn.get(k) ?? 0) + 1)
  }

  return (
    <>
      <section className="mb-8 rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-900">Sub-group × Pillar</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Click a cell to pair or unpair. A sub-group can sit under several pillars. A number in a cell
            is how many products are placed there; a pair with products in it can&rsquo;t be unpaired.
          </p>
        </div>
        {pillars.length === 0 || subgroups.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-400">Add at least one pillar and one sub-group below.</p>
        ) : (
          <MatrixGrid
            rowsLabel="Sub-group"
            rows={subgroups.map((s) => ({ id: s.id, label: s.name, mark: s.icon, hint: `/${s.slug}`, active: s.isActive }))}
            columns={pillars.map((p) => ({ id: p.id, label: p.name, mark: p.icon, active: p.isActive }))}
            cell={(row, column) => {
              const key = pairKey(column.id, row.id)
              const on = paired.has(key)
              return (
                <PairToggle
                  pillarId={column.id}
                  subgroupId={row.id}
                  on={on}
                  live={on && row.active && column.active}
                  label={`${column.label} › ${row.label}`}
                  placed={placedIn.get(key) ?? 0}
                />
              )
            }}
          />
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="text-sm font-bold text-slate-900">Pillars</h2>
            <p className="mt-0.5 text-xs text-slate-500">The big shelves. Each becomes a page on the website.</p>
          </div>
          <div className="divide-y divide-slate-100">
            {pillars.map((p) => (
              <EntryRow key={p.id} kind="pillar" entry={p} />
            ))}
          </div>
          <AddEntryForm kind="pillar" />
        </section>

        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3">
            <h2 className="text-sm font-bold text-slate-900">Sub-groups</h2>
            <p className="mt-0.5 text-xs text-slate-500">Needs within a pillar. Pair them in the matrix above.</p>
          </div>
          <div className="divide-y divide-slate-100">
            {subgroups.map((s) => (
              <EntryRow key={s.id} kind="subgroup" entry={s} />
            ))}
          </div>
          <AddEntryForm kind="subgroup" />
        </section>
      </div>

      <p className="mt-6 text-xs text-slate-500">
        Retiring hides a pillar or sub-group from the website without losing its pairings or placements —
        bring it back and everything is as you left it. Retiring is refused while it is the home of a live
        product.
      </p>
    </>
  )
}

/* ── Product mapping ─────────────────────────────────────────────────────────────────────────── */

function Products({
  t,
  params,
}: {
  t: Taxonomy
  params: { q?: string; pillar?: string; sub?: string; show?: string }
}) {
  const options = pairOptions(t)
  const hampers = t.products.filter(isHamper)
  const q = (params.q ?? "").trim().toLowerCase()

  const rows = t.products
    .filter((p) => !isHamper(p))
    .map((p) => ({ product: p, ...placementsOf(t, p.id), mine: t.placements.filter((x) => x.productId === p.id) }))
    .filter((r) => !q || r.product.title.toLowerCase().includes(q))
    .filter((r) => !params.pillar || r.mine.some((x) => x.pillarId === params.pillar))
    .filter((r) => !params.sub || r.mine.some((x) => x.subgroupId === params.sub))
    .filter((r) => params.show !== "unmapped" || !r.home)
    .sort((a, b) => Number(Boolean(a.home)) - Number(Boolean(b.home)) || a.product.title.localeCompare(b.product.title))

  const pillars = [...t.pillars].sort(byOrder)
  const subgroups = [...t.subgroups].sort(byOrder)

  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="space-y-3 border-b border-slate-200 px-5 py-3">
        <form className="flex flex-wrap items-center gap-2" action="">
          <input type="hidden" name="tab" value="products" />
          <input
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="Search products"
            aria-label="Search products"
            className="rounded-lg border border-slate-300 px-2 py-1 text-sm"
          />
          <select name="pillar" defaultValue={params.pillar ?? ""} aria-label="Filter by pillar" className="rounded-lg border border-slate-300 px-2 py-1 text-sm">
            <option value="">Any pillar</option>
            {pillars.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select name="sub" defaultValue={params.sub ?? ""} aria-label="Filter by sub-group" className="rounded-lg border border-slate-300 px-2 py-1 text-sm">
            <option value="">Any sub-group</option>
            {subgroups.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-xs text-slate-700">
            <input type="checkbox" name="show" value="unmapped" defaultChecked={params.show === "unmapped"} />
            Only products with no home
          </label>
          <button type="submit" className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            Filter
          </button>
        </form>
        <BulkHomeForm options={options} />
      </div>

      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-400">No products match.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-8 px-4 py-2">
                  <span className="sr-only">Select</span>
                </th>
                <th className="px-4 py-2 font-medium">Product</th>
                <th className="px-4 py-2 font-medium">Home and also in</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ product, home, alsoIn }) => (
                <tr key={product.id} className="align-top">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      name="productIds"
                      value={product.id}
                      form="bulk-home"
                      aria-label={`Select ${product.title}`}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <Link href={`/pranajiva/catalogue/${product.id}`} className="font-medium text-slate-900 hover:underline">
                      {product.title}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[10px]">
                      <span
                        className={`rounded-full px-2 py-0.5 font-semibold ${
                          isLive(product) ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {isLive(product) ? "Live" : "Draft"}
                      </span>
                      {!home && (
                        <span className={`rounded-full px-2 py-0.5 font-semibold ${isLive(product) ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>
                          No home
                        </span>
                      )}
                      {isLive(product) && (
                        <a href={`https://pranajiva.in/shop/${product.handle}`} target="_blank" rel="noreferrer" className="text-slate-400 underline">
                          View on site
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="min-w-[340px] px-4 py-3">
                    <PlacementForm
                      productId={product.id}
                      options={options}
                      home={home}
                      alsoIn={alsoIn}
                      live={isLive(product)}
                      compact
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {hampers.length > 0 && (
        <p className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
          {hampers.length} gift hamper{hampers.length === 1 ? "" : "s"} not listed: hampers stay in their own
          collection, outside the pillars.
        </p>
      )}
    </section>
  )
}

/* ── Preview ─────────────────────────────────────────────────────────────────────────────────── */

function Preview({ t }: { t: Taxonomy }) {
  const preview = buildPreview(t)
  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        How pranajiva.in will be organised once it reads the taxonomy. Drafts are shown greyed so you can
        see where they will land; only live products appear on the website.
      </p>
      {preview.length === 0 && <p className="text-sm text-slate-400">No active pillars.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {preview.map(({ pillar, sections, liveCount }) => (
          <section key={pillar.id} className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-3">
              <h2 className="text-sm font-bold text-slate-900">
                {pillar.icon && <span className="mr-1.5">{pillar.icon}</span>}
                {pillar.name}
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                <span className="font-mono">/{pillar.slug}</span> · {liveCount} live product{liveCount === 1 ? "" : "s"} ·{" "}
                {pillar.showOnHomepage ? "on homepage" : "not on homepage"} · {pillar.showInNav ? "in menu" : "not in menu"}
              </p>
            </div>
            {sections.length === 0 ? (
              <p className="px-5 py-4 text-xs text-rose-600">No active sub-groups — this page would be empty.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {sections.map(({ subgroup, products }) => (
                  <li key={subgroup.id} className="px-5 py-2.5">
                    <p className="text-xs font-semibold text-slate-800">
                      {subgroup.name}
                      {!subgroup.showInNav && <span className="ml-1.5 font-normal text-slate-400">(not in menu)</span>}
                    </p>
                    {products.length === 0 ? (
                      <p className="mt-0.5 text-[11px] text-slate-400">No products yet — hidden on the website until one is placed.</p>
                    ) : (
                      <ul className="mt-1 flex flex-wrap gap-1.5">
                        {products.map(({ product, isHome }) => (
                          <li
                            key={product.id}
                            className={`rounded-full border px-2 py-0.5 text-[11px] ${
                              isLive(product) ? "border-slate-300 text-slate-800" : "border-dashed border-slate-300 text-slate-400"
                            }`}
                            title={isHome ? "Home" : "Also in"}
                          >
                            {product.title}
                            {!isHome && <span className="ml-1 text-slate-400">· also</span>}
                            {!isLive(product) && <span className="ml-1">· draft</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}

/* ── Audit ───────────────────────────────────────────────────────────────────────────────────── */

async function Audit({ t, findings }: { t: Taxonomy; findings: ReturnType<typeof auditTaxonomy> }) {
  const changes = await recentChanges()
  const mapped = t.products.filter((p) => !isHamper(p) && t.placements.some((x) => x.productId === p.id && x.isHome)).length
  const total = t.products.filter((p) => !isHamper(p)).length

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-900">To fix</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {mapped} of {total} products have a home. &ldquo;Fix&rdquo; is wrong on the website now;
            &ldquo;Check&rdquo; works but is probably not what was meant.
          </p>
        </div>
        {findings.length === 0 ? (
          <p className="px-5 py-6 text-sm text-emerald-700">Nothing to fix.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {findings.map((f, i) => (
              <li key={i} className="flex items-start gap-2 px-5 py-2.5 text-xs">
                <span
                  className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    f.level === "fix" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {f.level === "fix" ? "Fix" : "Check"}
                </span>
                <span className="text-slate-700">
                  {f.text}
                  {f.productId && (
                    <Link href={`/pranajiva/catalogue/${f.productId}#pillars`} className="ml-1.5 font-semibold text-slate-900 underline">
                      Open
                    </Link>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-900">Recent changes</h2>
          <p className="mt-0.5 text-xs text-slate-500">Every save is recorded with who made it.</p>
        </div>
        {changes.length === 0 ? (
          <p className="px-5 py-6 text-sm text-slate-400">No changes yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {changes.map((c, i) => (
              <li key={i} className="px-5 py-2 text-xs">
                <p className="text-slate-800">{c.summary}</p>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  {new Date(c.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} · {c.actor}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
