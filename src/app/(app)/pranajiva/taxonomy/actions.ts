"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { TaxonomyError } from "@/lib/pranajiva/taxonomy"
import {
  addEntry,
  bulkSetHome,
  savePlacements,
  setEntryActive,
  setPair,
  updateEntry,
  type Actor,
  type Kind,
} from "@/lib/pranajiva/taxonomy-data"

/**
 * Every write the PranaJiva taxonomy screens make — the Taxonomy page and the Pillars panel on a
 * catalogue product. Rules: lib/pranajiva/taxonomy.ts; storage: taxonomy-data.ts.
 *
 * Only async functions are exported: a "use server" file that exports anything else breaks the page
 * that imports it at runtime. Each returns a message instead of throwing, so a refusal ("products are
 * placed here") shows next to the control with the form intact.
 */

export interface TaxResult {
  ok?: string
  error?: string
}

const PATH = "/pranajiva/taxonomy"
const CATALOGUE = "/pranajiva/catalogue"

async function actor(): Promise<Actor> {
  const session = await getCurrentSession()
  if (!session?.userId) throw new TaxonomyError("Your session has expired. Sign in again.")
  return { id: session.userId, email: session.email ?? null }
}

async function run(fn: (by: Actor) => Promise<string>, productIds: string[] = []): Promise<TaxResult> {
  try {
    const ok = await fn(await actor())
    revalidatePath(PATH)
    for (const id of productIds) revalidatePath(`${CATALOGUE}/${id}`)
    return { ok }
  } catch (e) {
    if (e instanceof TaxonomyError) return { error: e.message }
    console.error(`[pranajiva-taxonomy] ${e instanceof Error ? e.message : e}`)
    return { error: "That did not save. Nothing changed. Try again, or tell the developer." }
  }
}

function kindOf(form: FormData): Kind {
  const k = String(form.get("kind") ?? "")
  if (k !== "pillar" && k !== "subgroup") throw new TaxonomyError("Unknown item.")
  return k
}

export async function addEntryAction(_prev: TaxResult, form: FormData): Promise<TaxResult> {
  return run((by) => addEntry(kindOf(form), form, by))
}

export async function updateEntryAction(_prev: TaxResult, form: FormData): Promise<TaxResult> {
  return run((by) => updateEntry(kindOf(form), String(form.get("id") ?? ""), form, by))
}

export async function setEntryActiveAction(_prev: TaxResult, form: FormData): Promise<TaxResult> {
  return run((by) => setEntryActive(kindOf(form), String(form.get("id") ?? ""), form.get("active") === "true", by))
}

export async function setPairAction(_prev: TaxResult, form: FormData): Promise<TaxResult> {
  return run((by) =>
    setPair(String(form.get("pillarId") ?? ""), String(form.get("subgroupId") ?? ""), form.get("on") === "true", by)
  )
}

export async function savePlacementsAction(_prev: TaxResult, form: FormData): Promise<TaxResult> {
  const productId = String(form.get("productId") ?? "")
  return run(
    (by) =>
      savePlacements(
        productId,
        { home: String(form.get("home") ?? ""), alsoIn: form.getAll("alsoIn").map(String) },
        by
      ),
    [productId]
  )
}

export async function bulkHomeAction(_prev: TaxResult, form: FormData): Promise<TaxResult> {
  const ids = form.getAll("productIds").map(String)
  return run((by) => bulkSetHome(ids, String(form.get("home") ?? ""), by), ids)
}
