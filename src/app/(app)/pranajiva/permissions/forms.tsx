"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { changePermissionAction } from "./actions"

export function PermissionBox({ email, permission, held, label }: { email: string; permission: string; held: boolean; label: string }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  return (
    <span className="inline-flex flex-col items-center">
      <input
        type="checkbox"
        className="h-4 w-4 accent-emerald-600"
        checked={held}
        disabled={pending}
        aria-label={`${label} for ${email}`}
        onChange={(e) => {
          const grant = e.target.checked
          if (!confirm(`${grant ? "Give" : "Remove"} “${label}” ${grant ? "to" : "from"} ${email}?`)) return
          start(async () => {
            const r = await changePermissionAction(grant ? "grant" : "revoke", email, permission)
            setError(r.error ?? null)
            if (r.ok) router.refresh()
          })
        }}
      />
      {error && <span className="mt-1 max-w-[10rem] text-[10px] text-rose-700">{error}</span>}
    </span>
  )
}
