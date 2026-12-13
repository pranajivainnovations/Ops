"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"
import {
  decideChange,
  LinkError,
  proposeChange,
  refreshPreview,
  withdrawChange,
  type Actor,
} from "@/lib/pranajiva/ingredient-links-data"

/**
 * The ingredient-link workflow (Sprint 8 Phase B): propose → preview → approve or reject.
 * Rules and permissions: lib/pranajiva/ingredient-links-data.ts. Only async functions are exported
 * — a "use server" file that exports anything else breaks the page that imports it at runtime.
 */

const PATH = "/pranajiva/ingredient-links"

export interface LinkResult {
  ok?: string
  error?: string
}

async function actor(): Promise<Actor> {
  const session = await getCurrentSession()
  if (!session?.userId) throw new LinkError("Your session has expired. Sign in again.")
  return { id: session.userId, email: session.email }
}

async function run(fn: () => Promise<string>): Promise<LinkResult> {
  try {
    const ok = await fn()
    revalidatePath(PATH)
    return { ok }
  } catch (e) {
    if (e instanceof LinkError) return { error: e.message }
    console.error(`[ingredient-links] ${e instanceof Error ? e.message : e}`)
    return { error: "That did not save. Nothing changed on the site. Try again, or tell the developer." }
  }
}

export async function proposeLink(input: {
  action: "add" | "update" | "remove"
  productId: string
  guide: string
  listedName: string | null
  variantIds: string[] | null
  note: string
}): Promise<LinkResult> {
  return run(async () => {
    const by = await actor()
    if (!["add", "update", "remove"].includes(input.action)) throw new LinkError("Unknown change.")
    const { preview } = await proposeChange(
      {
        action: input.action,
        productId: String(input.productId ?? ""),
        guide: String(input.guide ?? ""),
        listedName: input.listedName == null ? null : String(input.listedName),
        variantIds: Array.isArray(input.variantIds) ? input.variantIds.map(String) : null,
      },
      String(input.note ?? ""),
      by
    )
    const held = preview.held.length ? ` It changes a held page (${preview.held.join(", ")}), so it cannot be approved until that hold ends.` : ""
    if (input.action === "remove") return `Removal proposed. The link stays in place until someone approves it.${held}`
    return `Draft saved: ${preview.pages.length} page${preview.pages.length === 1 ? "" : "s"} would change.${held}`
  })
}

export async function refreshLinkPreview(changeId: string): Promise<LinkResult> {
  return run(async () => {
    await actor()
    const p = await refreshPreview(String(changeId))
    return `Preview refreshed: ${p.pages.length} page${p.pages.length === 1 ? "" : "s"} would change.`
  })
}

export async function withdrawLink(changeId: string, note: string): Promise<LinkResult> {
  return run(async () => {
    await withdrawChange(String(changeId), await actor(), String(note ?? ""))
    return "Draft withdrawn."
  })
}

export async function decideLink(changeId: string, decision: "approve" | "reject", note: string): Promise<LinkResult> {
  return run(async () => {
    if (decision !== "approve" && decision !== "reject") throw new LinkError("Unknown decision.")
    const by = await actor()
    const { pages, selfApproved } = await decideChange(String(changeId), decision, String(note ?? ""), by)
    if (decision === "reject") return `Rejected. Nothing changed on the site.${selfApproved ? " Recorded as rejecting your own proposal." : ""}`
    const flag = selfApproved ? " Recorded as approving your own proposal." : ""
    if (!pages.length) return `Approved. No public page changes.${flag}`
    /* Same flow as every other publication: the backend queues them, sends after the pages refresh. */
    const { data, error } = await callBackend<{ queued: number; skipped: string[] }>("/ops/seo", {
      action: "indexnow_links",
      site: "pranajiva",
      items: pages.map((path) => ({ path, reason: "updated" })),
      opsUserId: by.id,
    })
    const told = error
      ? ` Search engines were not told (${error}); the sitemap date moved, so the next IndexNow scan sends them.`
      : ` ${data?.queued ?? 0} of ${pages.length} page${pages.length === 1 ? "" : "s"} queued for IndexNow${
          data?.skipped?.length ? ` (not in the sitemap: ${data.skipped.join(", ")})` : ""
        }.`
    return `Approved. Live on the site within five minutes.${told}${flag}`
  })
}
