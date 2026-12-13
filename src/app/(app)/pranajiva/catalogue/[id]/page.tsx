import Link from "next/link"
import { notFound } from "next/navigation"

import {
  getCatalogueProduct,
  listBrandCollections,
} from "@/lib/pranajiva/catalogue"
import { assessReadiness, DEFAULT_PRIORITY } from "@/lib/pranajiva/readiness"
import { loadControls, loadFeedEvidence } from "@/lib/pranajiva/readiness-data"
import { assessVisibility, PILOT_HANDLES } from "@/lib/pranajiva/visibility"
import { loadVisibilityEvidence } from "@/lib/pranajiva/visibility-data"
import { getCurrentSession } from "@/lib/auth"
import { SectionHeader } from "../../_components/section"
import { PriorityPanel, SizesPanel } from "./growth-panels"
import ProductForm from "./product-form"
import ReadinessPanel from "./readiness-panel"
import VisibilityPanel from "./visibility-panel"
import { ArchivePanel, ImagesPanel, PricePanel } from "./side-panels"

/**
 * One product.
 *
 * The long form on the left is everything the storefront reads; the panels on the right are the
 * three things that are each a single decision — what it costs, what it looks like, and whether it
 * is on sale at all — and that are worth doing without scrolling past forty fields first.
 */
export const dynamic = "force-dynamic"

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const [product, collections] = await Promise.all([
    getCatalogueProduct(id),
    listBrandCollections(),
  ])

  /* Not found covers both "no such product" and "not PranaJiva's" — the second is deliberately
     indistinguishable here, and the backend refuses the write regardless. */
  if (!product) notFound()

  const live = product.status === "published"

  const [controlsMap, feed] = await Promise.all([loadControls([product.id]), loadFeedEvidence()])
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SectionHeader
        title={product.title}
        description={`${product.handle} · ${product.collectionTitle ?? "no collection"}`}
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
            {PILOT_HANDLES.includes(product.handle) && (
              <Link
                href={`/pranajiva/catalogue/${product.id}/growth`}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Product growth
              </Link>
            )}
            <Link
              href="/pranajiva/catalogue"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Back
            </Link>
          </div>
        }
      />

      {hold && (
        <div className="mx-6 mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <p className="font-bold">
            {hold === "unknown" ? "Product saves are off on this server" : "Held for measurement — this product cannot be changed"}
          </p>
          <p className="mt-0.5 leading-snug">
            {hold === "unknown"
              ? "The CatalogueControls migration has not been applied, so measurement holds cannot be read. The backend refuses product writes until it is."
              : `${hold} Readiness and priority still work; priority is stored apart from the product.`}
          </p>
        </div>
      )}

      <div className="grid flex-1 gap-4 px-6 py-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <ReadinessPanel readiness={readiness} />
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
          {/* A disabled fieldset disables every control inside, client components included. */}
          <fieldset disabled={Boolean(hold)} className="min-w-0">
            <ProductForm product={product} collections={collections} />
          </fieldset>
        </div>

        <aside className="space-y-4">
          <PriorityPanel
            productId={product.id}
            priority={controls?.priority ?? DEFAULT_PRIORITY}
            prioritySet={controls?.prioritySet ?? false}
            setBy={controls?.prioritySetBy ?? null}
            setAt={controls?.prioritySetAt ?? null}
            available={controlsMap !== null}
          />
          <fieldset disabled={Boolean(hold)} className="min-w-0 space-y-4">
            <SizesPanel product={product} />
            <ImagesPanel product={product} />
            <PricePanel product={product} />
            <ArchivePanel product={product} />
          </fieldset>
        </aside>
      </div>
    </div>
  )
}
