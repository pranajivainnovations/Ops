/**
 * PranaJiva homepage — reads and writes. The rules are in homepage.ts; this file loads state, asks
 * those rules, and writes with a change-log row in the same transaction.
 *
 * Tables (backend migration 1733300000000-PranajivaHomepageHampers): pranajiva.homepage_versions,
 * homepage_changes. OPS writes them directly, as it does the taxonomy. pranajiva.in reads the
 * published version through GET /store/pranajiva/homepage; a publish shows on the site within five
 * minutes. A draft can be seen first at pranajiva.in/preview/homepage/<id>.
 */

import { randomBytes } from "node:crypto"

import { getDbPool } from "@/lib/db"
import { BRAND_FILTER } from "@/lib/pranajiva/catalogue"
import { assertActiveOpsUser } from "@/lib/pranajiva/ops-user"
import {
  canPublish,
  DEFAULT_CONFIG,
  describeChanges,
  normaliseConfig,
  validateConfig,
  type CatalogueEntry,
  type HomepageConfig,
  type Issue,
} from "@/lib/pranajiva/homepage"

export interface Actor {
  id: string
  email: string | null
}

export class HomepageError extends Error {}

export interface VersionRow {
  id: string
  state: "draft" | "published" | "archived"
  note: string | null
  createdAt: string
  createdBy: string | null
  publishedAt: string | null
  publishedBy: string | null
  /** The draft's private preview link while its token is valid; the live page needs none. Null otherwise. */
  previewUrl: string | null
}

export interface HomepageState {
  /** What the editor opens: the newest draft if there is one, else the published version, else the defaults. */
  config: HomepageConfig
  editingId: string | null
  editingState: "draft" | "published" | "new"
  /** Preview link of the draft being edited, while valid. */
  editingPreviewUrl: string | null
  published: VersionRow | null
  versions: VersionRow[]
  changes: { at: string; summary: string; actor: string }[]
}

const SITE_URL = () => (process.env.PRANAJIVA_SITE_URL || "https://pranajiva.in").replace(/\/+$/, "")
/**
 * A preview address. Unpublished versions are private: pranajiva.in shows one only with its random
 * token, until the token expires (PREVIEW_DAYS), and never lets search engines index it.
 */
export const previewUrl = (id: string, token?: string | null) =>
  `${SITE_URL()}/preview/homepage/${id}${token ? `?t=${encodeURIComponent(token)}` : ""}`

const PREVIEW_DAYS = 14
const newToken = () => randomBytes(24).toString("base64url")


export async function homepageReady(): Promise<boolean> {
  const { rows } = await getDbPool().query<{ t: string | null }>(`SELECT to_regclass('pranajiva.homepage_versions')::text AS t`)
  return Boolean(rows[0]?.t)
}

interface DbVersion {
  id: string
  state: VersionRow["state"]
  note: string | null
  created_at: Date | string
  created_email: string | null
  published_at: Date | string | null
  published_by: string | null
  preview_token: string | null
  preview_expires_at: Date | string | null
}

const liveToken = (r: DbVersion) =>
  r.preview_token && r.preview_expires_at && new Date(r.preview_expires_at) > new Date() ? r.preview_token : null

const toRow = (r: DbVersion): VersionRow => ({
  id: r.id,
  state: r.state,
  note: r.note,
  createdAt: new Date(r.created_at).toISOString(),
  createdBy: r.created_email,
  publishedAt: r.published_at ? new Date(r.published_at).toISOString() : null,
  publishedBy: r.published_by,
  previewUrl: r.state === "published" ? previewUrl(r.id) : liveToken(r) ? previewUrl(r.id, liveToken(r)) : null,
})

