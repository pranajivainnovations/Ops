import Link from "next/link"
import { notFound } from "next/navigation"

import {
  getCatalogueProduct,
  listBrandCollections,
} from "@/lib/pranajiva/catalogue"
import { assessReadiness, DEFAULT_PRIORITY } from "@/lib/pranajiva/readiness"
import { loadControls, loadFeedEvidence } from "@/lib/pranajiva/readiness-data"
import { loadLinks, loadRegistry } from "@/lib/pranajiva/ingredient-links-data"
import { assessVisibility, PILOT_HANDLES } from "@/lib/pranajiva/visibility"
import { loadVisibilityEvidence } from "@/lib/pranajiva/visibility-data"
import { getCurrentSession } from "@/lib/auth"
import { SectionHeader } from "../../_components/section"
import { PriorityPanel, SizesPanel } from "./growth-panels"
import { IngredientLinksCard } from "./ingredient-links-card"
import { ProductTabs, type ProductTab } from "./product-tabs"
import PillarsPanel from "./pillars-panel"
import ProductForm from "./product-form"
import ReadinessPanel from "./readiness-panel"
import VisibilityPanel from "./visibility-panel"
import { ArchivePanel, ImagesPanel, PricePanel } from "./side-panels"

/**
 * One product, in three tabs (product-tabs.tsx): Edit product (this page), Health checks (?tab=health)
 * and Growth (./growth).
 *
 * The long form on the left is everything the storefront reads; the panels on the right are the
 * three things that are each a single decision — what it costs, what it looks like, and whether it
 * is on sale at all — and that are worth doing without scrolling past forty fields first.
 */
export const dynamic = "force-dynamic"

export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const { id } = await params
  const tab: ProductTab = (await searchParams).tab === "health" ? "health" : "edit"

  const [product, collections] = await Promise.all([
    getCatalogueProduct(id),
    listBrandCollections(),
  ])

  /* Not found covers both "no such product" and "not PranaJiva's" — the second is deliberately
     indistinguishable here, and the backend refuses the write regardless. */
  if (!product) notFound()

  const live = product.status === "published"

  const [controlsMap, feed, links, registry] = await Promise.all([
    loadControls([product.id]),
    loadFeedEvidence(),
    loadLinks().catch(() => null),
    loadRegistry().catch(() => null),
  ])
  const controls = controlsMap?.get(product.id) ?? null
  /* Without the controls table holds are unknown; the backend refuses every write until it exists. */
  const hold = controlsMap === null ? "unknown" : controls?.saveHold ?? null
  const readiness = assessReadiness(product, feed)

  /* Search & AI visibility: Phase D pilot products only, read-only. */
  const visibility = PILOT_HANDLES.includes(product.handle)
    ? await loadVisibilityEvidence(
        product.handle,
        product.variants.map((v) => ({ sku: v.sku ?? v.id, title: v.title ?? "Untitled size" })),
        (await getCurrentSession())?.userId ?? null
      )
    : null
  const assessed = visibility ? assessVisibility(visibility) : null
  const toFix = readiness.blockers.length
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title={product.title}
        description={`${live ? "Live on the site" : "Not on the site"} · ${product.collectionTitle ?? "no collection"} · /shop/${product.handle}`}
        action={
          <div className="flex items-center gap-2">
            {live && (
              <a
                href={`https://pranajiva.in/shop/${product.handle}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                View on the site
              </a>
            )}
            <Link
              href="/pranajiva/catalogue"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Back to Catalogue
            </Link>
          </div>
        }
      />
      <ProductTabs productId={product.id} active={tab} toFix={toFix} />
      {hold && (
        <div className="mx-6 mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-bold">
            {hold === "unknown" ? "Product changes are switched off on this server" : "On hold: this product can’t be changed right now"}
          </p>
          <p className="mt-0.5 leading-snug">
            {hold === "unknown"
              ? "A database update (CatalogueControls) has not been applied, so OPS can’t tell whether this product is on hold. Saving is refused until it is."
              : `${hold} Its priority can still be changed.`}
          </p>
        </div>
      )}
      {tab === "health" ? (
        <div className="max-w-4xl space-y-4 px-6 py-4">
          <p className="text-xs text-slate-600">
            Checks that decide whether Google, Google Shopping and AI assistants can show this product well. Advice only: nothing here
            stops a save. “Fix in” links open the field on the Edit product tab.
          </p>
          <ReadinessPanel readiness={readiness} editHref={`/pranajiva/catalogue/${product.id}`} />
          {visibility && assessed && (
            <VisibilityPanel
              signals={assessed.signals}
              gaps={assessed.gaps}
              proposal={assessed.proposal}
              offers={visibility.offers}
              pageUrl={visibility.pageUrl}
              siteSlug={visibility.siteSlug}
            />
          )}
        </div>
      ) : (
        <div className="grid flex-1 gap-4 px-6 py-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-4">
            {/* A disabled fieldset disables every control inside, client components included. */}
            <fieldset disabled={Boolean(hold)} className="min-w-0">
              <ProductForm product={product} collections={collections} />
            </fieldset>
          </div>
          <aside className="space-y-4">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-bold text-slate-900">Health checks</h2>
              <p className="mt-1 text-xs text-slate-600">
                <b className={toFix ? "text-rose-700" : "text-emerald-700"}>{toFix ? `${toFix} to fix` : "Nothing to fix"}</b>
                {readiness.improvements.length ? ` · ${readiness.improvements.length} could be better` : ""}
                {readiness.unknown.length ? ` · ${readiness.unknown.length} can’t check yet` : ""}
              </p>
              <Link
                href={`/pranajiva/catalogue/${product.id}?tab=health`}
                className="mt-3 inline-block rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                Open checks
              </Link>
            </section>
            <IngredientLinksCard productId={product.id} ingredients={product.metadata.ingredients} links={links} registry={registry} />
            <PillarsPanel productId={product.id} />
            <PriorityPanel
              productId={product.id}
              priority={controls?.priority ?? DEFAULT_PRIORITY}
              prioritySet={controls?.prioritySet ?? false}
              setBy={controls?.prioritySetBy ?? null}
              setAt={controls?.prioritySetAt ?? null}
              available={controlsMap !== null}
            />
            <fieldset disabled={Boolean(hold)} className="min-w-0 space-y-4">
              {/* A draft's next step is publishing, so it leads; a live product keeps "take off" last. */}
              {!live && <ArchivePanel product={product} />}
              <SizesPanel product={product} />
              <ImagesPanel product={product} />
              <PricePanel product={product} />
              {live && <ArchivePanel product={product} />}
            </fieldset>
          </aside>
        </div>
      )}
    </div>
  )
}
