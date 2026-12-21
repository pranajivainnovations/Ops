"use server"

import { revalidatePath } from "next/cache"

import { getCurrentSession } from "@/lib/auth"
import { approveWording } from "@/lib/customers/intel-data"

/** Approve a draft of the marketing-permission wording. Anyone signed in to OPS (no roles yet); who approved is recorded. */
export async function approveWordingAction(form: FormData): Promise<void> {
  const session = await getCurrentSession()
  if (!session) throw new Error("Sign in to OPS first.")
  const version = String(form.get("version") ?? "")
  if (!/^[a-z0-9-]{1,32}$/.test(version)) throw new Error("Unknown wording version.")
  await approveWording(version, session.email)
  revalidatePath("/customers/permissions")
}
