/**
 * Reads and writes behind OPS › PranaJiva › Ingredient links (Sprint 8 Phase B).
 *
 * ── Why OPS writes these tables itself ────────────────────────────────────────────────────────
 * The links are OPS's own editorial decision about two public pages, not a Medusa product fact, so
 * they are written here directly (the product_controls and print-kit precedent). Product writes
 * still go through the backend; nothing here touches a product row. The storefront reads the
 * approved rows through the backend (/store/pranajiva/ingredient-links).
 *
 * ── Approval ──────────────────────────────────────────────────────────────────────────────────
 * OPS has no roles (deferred, 9 Dec 2026), so the permission is an allowlist:
 * pranajiva.link_approvers. Anyone signed in can propose, refresh or withdraw a draft; only a listed
 * approver can approve or reject. Approving your own proposal is allowed and recorded as
 * self-approved, so the history shows it. Approval is refused when:
 *   - the link changed since the draft was previewed (refresh the preview first),
 *   - the page registry (guides and holds, from the storefront) cannot be read — fail closed,
 *   - the change would alter a held page, or the product is on a measurement hold.
 * Decided changes cannot be edited or deleted (database trigger).
 */

import { getDbPool } from "@/lib/db"
import { BRAND_FILTER } from "@/lib/pranajiva/catalogue"
import {
  applyProposal,
  checkProposal,
  linesOf,
  parseRegistry,
  previewProposal,
  type Link,
  type LinkProduct,
  type Preview,
  type Proposal,
  type Registry,
} from "@/lib/pranajiva/ingredient-links"

const SITE_URL = () => (process.env.PRANAJIVA_SITE_URL || "https://pranajiva.in").replace(/\/+$/, "")
export const REGISTRY_URL = () => `${SITE_URL()}/feeds/ingredient-registry.json`

export interface Actor {
  id: string
  email: string
}

export interface StoredLink extends Link {
  id: string
  renderedChangedAt: string | null
  updatedAt: string
}

export interface StoredChange {
  id: string
  action: "add" | "update" | "remove" | "anchor"
  productId: string
  guide: string
  listedName: string | null
  variantIds: string[] | null
  note: string | null
  state: "draft" | "approved" | "rejected" | "withdrawn"
  preview: Preview | null
  base: { listedName: string; variantIds: string[] | null; state: string } | null
  proposedBy: string
  proposedById: string | null
  proposedAt: string
  decidedBy: string | null
  decidedAt: string | null
  decisionNote: string | null
  selfApproved: boolean | null
}

export async function linksReady(): Promise<boolean> {
  const { rows } = await getDbPool().query<{ t: string | null }>(`SELECT to_regclass('pranajiva.ingredient_links')::text AS t`)
  return Boolean(rows[0]?.t)
}

