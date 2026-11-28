import crypto from "crypto"

import { getCurrentSession } from "@/lib/auth"
import { loadAttachment } from "@/lib/geo"
import { getPrivateObject } from "@/lib/s3"

export const dynamic = "force-dynamic"

/**
 * A GEO evidence screenshot, for signed-in OPS users only. The private S3 object is fetched and its
 * SHA-256 compared with the one recorded at upload; if the bytes changed since, it is not shown.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getCurrentSession()
  if (!session?.userId) return new Response("Sign in first.", { status: 401 })
  const { id } = await params
  const a = await loadAttachment(id)
  if (!a) return new Response("Not found.", { status: 404 })
  let body: Buffer
  try {
    body = await getPrivateObject(a.storageKey)
  } catch {
    return new Response("The screenshot could not be read from storage.", { status: 502 })
  }
  const sha = crypto.createHash("sha256").update(body).digest("hex")
  if (sha !== a.sha256) return new Response("This screenshot has changed since it was recorded, so it is not shown as evidence.", { status: 409 })
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": a.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Evidence-SHA256": sha },
  })
}
