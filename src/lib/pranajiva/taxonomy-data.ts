/**
 * PranaJiva taxonomy — reads and writes. The rules live in taxonomy.ts; this file only loads the
 * state, asks those rules, and writes the result with a change-log row in the same transaction.
 *
 * Tables: pranajiva.taxonomy_pillars, taxonomy_subgroups, taxonomy_pairs, product_placements,
 * taxonomy_changes (backend migration 1733100000000-PranajivaTaxonomy). OPS writes them directly,
 * as it does crossfriend.* and pranajiva.product_controls: they are OPS's own records, and no Medusa
 * service, hook or index reads them. The one product field written here is metadata.wellness_category,
 * kept equal to the home pillar's name (alignWellnessCategory).
 *
 * pranajiva.in reads these tables through the backend (GET /store/pranajiva/taxonomy) since the
 * switch-over on 14 Dec 2026; a save reaches the site within five minutes.
 */

import type { PoolClient } from "pg"

import { getDbPool } from "@/lib/db"
import { BRAND_FILTER } from "@/lib/pranajiva/catalogue"
import {
  addressBlockers,
  checkSlug,
  isHamper,
  namesOf,
  pairLabel,
  planPlacements,
  retireBlockers,
  slugify,
  TaxonomyError,
  unpairBlockers,
  type Pillar,
  type Placement,
  type PlacementInput,
  type Subgroup,
  type Taxonomy,
} from "@/lib/pranajiva/taxonomy"

export interface Actor {
  id: string
  email: string | null
}

export interface ChangeRow {
  at: string
  summary: string
  actor: string
}

type Db = Pick<PoolClient, "query">

/* ── Reads ───────────────────────────────────────────────────────────────────────────────────── */

export async function loadTaxonomy(db: Db = getDbPool()): Promise<Taxonomy> {
  const [pillars, subgroups, pairs, placements, products] = await Promise.all([
    db.query(`SELECT * FROM pranajiva.taxonomy_pillars ORDER BY display_order, name`),
    db.query(`SELECT * FROM pranajiva.taxonomy_subgroups ORDER BY display_order, name`),
    db.query(`SELECT pillar_id, subgroup_id, display_order FROM pranajiva.taxonomy_pairs`),
    db.query(`SELECT product_id, pillar_id, subgroup_id, is_home FROM pranajiva.product_placements`),
    db.query(
      `SELECT p.id, p.title, p.handle, p.status, pc.handle AS collection_handle, pc.title AS collection_title
         FROM product p
         LEFT JOIN product_collection pc ON pc.id = p.collection_id
        WHERE p.deleted_at IS NULL AND ${BRAND_FILTER}
        ORDER BY p.title`
    ),
  ])

  return {
    pillars: pillars.rows.map(
      (r): Pillar => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        tagline: r.tagline,
        description: r.description,
        icon: r.icon,
        bannerUrl: r.banner_url,
        seoTitle: r.seo_title,
        seoDescription: r.seo_description,
        displayOrder: r.display_order,
        isActive: r.is_active,
        showOnHomepage: r.show_on_homepage,
        showInNav: r.show_in_nav,
      })
    ),
    subgroups: subgroups.rows.map(
      (r): Subgroup => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        description: r.description,
        icon: r.icon,
        thumbnailUrl: r.thumbnail_url,
        seoTitle: r.seo_title,
        seoDescription: r.seo_description,
        displayOrder: r.display_order,
        isActive: r.is_active,
        showInNav: r.show_in_nav,
      })
    ),
    pairs: pairs.rows.map((r) => ({ pillarId: r.pillar_id, subgroupId: r.subgroup_id, displayOrder: r.display_order })),
    placements: placements.rows.map(
      (r): Placement => ({ productId: r.product_id, pillarId: r.pillar_id, subgroupId: r.subgroup_id, isHome: r.is_home })
    ),
    products: products.rows.map((r) => ({
      id: r.id,
      title: r.title,
      handle: r.handle,
      status: r.status,
      collectionHandle: r.collection_handle,
      collectionTitle: r.collection_title,
    })),
  }
}

/**
 * loadTaxonomy, or null while the tables don't exist yet (OPS deployed before the backend migration
 * ran). Pages show a "not set up yet" note instead of failing — the product page in particular must
 * keep working either way. Any other error still throws.
 */
export async function loadTaxonomyIfReady(): Promise<Taxonomy | null> {
  try {
    return await loadTaxonomy()
  } catch (e) {
    if ((e as { code?: string })?.code === "42P01") return null
    throw e
  }
}

