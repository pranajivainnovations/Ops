import Link from "next/link"

import { EmptyRow } from "../../_components/section"
import { INBOX_VIEWS, loadInbox, loadInboxViewCounts, loadTemplates, loadUnreadByAi, type InboxView } from "@/lib/pranajiva/instagram"

import { gate } from "../_gate"
import { CommentCard } from "./comment-card"
import { RereadAll } from "./reread-all"

export const dynamic = "force-dynamic"

/**
 * One inbox for every comment on the account. The default view is what needs a person: health
 * questions, complaints, anything the AI marked risky, and comments that arrived while AI was off.
 * Pending approvals sit in their own view so a batch can be cleared in one sitting.
 */
export default async function InboxPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const g = await gate()
  if ("screen" in g) return g.screen
  const { view: raw } = await searchParams
  const view: InboxView = raw && raw in INBOX_VIEWS ? (raw as InboxView) : "attention"
  const [comments, templates, unreadByAi, counts] = await Promise.all([
    loadInbox(g.account.id, view),
    loadTemplates(g.account.workspace),
    loadUnreadByAi(g.account.id),
    loadInboxViewCounts(g.account.id),
  ])

  return (
    <div className="space-y-4 p-6">
      <nav className="flex flex-wrap gap-2" aria-label="Inbox views">
        {(Object.keys(INBOX_VIEWS) as InboxView[]).map((k) => (
          <Link
            key={k}
            href={`/pranajiva/instagram/inbox?view=${k}`}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              k === view ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
            }`}
          >
            {INBOX_VIEWS[k].label}
            {counts[k] > 0 && (
              <span
                className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  k === view
                    ? "bg-white/20 text-white"
                    : k === "attention" || k === "approval"
                    ? "bg-rose-500 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {counts[k].toLocaleString("en-IN")}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {unreadByAi > 0 && <RereadAll accountId={g.account.id} count={unreadByAi} />}

      {comments.length === 0 ? (
        <EmptyRow>
          {view === "attention"
            ? "Nothing needs a person right now."
            : view === "approval"
            ? "No drafts waiting for approval."
            : "Nothing here."}
        </EmptyRow>
      ) : (
        <div className="space-y-3">
          {comments.map((c) => (
            <CommentCard key={c.id} comment={c} templates={templates} accountId={g.account.id} />
          ))}
        </div>
      )}
      {comments.length >= 60 && <p className="text-xs text-slate-500">Showing the latest 60.</p>}
    </div>
  )
}
