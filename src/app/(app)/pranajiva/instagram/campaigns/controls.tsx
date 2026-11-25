"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { duplicateCampaign, setCampaignStatus, type Result } from "../actions"
import { ghost, Note } from "../_ui"

export function CampaignControls({ id, name, status }: { id: string; name: string; status: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  const set = (s: "active" | "paused" | "archived") => start(async () => setResult(await setCampaignStatus(id, s)))

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== "archived" && (
        <button type="button" disabled={pending} className={ghost} onClick={() => set(status === "active" ? "paused" : "active")}>
          {status === "active" ? "Pause" : "Activate"}
        </button>
      )}
      <Link href={`/pranajiva/instagram/campaigns/${id}`} className={ghost}>
        Edit
      </Link>
      <button
        type="button"
        disabled={pending}
        className={ghost}
        onClick={() =>
          start(async () => {
            const r = await duplicateCampaign(id)
            setResult(r)
            if (r.id) router.push(`/pranajiva/instagram/campaigns/${r.id}`)
          })
        }
      >
        Duplicate
      </button>
      {status === "paused" && (
        <button
          type="button"
          disabled={pending}
          className={ghost}
          onClick={() => confirm(`Archive “${name}”? It stops for good; its history is kept.`) && set("archived")}
        >
          Archive
        </button>
      )}
      {status === "archived" && (
        <button type="button" disabled={pending} className={ghost} onClick={() => set("paused")}>
          Restore (paused)
        </button>
      )}
      <Note result={result} />
    </div>
  )
}
