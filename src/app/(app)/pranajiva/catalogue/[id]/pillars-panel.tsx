import Link from "next/link"

import { isHamper, isLive, pairOptions, placementsOf } from "@/lib/pranajiva/taxonomy"
import { loadTaxonomyIfReady } from "@/lib/pranajiva/taxonomy-data"
import { PlacementForm } from "../../taxonomy/forms"

/**
 * Where this product sits in the PranaJiva taxonomy: one home, and any "also in" places. Saves through
 * the same action and rules as PranaJiva → Taxonomy → Product mapping.
 *
 * Outside the held-product fieldset on purpose, like Priority: a placement is OPS's own record and
 * only touches the product's wellness_category label, which follows the home pillar. The website
 * reads placements since the switch-over (14 Dec 2026).
 */
export default async function PillarsPanel({ productId }: { productId: string }) {
  const t = await loadTaxonomyIfReady()

  return (
    <section id="pillars" className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-bold text-slate-900">Pillars</h2>
      {!t ? (
        <p className="mt-1 text-xs text-slate-500">The taxonomy isn&rsquo;t set up yet — it arrives with the next backend release.</p>
      ) : (
        <Body t={t} productId={productId} />
      )}
    </section>
  )
}

function Body({ t, productId }: { t: NonNullable<Awaited<ReturnType<typeof loadTaxonomyIfReady>>>; productId: string }) {
  const product = t.products.find((p) => p.id === productId)
  if (!product) return <p className="mt-1 text-xs text-slate-500">Not a PranaJiva product.</p>
  if (isHamper(product)) {
    return <p className="mt-1 text-xs text-slate-500">Gift hampers stay in their own collection, outside the pillars.</p>
  }
  const { home, alsoIn } = placementsOf(t, productId)
  return (
    <>
      <p className="mt-1 text-[11px] text-slate-500">
        One home (sets the breadcrumb and the category label) and any other places to show it. The
        website shows changes within five minutes. <Link href="/pranajiva/taxonomy" className="font-semibold text-slate-700 underline">Taxonomy</Link>
      </p>
      {!home && isLive(product) && (
        <p className="mt-2 text-[11px] font-semibold text-rose-700">This live product has no home yet.</p>
      )}
      <div className="mt-3">
        <PlacementForm productId={productId} options={pairOptions(t)} home={home} alsoIn={alsoIn} live={isLive(product)} />
      </div>
    </>
  )
}