export async function loadHomepage(): Promise<HomepageState> {
  const db = getDbPool()
  const [versions, changes] = await Promise.all([
    db.query(`SELECT id, state, note, created_at, created_email, published_at, published_by, config,
                     preview_token, preview_expires_at
                FROM pranajiva.homepage_versions ORDER BY created_at DESC LIMIT 30`),
    db.query(`SELECT created_at, summary, actor_email FROM pranajiva.homepage_changes ORDER BY created_at DESC LIMIT 25`),
  ])
  const published = versions.rows.find((r) => r.state === "published") ?? null
  const latestDraft = versions.rows.find((r) => r.state === "draft") ?? null
  /* A draft older than the published version was superseded; the editor opens what is live. */
  const draft = latestDraft && (!published || new Date(latestDraft.created_at) > new Date(published.created_at)) ? latestDraft : null
  const editing = draft ?? published

  return {
    config: normaliseConfig(editing?.config ?? DEFAULT_CONFIG),
    editingId: editing?.id ?? null,
    editingState: draft ? "draft" : published ? "published" : "new",
    editingPreviewUrl: draft ? toRow(draft).previewUrl : null,
    published: published ? toRow(published) : null,
    versions: versions.rows.map(toRow),
    changes: changes.rows.map((r) => ({
      at: new Date(r.created_at).toISOString(),
      summary: r.summary,
      actor: r.actor_email ?? "unknown",
    })),
  }
}

/** Every PranaJiva product, for the pickers and for validation. */
export async function homepageCatalogue(): Promise<CatalogueEntry[]> {
  const { rows } = await getDbPool().query(
    `SELECT p.handle, p.title, p.status, pc.handle AS collection_handle,
            COALESCE((SELECT json_agg(json_build_object('id', v.id, 'title', v.title) ORDER BY v.variant_rank NULLS LAST, v.created_at)
                        FROM product_variant v WHERE v.product_id = p.id AND v.deleted_at IS NULL), '[]') AS variants
       FROM product p
       LEFT JOIN product_collection pc ON pc.id = p.collection_id
      WHERE p.deleted_at IS NULL AND ${BRAND_FILTER}
      ORDER BY p.title`
  )
  return rows.map((r) => ({
    handle: r.handle,
    title: String(r.title ?? "").replace(/^PranaJiva\s+/i, ""),
    published: r.status === "published",
    isHamper: r.collection_handle === "gift-hampers",
    variants: r.variants,
  }))
}

/**
 * Published Knowledge Center articles, from the site's own public list. Null when it cannot be
 * read, so validation can say so instead of blocking a publish on a network hiccup.
 */
export async function publishedArticles(): Promise<{ slug: string; title: string }[] | null> {
  try {
    const res = await fetch(`${SITE_URL()}/api/knowledge-center`, { cache: "no-store", signal: AbortSignal.timeout(8000) })
    if (!res.ok) return null
    const data = await res.json()
    const list: { slug?: string | { current?: string }; title?: unknown }[] = Array.isArray(data?.articles) ? data.articles : []
    return list
      .map((a) => ({ slug: typeof a.slug === "string" ? a.slug : a.slug?.current, title: String(a.title ?? "") }))
      .filter((a): a is { slug: string; title: string } => typeof a.slug === "string" && a.slug.length > 0)
  } catch {
    return null
  }
}

export async function checkConfig(config: HomepageConfig): Promise<Issue[]> {
  const [catalogue, articles] = await Promise.all([homepageCatalogue(), publishedArticles()])
  return validateConfig(config, catalogue, articles ? new Set(articles.map((a) => a.slug)) : null)
}

async function currentConfig(): Promise<HomepageConfig> {
  const { rows } = await getDbPool().query(`SELECT config FROM pranajiva.homepage_versions WHERE state = 'published' LIMIT 1`)
  return normaliseConfig(rows[0]?.config ?? DEFAULT_CONFIG)
}

