import { getDbPool } from "@/lib/db"
import { loadOpsPeople } from "@/lib/geo"
import { getCatalogueProduct } from "@/lib/pranajiva/catalogue"
import { buildWorkspace, improvementsForProduct, type ImprovementRow, type Workspace } from "@/lib/pranajiva/growth"
import { renderLinks } from "@/lib/pranajiva/ingredient-links"
import { loadChanges, loadLinkProducts, loadLinks, loadRegistry } from "@/lib/pranajiva/ingredient-links-data"
import { assessReadiness, DEFAULT_PRIORITY } from "@/lib/pranajiva/readiness"
import { loadControls, loadFeedEvidence } from "@/lib/pranajiva/readiness-data"
import { assessVisibility, PILOT_HANDLES } from "@/lib/pranajiva/visibility"
import { loadVisibilityEvidence } from "@/lib/pranajiva/visibility-data"
import { loadAttribution } from "../../../../seo/ga4-actions"
import type { AttributionView } from "../../../../seo/ga4-types"
import { geoIntervention, geoInterventions } from "../../../../seo/[slug]/geo/intervention-actions"
import { geoReadiness } from "../../../../seo/[slug]/geo/readiness-actions"

/**
 * Reads every source for one product's Product Growth workspace. Each source is read on its own and
 * a failure becomes null (shown as "could not be read"), so one slow or broken source never hides
 * the others. Nothing is written.
 */

const SITE_URL = (process.env.PRANAJIVA_SITE_URL || "https://pranajiva.in").replace(/\/+$/, "")

const safe = async <T,>(f: () => Promise<T | null | undefined>): Promise<T | null> => {
  try {
    return (await f()) ?? null
  } catch {
    return null
  }
}

export interface GrowthPage {
  product: { id: string; handle: string; title: string; status: string; priority: string; hold: string | null; variantIds: string[] }
  pilot: boolean
  workspace: Workspace
  commerce: AttributionView | null
  geoBase: string
}

export async function loadGrowth(productId: string, opsUserId: string | null, now = new Date()): Promise<GrowthPage | null> {
  const product = await getCatalogueProduct(productId)
  if (!product) return null
  const pilot = PILOT_HANDLES.includes(product.handle)

  const site = await safe(async () => (await getDbPool().query(`SELECT id, slug FROM seo.sites WHERE slug = 'pranajiva'`)).rows[0] as { id: string; slug: string } | undefined)
  const geoBase = `/seo/${site?.slug ?? "pranajiva"}/geo`
  const variantIds = product.variants.map((v) => v.id)

  const [controlsMap, feed, links, changes, readiness, ivList, commerce, registry, linkProducts] = await Promise.all([
    loadControls([product.id]),
    safe(() => loadFeedEvidence()),
    safe(() => loadLinks()),
    safe(() => loadChanges(500)),
    site ? safe(async () => (await geoReadiness(site.id)).data) : Promise.resolve(null),
    site ? safe(async () => (await geoInterventions(site.id)).data) : Promise.resolve(null),
    site && variantIds.length ? safe(async () => (await loadAttribution(site.id, 28, variantIds)).data) : Promise.resolve(null),
    safe(() => loadRegistry()),
    safe(() => loadLinkProducts()),
  ])
  /* Which direction of each link renders now, by the storefront's own rules (holds included). */
  const rendered = links && registry && linkProducts ? renderLinks(links, linkProducts, registry) : null
  const controls = controlsMap?.get(product.id) ?? null
  /* Without the controls table a hold cannot be read: treat it as held rather than as free. */
  const hold = controlsMap === null ? "Holds cannot be read on this server (CatalogueControls migration missing)." : controls?.saveHold ?? null

  const visibility = pilot
    ? await safe(async () =>
        assessVisibility(
          await loadVisibilityEvidence(
            product.handle,
            product.variants.map((v) => ({ sku: v.sku ?? v.id, title: v.title ?? "Untitled size" })),
            opsUserId
          ),
          now
        ).signals
      )
    : []

  /* Only this product's improvements need their history and snapshots. */
  let improvements: ImprovementRow[] | null = null
  if (ivList && site) {
    const mine = improvementsForProduct(
      ivList.interventions.map((r) => ({ ...r, events: [], snapshots: [] }) as unknown as ImprovementRow),
      `${SITE_URL}/shop/${product.handle}`
    )
    const details = await Promise.all(mine.map((m) => safe(async () => (await geoIntervention(site.id, m.id)).data)))
    if (details.every(Boolean)) {
      improvements = details.map((d) => ({
        id: d!.intervention.id,
        number: d!.intervention.number,
        title: d!.intervention.title,
        status: d!.intervention.status,
        targets: d!.intervention.targets,
        ownerId: d!.intervention.ownerId,
        implementedAt: d!.intervention.implementedAt,
        verifiedAt: d!.intervention.verifiedAt,
        rolledBackAt: d!.intervention.rolledBackAt,
        closeDecision: d!.intervention.closeDecision,
        expectedOutcome: d!.intervention.expectedOutcome,
        events: d!.events,
        snapshots: d!.snapshots.map((s) => ({ milestone: s.milestone, revision: s.revision, retrospective: s.retrospective, asOf: s.asOf, body: s.body })),
      }))
    }
  }

  const productChanges = changes?.filter((c) => c.productId === product.id) ?? null
  const actorIds = [
    ...(improvements ?? []).flatMap((r) => [r.ownerId, ...r.events.map((e) => e.actor)]),
    ...(productChanges ?? []).flatMap((c) => [c.proposedById, c.decidedBy]),
  ]
  const people = await safe(() => loadOpsPeople(actorIds)) ?? {}

  const workspace = buildWorkspace(
    {
      siteUrl: SITE_URL,
      geoBase,
      product: { id: product.id, handle: product.handle, title: product.title, priority: controls?.priority ?? DEFAULT_PRIORITY, hold },
      guides: links ? [...new Set(links.filter((l) => l.productId === product.id && l.state === "active").map((l) => l.guide))] : [],
      catalogue: feed ? assessReadiness(product, feed, now) : null,
      visibility,
      geoReadiness: readiness
        ? readiness.items.map((r) => ({ id: r.id, key: r.key, area: r.area, title: r.title, status: r.status, statusDetail: r.statusDetail, owner: r.owner, dueOn: r.dueOn, overdue: r.overdue, nextAction: r.nextAction, link: r.link }))
        : null,
      linkChanges: productChanges?.map((c) => ({ ...c, proposedBy: c.proposedById ?? c.proposedBy })) ?? null,
      rendered,
      improvements,
      people,
    },
    now
  )

  return {
    product: { id: product.id, handle: product.handle, title: product.title, status: product.status, priority: controls?.priority ?? DEFAULT_PRIORITY, hold, variantIds },
    pilot,
    workspace,
    commerce,
    geoBase,
  }
}
