"use client"

import { useState, useTransition } from "react"

import type { IgComment, IgTemplate } from "@/lib/pranajiva/instagram"

import { inboxDismiss, inboxHide, inboxRedraft, inboxReread, inboxSend, retryOutbox, type Result } from "../actions"
import { box, Chip, danger, ghost, Note, primary } from "../_ui"
import { CATEGORY_LABEL, CATEGORY_TONE, SOURCE_LABEL, STATUS_LABEL, when } from "../_format"
import { TemplatePicker } from "../templates/template-picker"

/**
 * One comment, everything about it, and what can be done with it.
 *
 * The draft is always editable before it goes: approving sends exactly what is in the box. A DM
 * is offered only while Instagram still allows one (7 days) and only if this comment has not had
 * its one DM already.
 */
export function CommentCard({ comment: c, templates, accountId }: { comment: IgComment; templates: IgTemplate[]; accountId: string }) {
  const [text, setText] = useState(c.draft ?? "")
  const [result, setResult] = useState<Result | null>(null)
  const [pending, start] = useTransition()

  const run = (fn: () => Promise<Result>) => start(async () => setResult(await fn()))
  const hasReply = c.sends.some((s) => s.kind === "reply" && s.status !== "cancelled")
  const hasDm = c.sends.some((s) => s.kind === "dm" && s.status !== "cancelled")
  const dmAllowed = !hasDm && c.dmWindowOpen
  const open = ["new", "needs_human", "awaiting_approval"].includes(c.status)
  const fromDraft = Boolean(c.draft) && text.trim() === (c.draft ?? "").trim()
  /* The AI could not read it (bad key, outage, daily limit): a plain line, the detail on hover. */
  const unread = c.aiStatus === "failed" || c.aiStatus === "skipped"
  const note = c.note && /^(AI reading failed|Daily AI limit)/.test(c.note) ? null : c.note

  return (
    <article className="rounded-xl border border-slate-200 bg-white">
      <div className="flex gap-3 p-4">
        {c.post?.thumbnail ? (
          <a href={c.post.permalink ?? undefined} target="_blank" rel="noreferrer" className="shrink-0" title={c.post.caption ?? ""}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.post.thumbnail} alt="" className="h-16 w-12 rounded object-cover" />
          </a>
        ) : (
          <div className="h-16 w-12 shrink-0 rounded bg-slate-100" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-900">{c.username ? `@${c.username}` : "Someone"}</span>
            <span className="text-slate-400">{when(c.receivedAt)}</span>
            {c.isReply && <Chip>reply in a thread</Chip>}
            <Chip tone={c.status === "needs_human" ? "bg-rose-100 text-rose-800" : c.status === "awaiting_approval" ? "bg-amber-100 text-amber-900" : undefined}>
              {STATUS_LABEL[c.status] ?? c.status}
            </Chip>
            {c.category && <Chip tone={CATEGORY_TONE[c.category]}>{CATEGORY_LABEL[c.category] ?? c.category}</Chip>}
            {c.risk && c.risk !== "low" && <Chip tone="bg-amber-50 text-amber-800">{c.risk} risk</Chip>}
            {c.language && <span className="text-[11px] text-slate-400">{c.language}</span>}
            {c.campaign && <Chip tone="bg-emerald-50 text-emerald-800">{c.campaign}</Chip>}
          </div>
          <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-800">{c.text || <span className="text-slate-400">(no text)</span>}</p>
          {c.post?.caption && <p className="mt-1 line-clamp-1 text-[11px] text-slate-400">On: {c.post.caption}</p>}
          {(c.reason || note || unread) && (
            <p className="mt-1.5 text-[11px] text-slate-500">
              {c.reason && <span>AI: {c.reason} </span>}
              {note && <span className="text-amber-700">{note} </span>}
              {unread && (
                <span className="text-slate-500" title={c.note ?? undefined}>
                  Not read by the AI yet.
                </span>
              )}
            </p>
          )}
        </div>
      </div>

      {c.sends.length > 0 && (
        <ul className="space-y-1 border-t border-slate-100 px-4 py-2 text-[11px]">
          {c.sends.map((s) => (
            <li key={s.id} className="flex flex-wrap items-baseline gap-2">
              <span className={s.status === "sent" ? "text-emerald-700" : s.status === "failed" ? "text-rose-700" : "text-sky-700"}>
                {s.kind === "dm" ? "DM" : s.kind === "reply" ? "Public reply" : "Hide"} · {s.status}
              </span>
              <span className="text-slate-400">
                {SOURCE_LABEL[s.source] ?? s.source} · {when(s.at)}
              </span>
              {s.text && <span className="line-clamp-1 max-w-xl text-slate-600">“{s.text}”</span>}
              {s.error && <span className="text-rose-700">{s.error}</span>}
              {s.status === "failed" && (
                <button type="button" className="font-semibold underline" disabled={pending} onClick={() => run(() => retryOutbox(s.id))}>
                  Retry
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {open && (
        <div className="space-y-2 border-t border-slate-100 bg-slate-50/60 p-4">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            maxLength={900}
            placeholder={c.draft ? "" : "Write a reply…"}
            className={box}
            aria-label="Reply"
          />
          <div className="flex flex-wrap items-center gap-2">
            {!hasReply && (
              <button
                type="button"
                disabled={pending || !text.trim() || text.length > 300}
                className={primary}
                onClick={() => run(() => inboxSend({ commentId: c.id, text, kind: "reply", approvedDraft: fromDraft }))}
              >
                {fromDraft ? "Approve & reply publicly" : "Reply publicly"}
              </button>
            )}
            {dmAllowed && (
              <button
                type="button"
                disabled={pending || !text.trim()}
                className={ghost}
                onClick={() => confirm("Send this as a private DM instead? Each comment can receive one DM.") && run(() => inboxSend({ commentId: c.id, text, kind: "dm", approvedDraft: fromDraft }))}
              >
                Send as DM
              </button>
            )}
            <TemplatePicker templates={templates} onPick={(body) => setText(body)} />
            {unread ? (
              <button type="button" disabled={pending} className={ghost} onClick={() => run(() => inboxReread(accountId, c.id))}>
                Read with AI
              </button>
            ) : (
              <button type="button" disabled={pending} className={ghost} onClick={() => run(() => inboxRedraft(c.id))}>
                {c.draft ? "New AI draft" : "Draft with AI"}
              </button>
            )}
            <button type="button" disabled={pending} className={ghost} onClick={() => run(() => inboxDismiss(c.id))}>
              No reply needed
            </button>
            <button
              type="button"
              disabled={pending}
              className={danger}
              onClick={() => confirm("Hide this comment from everyone but its author?") && run(() => inboxHide(c.id))}
            >
              Hide
            </button>
            {text.length > 300 && <span className="text-[11px] text-rose-700">Public replies max 300 characters.</span>}
            <Note result={result} />
          </div>
        </div>
      )}
      {!open && (c.status === "spam" || c.status === "dismissed") && (
        <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-2">
          {c.status === "spam" && (
            <button type="button" disabled={pending} className={danger} onClick={() => run(() => inboxHide(c.id))}>
              Hide
            </button>
          )}
          <Note result={result} />
        </div>
      )}
    </article>
  )
}
