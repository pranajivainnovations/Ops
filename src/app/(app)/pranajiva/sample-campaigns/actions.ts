"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { listHandles } from "@/lib/pranajiva/catalogue"
import { listCampaigns, saveCampaign, setCampaignState, type CampaignMove } from "@/lib/pranajiva/sample-campaigns"

/**
 * Sample campaign changes. Anyone signed in to OPS can make them (OPS has no roles yet — deferred
 * by the owner); who changed what is recorded in updated_by.
 */

export interface CampaignResult {
  ok?: string
  error?: string
}

export interface CampaignForm {
  name: string
  ref: string
  offerText: string
  totalCap: string
  dailyCap: string
  startsOn: string
  endsOn: string
  windowDays: string
  sampleRupees: string
  packagingRupees: string
  insertRupees: string
  postageRupees: string
  products: string[]
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** "" → null; otherwise a whole number ≥ min, or an error string. */
function count(v: string, what: string, min: number): number | null | string {
  const t = v.trim()
  if (!t) return null
  if (!/^\d+$/.test(t) || Number(t) < min) return `${what} must be a whole number of at least ${min}.`
  return Number(t)
}

/** Rupees as typed ("12", "12.50") → paise; "" → null (not entered yet). */
function rupees(v: string, what: string): number | null | string {
  const t = v.trim()
  if (!t) return null
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return `${what} cost must be an amount in rupees, like 12 or 12.50.`
  return Math.round(Number(t) * 100)
}

export async function saveSampleCampaign(id: string | null, f: CampaignForm): Promise<CampaignResult> {
  const session = await getCurrentSession()
  if (!session?.userId) return { error: "Your session has expired. Sign in again." }

  const name = f.name.trim()
  if (!name) return { error: "Give the campaign a name." }
  const ref = f.ref.trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(ref)) {
    return { error: "Reference: lowercase letters, numbers and dashes only (e.g. winter-ubtan). It appears in printed links." }
  }

  const totalCap = count(f.totalCap, "Total cap", 0)
  const dailyCap = count(f.dailyCap, "Daily cap", 1)
  const windowDays = count(f.windowDays || "30", "Conversion window", 1)
  for (const v of [totalCap, dailyCap, windowDays]) if (typeof v === "string") return { error: v }
  if ((windowDays as number) > 365) return { error: "Conversion window can be at most 365 days." }

  if (id && dailyCap === null && (await listCampaigns()).some((c) => c.id === id && c.state === "active")) {
    return { error: "This campaign is on, so it needs a daily cap." }
  }

  const startsOn = f.startsOn.trim() || null
  const endsOn = f.endsOn.trim() || null
  if ((startsOn && !DATE.test(startsOn)) || (endsOn && !DATE.test(endsOn))) return { error: "Dates must be YYYY-MM-DD." }
  if (startsOn && endsOn && endsOn < startsOn) return { error: "The end date is before the start date." }

  const costs = [
    rupees(f.sampleRupees, "Sample"),
    rupees(f.packagingRupees, "Packaging"),
    rupees(f.insertRupees, "Insert"),
    rupees(f.postageRupees, "Postage"),
  ]
  for (const v of costs) if (typeof v === "string") return { error: v }

  const known = new Set((await listHandles()).map((p) => p.handle))
  const products = [...new Set(f.products)].filter((h) => known.has(h))

  try {
    await saveCampaign(
      id,
      {
        name: name.slice(0, 200),
        ref,
        offerText: f.offerText.trim().slice(0, 600),
        totalCap: totalCap as number | null,
        dailyCap: dailyCap as number | null,
        startsOn,
        endsOn,
        windowDays: windowDays as number,
        samplePaise: costs[0] as number | null,
        packagingPaise: costs[1] as number | null,
        insertPaise: costs[2] as number | null,
        postagePaise: costs[3] as number | null,
        products,
      },
      session.email
    )
  } catch (e) {
    if ((e as { code?: string })?.code === "23505") return { error: "Another campaign already uses that reference." }
    console.error("[sample-campaigns] save failed:", e)
    return { error: "That did not save. Try again." }
  }
  revalidatePath("/pranajiva/sample-campaigns")
  return { ok: id ? "Saved." : "Campaign created, paused." }
}

export async function moveSampleCampaign(id: string, move: CampaignMove): Promise<CampaignResult> {
  const session = await getCurrentSession()
  if (!session?.userId) return { error: "Your session has expired. Sign in again." }
  if (!["activate", "pause", "resume", "close"].includes(move)) return { error: "Unknown action." }

  /* Switching on needs something to offer, a limit, and a line telling the customer what they get.
     Checked from the saved campaign, not the form, so unsaved edits cannot sneak through. */
  if (move === "activate" || move === "resume") {
    const c = (await listCampaigns()).find((x) => x.id === id)
    if (!c) return { error: "That campaign no longer exists." }
    if (!c.products.length) return { error: "Choose at least one product and save before switching it on." }
    if (c.totalCap === null || c.totalCap < 1) return { error: "Set a total cap of at least 1 and save before switching it on." }
    if (c.dailyCap === null) return { error: "Set a daily cap and save before switching it on. Without one, every sample can go in a few minutes." }
    if (!c.offerText.trim()) return { error: "Say what the customer receives and save before switching it on." }
  }

  const done = await setCampaignState(id, move, session.email)
  if (!done) return { error: "That campaign is not in a state where it can do that. Refresh the page." }
  revalidatePath("/pranajiva/sample-campaigns")
  return {
    ok:
      move === "pause"
        ? "Paused. New requests stop now; accepted ones can still be fulfilled."
        : move === "close"
          ? "Closed. It cannot be switched on again; accepted ones can still be fulfilled."
          : "Active. The site offers it while it is within its dates and has room.",
  }
}
