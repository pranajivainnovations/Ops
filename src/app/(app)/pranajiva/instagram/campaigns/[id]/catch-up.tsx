"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"

import type { IgMediaRow } from "@/lib/pranajiva/instagram"

import { catchUpComments, type CatchUpSummary } from "../../actions"
import { box, ghost, primary } from "../../_ui"

/**
 * Answers the comments that were already on a post before the campaign went live. Always a
 * preview first: how many asked, how many are still inside Instagram's 7-day DM window, and a few
 * real examples, so nobody sends 300 DMs on a guess.
 */
export function CatchUp({
  campaignId,
  active,
  hasLateReply,
  media,
  defaultMediaId,
}: {
  campaignId: string
  active: boolean
  hasLateReply: boolean
  media: IgMediaRow[]
  defaultMediaId: string | null
}) {
  const router = useRouter()
  const [mediaId, setMediaId] = useState(defaultMediaId ?? "")
  const [useAi, setUseAi] = useState(true)
  const [summary, setSummary] = useState<CatchUpSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  const run = (go: boolean) =>
    start(async () => {
      setError(null)
      const r = await catchUpComments({ campaignId, mediaId, start: go, useAi })
      if (r.error) setError(r.error)
      else setSummary(r.summary ?? null)
      if (go && !r.error) router.refresh()
    })

  const sends = summary ? summary.matchedRecent + (hasLateReply ? summary.matchedOld : 0) : 0

  return (
    <section className="max-w-4xl space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Answer earlier comments</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          For a reel that collected requests before this campaign was live. Finds every comment that asked (spelling slips included, and
          the AI reads the rest), then answers them one by one, 15–45 seconds apart, so it reads like a person and not a burst.
          Anyone already answered is skipped, so running it twice is safe.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <select value={mediaId} onChange={(e) => { setMediaId(e.target.value); setSummary(null) }} className={`${box} mt-0 sm:max-w-md`} aria-label="Post">
          <option value="">Pick the reel…</option>
          {media.map((m) => (
            <option key={m.mediaId} value={m.mediaId}>
              {(m.caption ?? "(no caption)").slice(0, 70)}
              {m.postedAt ? ` · ${new Date(m.postedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-2 text-xs text-slate-700">
          <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} /> Let the AI read comments without the keyword
        </label>
        <button type="button" className={ghost} disabled={pending || !mediaId} onClick={() => run(false)}>
          {pending && !summary ? "Reading comments…" : "Preview"}
        </button>
      </div>
      {media.length === 0 && <p className="text-[11px] text-slate-500">No posts loaded yet: Posts tab → Refresh posts.</p>}
      {error && <p className="text-xs text-rose-700">{error}</p>}

      {summary && (
        <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
          <p>
            <strong>{summary.fetched}</strong> comments on this reel. <strong>{summary.matched}</strong> asked with the keyword:{" "}
            {summary.matchedRecent} within the last 7 days (DM + public reply), {summary.matchedOld} older
            {summary.matchedOld > 0 &&
              (hasLateReply
                ? " (public reply inviting them to DM the keyword; the link goes out when they do)"
                : " — skipped: Instagram allows no DM after 7 days. Add the “older than 7 days” reply above to invite them instead")}
            .
          </p>
          {summary.alreadyAnswered > 0 && <p>{summary.alreadyAnswered} already answered — left alone.</p>}
          {useAi && summary.forAi > 0 && (
            <p>
              The AI will also read {summary.forAi} other comments and answer the ones that ask in their own words (“link?”, “mujhe bhi”).
              Health questions and complaints among them go to Needs a person instead.
            </p>
          )}
          {summary.examples.length > 0 && (
            <ul className="space-y-0.5 text-slate-500">
              {summary.examples.map((e, i) => (
                <li key={i}>
                  @{e.username ?? "someone"}: “{e.text}” · {e.daysAgo === 0 ? "today" : `${e.daysAgo}d ago`}
                </li>
              ))}
            </ul>
          )}
          {summary.running ? (
            <p className="font-semibold text-emerald-700">
              Started. Replies go out over the next while; each one appears in the activity log below as it is sent.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                className={primary}
                disabled={pending || !active || (sends === 0 && !(useAi && summary.forAi > 0))}
                onClick={() =>
                  confirm(`Answer these comments now? Roughly ${sends} replies${useAi && summary.forAi ? " plus any the AI finds" : ""}, sent 15–45 seconds apart.`) &&
                  run(true)
                }
              >
                Start answering
              </button>
              {!active && <span className="text-amber-800">Activate the campaign first.</span>}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