export async function recentChanges(limit = 25): Promise<ChangeRow[]> {
  const { rows } = await getDbPool().query(
    `SELECT at, summary, COALESCE(actor_email, 'someone') AS actor
       FROM pranajiva.taxonomy_changes ORDER BY at DESC LIMIT $1`,
    [limit]
  )
  return rows.map((r) => ({ at: new Date(r.at).toISOString(), summary: r.summary, actor: r.actor }))
}

/* ── Writes ──────────────────────────────────────────────────────────────────────────────────── */

async function inTransaction<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
  const client = await getDbPool().connect()
  try {
    await client.query("BEGIN")
    const out = await fn(client)
    await client.query("COMMIT")
    return out
  } catch (e) {
    await client.query("ROLLBACK")
    throw e
  } finally {
    client.release()
  }
}

async function log(
  db: Db,
  by: Actor,
  entity: "pillar" | "subgroup" | "pair" | "placement",
  key: string,
  action: string,
  summary: string,
  before: unknown,
  after: unknown
) {
  await db.query(
    `INSERT INTO pranajiva.taxonomy_changes (entity, entity_key, action, summary, before, after, actor_id, actor_email)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [entity, key, action, summary, before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after), by.id, by.email]
  )
}

function text(v: FormDataEntryValue | null | undefined, max: number, label: string): string | null {
  const s = String(v ?? "").trim()
  if (!s) return null
  if (s.length > max) throw new TaxonomyError(`${label} is too long — keep it under ${max} characters.`)
  return s
}

function url(v: FormDataEntryValue | null | undefined, label: string): string | null {
  const s = String(v ?? "").trim()
  if (!s) return null
  if (!/^https:\/\/\S+$/.test(s)) throw new TaxonomyError(`${label} must be a full https:// link.`)
  return s
}

function order(v: FormDataEntryValue | null | undefined): number | null {
  const n = parseInt(String(v ?? ""), 10)
  return Number.isFinite(n) ? n : null
}

const KINDS = {
  pillar: { table: "pranajiva.taxonomy_pillars", label: "Pillar" },
  subgroup: { table: "pranajiva.taxonomy_subgroups", label: "Sub-group" },
} as const

export type Kind = keyof typeof KINDS

/** Add a pillar or sub-group at the end of the order. The slug defaults to one made from the name. */
export async function addEntry(kind: Kind, form: FormData, by: Actor): Promise<string> {
  const { table, label } = KINDS[kind]
  const name = text(form.get("name"), 80, "Name")
  if (!name) throw new TaxonomyError(`${label} needs a name.`)

  return inTransaction(async (db) => {
    const taken = (await db.query(`SELECT slug FROM ${table}`)).rows.map((r) => r.slug as string)
    const slug = checkSlug(String(form.get("slug") ?? "").trim() || slugify(name), taken, label)
    const next = (await db.query(`SELECT COALESCE(MAX(display_order), 0) + 1 AS n FROM ${table}`)).rows[0].n
    const { rows } = await db.query(
      `INSERT INTO ${table} (slug, name, display_order, updated_by) VALUES ($1, $2, $3, $4) RETURNING id`,
      [slug, name, next, by.id]
    )
    await log(db, by, kind, rows[0].id, "add", `Added ${label.toLowerCase()} ${name} (/${slug})`, null, { slug, name })
    return `${name} added.`
  })
}

/**
 * Save a pillar's or sub-group's details.
 *
 * pranajiva.in reads the taxonomy (switch-over, 14 Dec 2026), so the slug is a live web address.
 * It can change only while no live product is shown under it; after that the old address would be
 * a dead link in Google. A renamed pillar also renames the category label on its products.
 */
export async function updateEntry(kind: Kind, id: string, form: FormData, by: Actor): Promise<string> {
  const { table, label } = KINDS[kind]
  const name = text(form.get("name"), 80, "Name")
  if (!name) throw new TaxonomyError(`${label} needs a name.`)

  return inTransaction(async (db) => {
    const before = (await db.query(`SELECT * FROM ${table} WHERE id = $1 FOR UPDATE`, [id])).rows[0]
    if (!before) throw new TaxonomyError(`That ${label.toLowerCase()} no longer exists. Reload the page.`)
    const taken = (await db.query(`SELECT slug FROM ${table} WHERE id <> $1`, [id])).rows.map((r) => r.slug as string)
    const slug = checkSlug(String(form.get("slug") ?? "").trim() || before.slug, taken, label)
    if (slug !== before.slug) {
      const blockers = addressBlockers(await loadTaxonomy(db), kind, id)
      if (blockers.length) {
        throw new TaxonomyError(
          `The web address of ${before.name} can't change while live products are shown on it (${namesOf(blockers)}): ` +
            `/${before.slug} is already linked and in Google. Change the name instead; the address can stay.`
        )
      }
    }

    const common = {
      name,
      slug,
      description: text(form.get("description"), 2000, "Description"),
      icon: text(form.get("icon"), 16, "Icon"),
      seo_title: text(form.get("seoTitle"), 80, "SEO title"),
      seo_description: text(form.get("seoDescription"), 200, "SEO description"),
      display_order: order(form.get("displayOrder")) ?? before.display_order,
      show_in_nav: form.get("showInNav") === "on",
    }
    const extra =
      kind === "pillar"
        ? {
            tagline: text(form.get("tagline"), 160, "Tagline"),
            banner_url: url(form.get("bannerUrl"), "Banner image"),
            show_on_homepage: form.get("showOnHomepage") === "on",
          }
        : { thumbnail_url: url(form.get("thumbnailUrl"), "Thumbnail image") }
    const fields: Record<string, unknown> = { ...common, ...extra }

    const cols = Object.keys(fields)
    await db.query(
      `UPDATE ${table} SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(", ")},
              updated_at = NOW(), updated_by = $${cols.length + 1}
        WHERE id = $${cols.length + 2}`,
      [...cols.map((c) => fields[c]), by.id, id]
    )
    const changed = cols.filter((c) => JSON.stringify(before[c] ?? null) !== JSON.stringify(fields[c] ?? null))
    if (kind === "pillar" && changed.includes("name")) await alignWellnessCategory(db, null)
    if (changed.length) {
      const pick = (o: Record<string, unknown>) => Object.fromEntries(changed.map((c) => [c, o[c] ?? null]))
      await log(db, by, kind, id, "update", `Edited ${label.toLowerCase()} ${name}: ${changed.join(", ").replace(/_/g, " ")}`, pick(before), pick(fields))
    }
    return changed.length ? `${name} saved.` : "No changes to save."
  })
}

/** Retire or bring back. Retiring is refused while a live product's home depends on it. */
export async function setEntryActive(kind: Kind, id: string, active: boolean, by: Actor): Promise<string> {
  const { table, label } = KINDS[kind]
  return inTransaction(async (db) => {
    const row = (await db.query(`SELECT name, is_active FROM ${table} WHERE id = $1 FOR UPDATE`, [id])).rows[0]
    if (!row) throw new TaxonomyError(`That ${label.toLowerCase()} no longer exists. Reload the page.`)
    if (row.is_active === active) return active ? `${row.name} is already active.` : `${row.name} is already retired.`
    if (!active) {
      const blockers = retireBlockers(await loadTaxonomy(db), kind, id)
      if (blockers.length) {
        throw new TaxonomyError(
          `${row.name} is the home of live products: ${namesOf(blockers)}. Give them another home first.`
        )
      }
    }
    await db.query(`UPDATE ${table} SET is_active = $1, updated_at = NOW(), updated_by = $2 WHERE id = $3`, [active, by.id, id])
    await log(db, by, kind, id, active ? "restore" : "retire", `${active ? "Brought back" : "Retired"} ${label.toLowerCase()} ${row.name}`, { is_active: !active }, { is_active: active })
    return active ? `${row.name} is back.` : `${row.name} retired. Its pairings and placements are kept.`
  })
}

/** Tick or untick a pillar × sub-group pair. Unticking is refused while any product is placed there. */
export async function setPair(pillarId: string, subgroupId: string, on: boolean, by: Actor): Promise<string> {
  return inTransaction(async (db) => {
    const t = await loadTaxonomy(db)
    const label = pairLabel(t, pillarId, subgroupId)
    if (!label) throw new TaxonomyError("That pillar or sub-group no longer exists. Reload the page.")
    const exists = t.pairs.some((p) => p.pillarId === pillarId && p.subgroupId === subgroupId)

    if (on) {
      if (exists) return `${label} is already paired.`
      const next = (
        await db.query(
          `SELECT COALESCE(MAX(display_order), 0) + 1 AS n FROM pranajiva.taxonomy_pairs WHERE pillar_id = $1`,
          [pillarId]
        )
      ).rows[0].n
      await db.query(
        `INSERT INTO pranajiva.taxonomy_pairs (pillar_id, subgroup_id, display_order, updated_by) VALUES ($1, $2, $3, $4)
         ON CONFLICT (pillar_id, subgroup_id) DO NOTHING`,
        [pillarId, subgroupId, next, by.id]
      )
      await log(db, by, "pair", `${pillarId}|${subgroupId}`, "add", `Paired ${label}`, null, { pillarId, subgroupId })
      return `${label} paired.`
    }

    if (!exists) return `${label} is already unpaired.`
    const blockers = unpairBlockers(t, pillarId, subgroupId)
    if (blockers.length) {
      throw new TaxonomyError(`Products are placed in ${label}: ${namesOf(blockers)}. Move them first.`)
    }
    await db.query(`DELETE FROM pranajiva.taxonomy_pairs WHERE pillar_id = $1 AND subgroup_id = $2`, [pillarId, subgroupId])
    await log(db, by, "pair", `${pillarId}|${subgroupId}`, "remove", `Unpaired ${label}`, { pillarId, subgroupId }, null)
    return `${label} unpaired.`
  })
}

/**
 * Keep each product's metadata.wellness_category equal to its home pillar's name.
 *
 * The storefront shows that field as the category label on product cards, the cart and the product
 * page, and it is frozen onto cart lines. It is written here, in the same transaction as the
 * placement or the pillar rename, so it cannot drift; the catalogue editor shows it read-only.
 * Products with no home keep whatever they had (hampers: "Gifting").
 */
async function alignWellnessCategory(db: Db, productIds: string[] | null): Promise<void> {
  await db.query(
    `UPDATE product p
        SET metadata = jsonb_set(COALESCE(p.metadata, '{}'::jsonb), '{wellness_category}', to_jsonb(tp.name::text))
       FROM pranajiva.product_placements pl
       JOIN pranajiva.taxonomy_pillars tp ON tp.id = pl.pillar_id
      WHERE pl.product_id = p.id AND pl.is_home
        AND ($1::text[] IS NULL OR p.id = ANY($1::text[]))
        AND COALESCE(p.metadata->>'wellness_category', '') <> tp.name`,
    [productIds]
  )
}

/** Replace one product's placements with what the form sent, after the rules in planPlacements. */
async function writePlacements(db: Db, t: Taxonomy, productId: string, input: PlacementInput, by: Actor): Promise<boolean> {
  const product = t.products.find((p) => p.id === productId)
  if (!product) throw new TaxonomyError("That product is not a PranaJiva product, or no longer exists.")
  const next = planPlacements(t, product, input)
  const before = t.placements.filter((p) => p.productId === productId)

  const describe = (list: Placement[]) =>
    list
      .slice()
      .sort((a, b) => Number(b.isHome) - Number(a.isHome))
      .map((p) => `${p.isHome ? "home " : "also "}${pairLabel(t, p.pillarId, p.subgroupId) ?? "?"}`)
  const was = describe(before)
  const now = describe(next)
  if (JSON.stringify(was.slice().sort()) === JSON.stringify(now.slice().sort())) return false

  await db.query(`DELETE FROM pranajiva.product_placements WHERE product_id = $1`, [productId])
  for (const [i, p] of next.entries()) {
    await db.query(
      `INSERT INTO pranajiva.product_placements (product_id, pillar_id, subgroup_id, is_home, display_order, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [p.productId, p.pillarId, p.subgroupId, p.isHome, i, by.id]
    )
  }
  await alignWellnessCategory(db, [productId])
  await log(
    db,
    by,
    "placement",
    productId,
    "set",
    `${product.title}: ${now.length ? now.join("; ") : "no placements"}`,
    was,
    now
  )
  return true
}

export async function savePlacements(productId: string, input: PlacementInput, by: Actor): Promise<string> {
  return inTransaction(async (db) => {
    await db.query(`SELECT pg_advisory_xact_lock(hashtext('pranajiva.product_placements'))`)
    const t = await loadTaxonomy(db)
    const changed = await writePlacements(db, t, productId, input, by)
    return changed ? "Placement saved. The website shows it within five minutes." : "No changes to save."
  })
}

/**
 * Give several products the same home in one go. Each keeps its "also in" places, minus the new home
 * itself. Hampers in the selection are skipped and reported, not refused, so one stray tick doesn't
 * undo the rest.
 */
export async function bulkSetHome(productIds: string[], home: string, by: Actor): Promise<string> {
  const ids = [...new Set(productIds.filter(Boolean))]
  if (!ids.length) throw new TaxonomyError("Tick at least one product.")
  if (!home) throw new TaxonomyError("Choose the home to give them.")

  return inTransaction(async (db) => {
    await db.query(`SELECT pg_advisory_xact_lock(hashtext('pranajiva.product_placements'))`)
    const t = await loadTaxonomy(db)
    let changed = 0
    const skipped: string[] = []
    for (const id of ids) {
      const product = t.products.find((p) => p.id === id)
      if (!product) throw new TaxonomyError("One of those products is not a PranaJiva product. Reload the page.")
      if (isHamper(product)) {
        skipped.push(product.title)
        continue
      }
      const alsoIn = t.placements
        .filter((p) => p.productId === id && !p.isHome)
        .map((p) => `${p.pillarId}|${p.subgroupId}`)
        .filter((k) => k !== home)
      if (await writePlacements(db, t, id, { home, alsoIn }, by)) changed++
    }
    const note = skipped.length ? ` Skipped gift hampers: ${skipped.join(", ")}.` : ""
    return `${changed} product${changed === 1 ? "" : "s"} updated.${note}`
  })
}