/** Saves the editor's document as a new draft. Nothing changes on the site. Returns the draft id. */
export async function saveDraft(raw: unknown, note: string, by: Actor): Promise<{ id: string; message: string; previewUrl: string }> {
  await assertActiveOpsUser(by.id)
  const config = normaliseConfig(raw)
  const token = newToken()
  const before = await currentConfig()
  const changed = describeChanges(before, config)
  const client = await getDbPool().connect()
  try {
    await client.query("BEGIN")
    const { rows } = await client.query(
      `INSERT INTO pranajiva.homepage_versions (config, state, note, created_by, created_email, preview_token, preview_expires_at)
       VALUES ($1, 'draft', $2, $3, $4, $5, NOW() + make_interval(days => $6)) RETURNING id`,
      [JSON.stringify(config), note.slice(0, 200) || null, by.id, by.email, token, PREVIEW_DAYS]
    )
    const id = rows[0].id as string
    await client.query(
      `INSERT INTO pranajiva.homepage_changes (version_id, action, summary, actor_id, actor_email) VALUES ($1, 'draft', $2, $3, $4)`,
      [id, `Draft saved${changed.length ? ` — differs from the live page in: ${changed.join(", ")}` : " — same as the live page"}.`, by.id, by.email]
    )
    await client.query("COMMIT")
    return {
      id,
      previewUrl: previewUrl(id, token),
      message: `Draft saved. Nothing has changed on the site yet — preview it (the link works for ${PREVIEW_DAYS} days and only for people you send it to), then publish.`,
    }
  } catch (e) {
    await client.query("ROLLBACK")
    throw e
  } finally {
    client.release()
  }
}

/** Makes one version the live homepage, after checking it. The previous live version is archived. */
export async function publishVersion(id: string, by: Actor): Promise<string> {
  await assertActiveOpsUser(by.id)
  const db = getDbPool()
  const { rows } = await db.query(`SELECT id, state, config FROM pranajiva.homepage_versions WHERE id = $1`, [id])
  const row = rows[0]
  if (!row) throw new HomepageError("That version no longer exists.")
  if (row.state === "published") return "This version is already live."
  const config = normaliseConfig(row.config)
  const issues = await checkConfig(config)
  if (!canPublish(issues)) {
    throw new HomepageError(`Not published: ${issues.filter((i) => i.level === "error").map((i) => `${i.where}: ${i.message}`).join(" ")}`)
  }
  const before = await currentConfig()
  const client = await db.connect()
  try {
    await client.query("BEGIN")
    await client.query(`UPDATE pranajiva.homepage_versions SET state = 'archived' WHERE state = 'published'`)
    await client.query(
      `UPDATE pranajiva.homepage_versions SET state = 'published', published_at = NOW(), published_by = $2 WHERE id = $1`,
      [id, by.email]
    )
    const changed = describeChanges(before, config)
    await client.query(
      `INSERT INTO pranajiva.homepage_changes (version_id, action, summary, actor_id, actor_email) VALUES ($1, 'publish', $2, $3, $4)`,
      [id, `Published${changed.length ? `: ${changed.join(", ")} changed` : " (no visible change)"}.`, by.id, by.email]
    )
    await client.query("COMMIT")
  } catch (e) {
    await client.query("ROLLBACK")
    throw e
  } finally {
    client.release()
  }
  return "Published. pranajiva.in shows it within five minutes."
}

/** Copies an earlier version into a new draft, so going back is reviewed like any other change. */
export async function restoreVersion(id: string, by: Actor): Promise<{ id: string; message: string; previewUrl: string }> {
  const { rows } = await getDbPool().query(`SELECT config, created_at FROM pranajiva.homepage_versions WHERE id = $1`, [id])
  if (!rows[0]) throw new HomepageError("That version no longer exists.")
  const when = new Date(rows[0].created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })
  const saved = await saveDraft(rows[0].config, `Restored from the version saved ${when}`, by)
  return { id: saved.id, previewUrl: saved.previewUrl, message: `Copied the ${when} version into a new draft. Preview it, then publish.` }
}

/** A fresh private preview link for an unpublished version whose link has expired. */
export async function renewPreview(id: string, by: Actor): Promise<string> {
  await assertActiveOpsUser(by.id)
  const token = newToken()
  const { rowCount } = await getDbPool().query(
    `UPDATE pranajiva.homepage_versions SET preview_token = $2, preview_expires_at = NOW() + make_interval(days => $3)
      WHERE id = $1 AND state <> 'published'`,
    [id, token, PREVIEW_DAYS]
  )
  if (!rowCount) throw new HomepageError("That version is live or no longer exists; open the site instead.")
  return previewUrl(id, token)
}
