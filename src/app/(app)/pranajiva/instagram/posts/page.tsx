import { EmptyRow } from "../../_components/section"
import { loadMedia } from "@/lib/pranajiva/instagram"

import { gate } from "../_gate"
import { when } from "../_format"
import { PostNote, RefreshPosts } from "./post-controls"

export const dynamic = "force-dynamic"

/**
 * The posts the AI reads comments against. Each one's caption is context automatically; the note is
 * what the caption does not say — "this reel promises the Aahar Calendar in DMs", "the oil shown is
 * not for sale yet", "don't recommend this to pregnant women". The better the note, the better the
 * drafts on that post.
 */
export default async function PostsPage() {
  const g = await gate()
  if ("screen" in g) return g.screen
  const media = await loadMedia(g.account.id)

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-xs text-slate-500">
          The AI reads each comment together with its post&apos;s caption and your note below. Add a note wherever the caption
          alone would not tell a new team member how to answer.
        </p>
        <RefreshPosts accountId={g.account.id} />
      </div>
      {media.length === 0 ? (
        <EmptyRow>No posts loaded yet. “Refresh posts” pulls the latest 50 from Instagram.</EmptyRow>
      ) : (
        <div className="space-y-3">
          {media.map((m) => (
            <div key={m.mediaId} className="flex gap-4 rounded-xl border border-slate-200 bg-white p-4">
              <a href={m.permalink ?? undefined} target="_blank" rel="noreferrer" className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {m.thumbnail ? <img src={m.thumbnail} alt="" className="h-28 w-20 rounded object-cover" /> : <div className="h-28 w-20 rounded bg-slate-100" />}
              </a>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-[11px] text-slate-400">
                  {m.productType === "REELS" ? "Reel" : "Post"} · {when(m.postedAt)} · {m.comments} comment(s) in the inbox ·{" "}
                  {m.campaigns} live campaign(s)
                </p>
                <p className="line-clamp-3 whitespace-pre-wrap text-xs text-slate-700">{m.caption || "No caption"}</p>
                <PostNote accountId={g.account.id} mediaId={m.mediaId} initial={m.notes ?? ""} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
