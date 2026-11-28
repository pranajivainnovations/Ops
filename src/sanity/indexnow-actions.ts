"use server"

import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

/**
 * Called by the Knowledge Studio's Publish / Unpublish / Delete buttons (sanity/indexnow.ts) with
 * the pages the action affects. The backend queues them for IndexNow (services/seo/indexnow.ts,
 * queueContentChange), sends them once the page has refreshed, and logs it in OPS → Search & AI →
 * IndexNow. Never throws: publishing an article must not be held up or alarmed by this.
 *
 * Only async functions are exported — a "use server" file that exports anything else breaks the
 * page that imports it at runtime.
 */
export async function notifyKnowledgeChange(site: string, items: Array<{ path: string; reason: "added" | "updated" | "removed" }>): Promise<void> {
  try {
    const session = await getCurrentSession()
    if (!session?.userId || !items.length) return
    const { error } = await callBackend("/ops/seo", { action: "indexnow_content", site, items, opsUserId: session.userId })
    if (error) console.error(`[knowledge indexnow] ${error}`)
  } catch (e) {
    console.error(`[knowledge indexnow] ${e instanceof Error ? e.message : e}`)
  }
}
