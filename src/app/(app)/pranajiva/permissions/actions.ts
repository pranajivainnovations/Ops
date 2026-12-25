"use server"

import { revalidatePath } from "next/cache"
import { getCurrentSession } from "@/lib/auth"
import { callBackend } from "@/lib/backend"

/** Grant or revoke through the backend, which enforces the rules and writes the audit log. */
export async function changePermissionAction(action: "grant" | "revoke", email: string, permission: string): Promise<{ ok?: string; error?: string }> {
  const s = await getCurrentSession()
  if (!s?.userId) return { error: "Sign in again." }
  const r = await callBackend("/ops/pranajiva/permissions", { action, actorEmail: s.email, email, permission })
  if (r.error) return { error: r.error }
  revalidatePath("/pranajiva/permissions")
  return { ok: action === "grant" ? "Granted." : "Removed." }
}