/** Guides and holds from the storefront. null: unreadable — previews are unavailable and approval refused. */
export async function loadRegistry(): Promise<Registry | null> {
  try {
    const res = await fetch(REGISTRY_URL(), { cache: "no-store", signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return null
    return parseRegistry(await res.json())
  } catch {
    return null
  }
}

export async function loadLinkProducts(): Promise<LinkProduct[]> {
  const { rows } = await getDbPool().query(
    `SELECT p.id, p.handle, p.title, p.status, p.metadata->'ingredients' AS ingredients,
            COALESCE(json_agg(json_build_object('id', v.id, 'sku', v.sku, 'title', v.title) ORDER BY v.variant_rank, v.created_at)
                     FILTER (WHERE v.id IS NOT NULL), '[]') AS variants
       FROM product p
       LEFT JOIN product_variant v ON v.product_id = p.id AND v.deleted_at IS NULL
      WHERE p.deleted_at IS NULL AND ${BRAND_FILTER}
      GROUP BY p.id
      ORDER BY p.created_at`
  )
  return rows.map((r) => ({
    id: r.id,
    handle: r.handle,
    title: r.title,
    status: r.status,
    lines: linesOf(r.ingredients),
    variants: r.variants,
  }))
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a pranajiva.ingredient_links row
const toLink = (r: any): StoredLink => ({
  id: r.id,
  productId: r.product_id,
  guide: r.guide_slug,
  listedName: r.listed_name,
  variantIds: r.variant_ids ?? null,
  state: r.state,
  renderedChangedAt: r.rendered_changed_at ? new Date(r.rendered_changed_at).toISOString() : null,
  updatedAt: new Date(r.updated_at).toISOString(),
})

export async function loadLinks(): Promise<StoredLink[]> {
  const { rows } = await getDbPool().query(`SELECT * FROM pranajiva.ingredient_links ORDER BY created_at, guide_slug`)
  return rows.map(toLink)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a pranajiva.ingredient_link_changes row
const toChange = (r: any): StoredChange => ({
  id: r.id,
  action: r.action,
  productId: r.product_id,
  guide: r.guide_slug,
  listedName: r.listed_name,
  variantIds: r.variant_ids ?? null,
  note: r.note,
  state: r.state,
  preview: r.preview ?? null,
  base: r.base_link ?? null,
  proposedBy: r.proposed_by,
  proposedById: r.proposed_by_id,
  proposedAt: new Date(r.proposed_at).toISOString(),
  decidedBy: r.decided_by,
  decidedAt: r.decided_at ? new Date(r.decided_at).toISOString() : null,
  decisionNote: r.decision_note,
  selfApproved: r.self_approved,
})

export async function loadChanges(limit = 200): Promise<StoredChange[]> {
  const { rows } = await getDbPool().query(
    `SELECT * FROM pranajiva.ingredient_link_changes ORDER BY (state = 'draft') DESC, proposed_at DESC LIMIT $1`,
    [limit]
  )
  return rows.map(toChange)
}

export async function loadApprovers(): Promise<Array<{ id: string; email: string | null; name: string | null; addedBy: string; addedAt: string }>> {
  const { rows } = await getDbPool().query(
    `SELECT a.ops_user_id, a.added_by, a.added_at, u.email, u.name
       FROM pranajiva.link_approvers a LEFT JOIN baker_network.ops_users u ON u.id = a.ops_user_id
      ORDER BY a.added_at`
  )
  return rows.map((r) => ({ id: r.ops_user_id, email: r.email, name: r.name, addedBy: r.added_by, addedAt: new Date(r.added_at).toISOString() }))
}

/** Products on a measurement hold (pranajiva.product_controls.save_hold): their links do not change either. */
async function heldProducts(db: { query: (q: string, v?: unknown[]) => Promise<{ rows: Array<Record<string, string>> }> }): Promise<Map<string, string>> {
  const { rows: ready } = await db.query(`SELECT to_regclass('pranajiva.product_controls')::text AS t`)
  if (!ready[0]?.t) throw new Error("Catalogue controls are not set up, so measurement holds cannot be checked.")
  const { rows } = await db.query(`SELECT product_id, save_hold FROM pranajiva.product_controls WHERE save_hold IS NOT NULL`)
  return new Map(rows.map((r) => [r.product_id, r.save_hold]))
}

const baseOf = (links: Link[], p: { productId: string; guide: string }) => {
  const l = links.find((x) => x.productId === p.productId && x.guide === p.guide)
  return l ? { listedName: l.listedName, variantIds: l.variantIds, state: l.state } : null
}

const sameBase = (a: StoredChange["base"], b: StoredChange["base"]) =>
  JSON.stringify(a && { n: a.listedName, v: a.variantIds ? [...a.variantIds].sort() : null, s: a.state }) ===
  JSON.stringify(b && { n: b.listedName, v: b.variantIds ? [...b.variantIds].sort() : null, s: b.state })

/* Compared field by field: Postgres stores the preview as jsonb, which does not keep key order. */
const samePages = (a: Preview["pages"], b: Preview["pages"]) =>
  a.length === b.length &&
  a.every((d, i) => d.path === b[i].path && JSON.stringify(d.before) === JSON.stringify(b[i].before) && JSON.stringify(d.after) === JSON.stringify(b[i].after))

export class LinkError extends Error {}

/** A new draft with its preview. Returns its id. */
export async function proposeChange(p: Proposal, note: string, by: Actor): Promise<{ id: string; preview: Preview }> {
  const [links, products, registry] = await Promise.all([loadLinks(), loadLinkProducts(), loadRegistry()])
  if (!registry) throw new LinkError("The page registry on pranajiva.in could not be read, so no preview can be made. Try again shortly.")
  const problem = checkProposal(p, links, products, registry)
  if (problem) throw new LinkError(problem)
  const held = await heldProducts(getDbPool())
  if (held.has(p.productId)) throw new LinkError(`This product is on a measurement hold, so its links stay as they are: ${held.get(p.productId)}`)
  const preview = previewProposal(p, links, products, registry)
  const current = links.find((l) => l.productId === p.productId && l.guide === p.guide)
  try {
    const { rows } = await getDbPool().query(
      `INSERT INTO pranajiva.ingredient_link_changes
         (action, product_id, guide_slug, listed_name, variant_ids, note, state, base_link, preview, proposed_by, proposed_by_id)
       VALUES ($1, $2, $3, $4, $5, $6, 'draft', $7, $8, $9, $10) RETURNING id`,
      [
        p.action,
        p.productId,
        p.guide,
        p.action === "remove" ? current?.listedName ?? null : p.listedName?.trim() ?? null,
        p.action === "remove" ? current?.variantIds ?? null : p.variantIds,
        note.trim().slice(0, 1000) || null,
        JSON.stringify(baseOf(links, p)),
        JSON.stringify(preview),
        by.email,
        by.id,
      ]
    )
    return { id: rows[0].id, preview }
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new LinkError("There is already a draft for this product and guide. Approve, reject or withdraw it first.")
    throw e
  }
}

const proposalOf = (c: StoredChange): Proposal => ({
  action: c.action as Proposal["action"],
  productId: c.productId,
  guide: c.guide,
  listedName: c.listedName,
  variantIds: c.variantIds,
})

/** Re-reads the current links and catalogue into a draft's base and preview. */
export async function refreshPreview(changeId: string): Promise<Preview> {
  const [links, products, registry] = await Promise.all([loadLinks(), loadLinkProducts(), loadRegistry()])
  if (!registry) throw new LinkError("The page registry on pranajiva.in could not be read, so no preview can be made. Try again shortly.")
  const { rows } = await getDbPool().query(`SELECT * FROM pranajiva.ingredient_link_changes WHERE id = $1`, [changeId])
  if (!rows[0] || rows[0].state !== "draft") throw new LinkError("That draft is no longer open.")
  const c = toChange(rows[0])
  const problem = checkProposal(proposalOf(c), links, products, registry)
  if (problem) throw new LinkError(`${problem} Withdraw this draft.`)
  const preview = previewProposal(proposalOf(c), links, products, registry)
  await getDbPool().query(
    `UPDATE pranajiva.ingredient_link_changes SET base_link = $2, preview = $3 WHERE id = $1 AND state = 'draft'`,
    [changeId, JSON.stringify(baseOf(links, c)), JSON.stringify(preview)]
  )
  return preview
}

export async function withdrawChange(changeId: string, by: Actor, note: string): Promise<void> {
  const { rowCount } = await getDbPool().query(
    `UPDATE pranajiva.ingredient_link_changes
        SET state = 'withdrawn', decided_by = $2, decided_by_id = $3, decided_at = NOW(), decision_note = $4
      WHERE id = $1 AND state = 'draft'`,
    [changeId, by.email, by.id, note.trim().slice(0, 1000) || null]
  )
  if (!rowCount) throw new LinkError("That draft is no longer open.")
}

export async function isApprover(userId: string): Promise<boolean> {
  const { rows } = await getDbPool().query(`SELECT 1 FROM pranajiva.link_approvers WHERE ops_user_id = $1`, [userId])
  return rows.length > 0
}

/**
 * Approve or reject a draft. Approval applies it to the live links in the same transaction, moves
 * the rendered-change date when a public page changes, and returns the pages to tell search
 * engines about (the caller queues them through the backend's IndexNow flow).
 */
export async function decideChange(
  changeId: string,
  decision: "approve" | "reject",
  note: string,
  by: Actor
): Promise<{ pages: string[]; selfApproved: boolean }> {
  const registry = decision === "approve" ? await loadRegistry() : null
  if (decision === "approve" && !registry) {
    throw new LinkError("The page registry on pranajiva.in could not be read, so holds cannot be checked. Nothing was approved.")
  }
  const client = await getDbPool().connect()
  try {
    await client.query("BEGIN")
    /* One decision at a time: two approvals touching the same guide must not both pass their checks. */
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('pranajiva.ingredient_links'))`)
    const { rows: allowed } = await client.query(`SELECT 1 FROM pranajiva.link_approvers WHERE ops_user_id = $1`, [by.id])
    if (!allowed.length) throw new LinkError("You are not on the ingredient-link approver list. Ask the owner to add you.")
    const { rows } = await client.query(`SELECT * FROM pranajiva.ingredient_link_changes WHERE id = $1 FOR UPDATE`, [changeId])
    if (!rows[0] || rows[0].state !== "draft") throw new LinkError("That draft is no longer open.")
    const c = toChange(rows[0])
    const selfApproved = c.proposedById === by.id

    if (decision === "reject") {
      await client.query(
        `UPDATE pranajiva.ingredient_link_changes
            SET state = 'rejected', decided_by = $2, decided_by_id = $3, decided_at = NOW(), decision_note = $4, self_approved = $5
          WHERE id = $1`,
        [changeId, by.email, by.id, note.trim().slice(0, 1000) || null, selfApproved]
      )
      await client.query("COMMIT")
      return { pages: [], selfApproved }
    }

    const { rows: linkRows } = await client.query(`SELECT * FROM pranajiva.ingredient_links ORDER BY created_at, guide_slug`)
    const links = linkRows.map(toLink)
    if (!sameBase(c.base, baseOf(links, c)) || !c.preview) {
      throw new LinkError("This link changed after the draft was previewed. Refresh the preview, check it, then approve.")
    }
    const products = await loadLinkProducts()
    const problem = checkProposal(proposalOf(c), links, products, registry!)
    if (problem) throw new LinkError(problem)
    const held = await heldProducts(client)
    if (held.has(c.productId)) throw new LinkError(`This product is on a measurement hold: ${held.get(c.productId)}`)
    const preview = previewProposal(proposalOf(c), links, products, registry!)
    if (preview.held.length) {
      throw new LinkError(`This would change a held page (${preview.held.join(", ")}). Held pages stay as they are until their review.`)
    }
    if (!samePages(preview.pages, c.preview.pages)) {
      throw new LinkError("The pages this change affects are different from the preview (the catalogue changed). Refresh the preview, check it, then approve.")
    }

    const next = applyProposal(links, proposalOf(c)).find((l) => l.productId === c.productId && l.guide === c.guide)!
    const rendered = preview.pages.length > 0
    await client.query(
      `INSERT INTO pranajiva.ingredient_links (product_id, guide_slug, listed_name, variant_ids, state, approved_change_id, rendered_changed_at)
       VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $7 THEN NOW() ELSE NULL END)
       ON CONFLICT (product_id, guide_slug) DO UPDATE
          SET listed_name = EXCLUDED.listed_name, variant_ids = EXCLUDED.variant_ids, state = EXCLUDED.state,
              approved_change_id = EXCLUDED.approved_change_id, updated_at = NOW(),
              rendered_changed_at = CASE WHEN $7 THEN NOW() ELSE pranajiva.ingredient_links.rendered_changed_at END`,
      [c.productId, c.guide, next.listedName, next.variantIds, next.state, c.id, rendered]
    )
    await client.query(
      `UPDATE pranajiva.ingredient_link_changes
          SET state = 'approved', decided_by = $2, decided_by_id = $3, decided_at = NOW(), decision_note = $4,
              self_approved = $5, preview = $6
        WHERE id = $1`,
      [changeId, by.email, by.id, note.trim().slice(0, 1000) || null, selfApproved, JSON.stringify(preview)]
    )
    await client.query("COMMIT")
    return { pages: preview.pages.map((d) => d.path), selfApproved }
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {})
    throw e
  } finally {
    client.release()
  }
}

/**
 * A product shown on a held guide is part of that guide's page: its title, photo, price, sizes,
 * status and the ingredient line it is listed under all print there. So while a guide is held, a
 * write to any product it lists is refused — the same rule a held product page has, applied to the
 * guide. Packed weight and priority do not print on the guide and are not checked.
 *
 * Fails closed: a product with approved links cannot be saved while the hold list on pranajiva.in
 * cannot be read. A product with no links never needs it.
 */
export async function assertNotOnHeldGuide(productId: string): Promise<void> {
  const links = (await loadLinks()).filter((l) => l.productId === productId && l.state === "active")
  if (!links.length) return
  const registry = await loadRegistry()
  if (!registry) {
    throw new LinkError("This product has ingredient-guide links, and the hold list on pranajiva.in could not be read, so the save was not sent. Try again shortly.")
  }
  /* Any active link to a held guide counts, not only what renders today: publishing a draft, or
     renaming a line back to its listed name, would otherwise add this product to the held page. */
  const held = registry.holds.guidePages.filter((slug) => links.some((l) => l.guide === slug))
  if (held.length) {
    const product = (await loadLinkProducts()).find((p) => p.id === productId)
    const names = held.map((slug) => registry.guides.find((g) => g.slug === slug)?.name ?? slug).join(", ")
    throw new LinkError(
      `${product?.title ?? "This product"} is linked to the ${names} guide, which is held until its review. Changing the product could change that page, so nothing was saved.`
    )
  }
}
