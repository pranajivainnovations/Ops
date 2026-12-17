"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { HamperError, saveContents, setShowSavings, type Actor } from "@/lib/pranajiva/hampers-data"
import { assertActiveOpsUser, InactiveAccountError } from "@/lib/pranajiva/ops-user"

/**
 * Writes for PranaJiva → Hamper contents. Rules: lib/pranajiva/hampers.ts; storage: hampers-data.ts.
 * Only async functions are exported (a "use server" file that exports anything else breaks the page).
 */

export interface HamperResult {
  ok?: string
  error?: string
}

const PATH = "/pranajiva/hampers"

async function actor(): Promise<Actor> {
  const session = await getCurrentSession()
  if (!session?.userId) throw new HamperError("Your session has expired. Sign in again.")
  await assertActiveOpsUser(session.userId)
  return { id: session.userId, email: session.email ?? null }
}

function fail(e: unknown): HamperResult {
  if (e instanceof HamperError || e instanceof InactiveAccountError) return { error: e.message }
  console.error(`[pranajiva-hampers] ${e instanceof Error ? e.message : e}`)
  return { error: "That did not save. Nothing changed. Try again, or tell the developer." }
}

export async function saveContentsAction(_prev: HamperResult, form: FormData): Promise<HamperResult> {
  try {
    const by = await actor()
    let lines: unknown
    try {
      lines = JSON.parse(String(form.get("lines") ?? "[]"))
    } catch {
      return { error: "The editor sent something unreadable. Reload the page and try again." }
    }
    const ok = await saveContents(String(form.get("id") ?? ""), lines, by)
    revalidatePath(PATH)
    return { ok }
  } catch (e) {
    return fail(e)
  }
}

export async function setSavingsAction(_prev: HamperResult, form: FormData): Promise<HamperResult> {
  try {
    const ok = await setShowSavings(String(form.get("id") ?? ""), form.get("show") === "1", await actor())
    revalidatePath(PATH)
    return { ok }
  } catch (e) {
    return fail(e)
  }
}
