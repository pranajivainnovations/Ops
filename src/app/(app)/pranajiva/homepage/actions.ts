"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import {
  checkConfig,
  HomepageError,
  publishVersion,
  renewPreview,
  restoreVersion,
  saveDraft,
  type Actor,
} from "@/lib/pranajiva/homepage-data"
import { canPublish, normaliseConfig, type Issue } from "@/lib/pranajiva/homepage"
import { assertActiveOpsUser, InactiveAccountError } from "@/lib/pranajiva/ops-user"
import { uploadHomepageImage } from "@/lib/s3"

/**
 * Every write the PranaJiva Homepage screen makes. Rules: lib/pranajiva/homepage.ts; storage:
 * homepage-data.ts. Only async functions are exported (a "use server" file that exports anything
 * else breaks the page at runtime). Each returns a message instead of throwing.
 */

export interface HomepageResult {
  ok?: string
  error?: string
  issues?: Issue[]
  previewUrl?: string
  draftId?: string
}

const PATH = "/pranajiva/homepage"

async function actor(): Promise<Actor> {
  const session = await getCurrentSession()
  if (!session?.userId) throw new HomepageError("Your session has expired. Sign in again.")
  return { id: session.userId, email: session.email ?? null }
}

function fail(e: unknown): HomepageResult {
  if (e instanceof HomepageError || e instanceof InactiveAccountError) return { error: e.message }
  console.error(`[pranajiva-homepage] ${e instanceof Error ? e.message : e}`)
  return { error: "That did not save. Nothing changed. Try again, or tell the developer." }
}

function parse(form: FormData): unknown {
  try {
    return JSON.parse(String(form.get("config") ?? "{}"))
  } catch {
    throw new HomepageError("The editor sent something unreadable. Reload the page and try again.")
  }
}

/** Checks the editor's document against the live catalogue and articles, without saving. */
export async function checkAction(_prev: HomepageResult, form: FormData): Promise<HomepageResult> {
  try {
    await actor()
    const issues = await checkConfig(normaliseConfig(parse(form)))
    return { issues, ok: canPublish(issues) ? "Ready to publish." : undefined }
  } catch (e) {
    return fail(e)
  }
}

/** Saves a draft (nothing changes on the site) and returns its preview address. */
export async function saveDraftAction(_prev: HomepageResult, form: FormData): Promise<HomepageResult> {
  try {
    const by = await actor()
    const raw = parse(form)
    const { id, message, previewUrl } = await saveDraft(raw, String(form.get("note") ?? ""), by)
    const issues = await checkConfig(normaliseConfig(raw))
    revalidatePath(PATH)
    return { ok: message, issues, draftId: id, previewUrl }
  } catch (e) {
    return fail(e)
  }
}

export async function publishAction(_prev: HomepageResult, form: FormData): Promise<HomepageResult> {
  try {
    const ok = await publishVersion(String(form.get("id") ?? ""), await actor())
    revalidatePath(PATH)
    return { ok }
  } catch (e) {
    return fail(e)
  }
}

export async function restoreAction(_prev: HomepageResult, form: FormData): Promise<HomepageResult> {
  try {
    const { id, message, previewUrl } = await restoreVersion(String(form.get("id") ?? ""), await actor())
    revalidatePath(PATH)
    return { ok: message, draftId: id, previewUrl }
  } catch (e) {
    return fail(e)
  }
}

/** A new private preview link for an unpublished version whose link expired. */
export async function renewPreviewAction(_prev: HomepageResult, form: FormData): Promise<HomepageResult> {
  try {
    const url = await renewPreview(String(form.get("id") ?? ""), await actor())
    revalidatePath(PATH)
    return { ok: "New preview link made.", previewUrl: url }
  } catch (e) {
    return fail(e)
  }
}

/** Uploads a hero or campaign photograph and returns its public address for the editor. */
export async function uploadImageAction(form: FormData): Promise<{ url?: string; error?: string }> {
  try {
    await assertActiveOpsUser((await actor()).id)
    const file = form.get("file")
    if (!(file instanceof File) || file.size === 0) return { error: "Choose a photograph first." }
    const { url } = await uploadHomepageImage(Buffer.from(await file.arrayBuffer()), file.type)
    return { url }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "The upload failed." }
  }
}
