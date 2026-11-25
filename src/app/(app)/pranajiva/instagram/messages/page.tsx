import Link from "next/link"

import { EmptyRow } from "../../_components/section"
import { loadConversations, loadTemplates, loadThread } from "@/lib/pranajiva/instagram"

import { gate } from "../_gate"
import { SOURCE_LABEL, when } from "../_format"
import { ThreadReply } from "./thread-reply"

export const dynamic = "force-dynamic"

/**
 * Direct messages: every DM thread on the account — campaign DMs we sent, and what people wrote
 * back. A reply is possible only inside Meta's 24-hour window after the person's last message;
 * outside it the box says so instead of offering a send that Instagram would refuse.
 */
export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const g = await gate()
  if ("screen" in g) return g.screen
  const { c } = await searchParams
  const [conversations, thread, templates] = await Promise.all([
    loadConversations(g.account.id),
    c ? loadThread(g.account.id, c) : Promise.resolve(null),
    loadTemplates(g.account.workspace),
  ])

  return (
    <div className="grid gap-4 p-6 lg:grid-cols-[320px_1fr]">
      <aside className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {conversations.length === 0 ? (
          <EmptyRow>No conversations yet. They appear when a campaign DMs someone or someone writes to @pranajiva.in.</EmptyRow>
        ) : (
          <ul className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto">
            {conversations.map((v) => (
              <li key={v.id}>
                <Link
                  href={`/pranajiva/instagram/messages?c=${v.id}`}
                  className={`block px-4 py-3 text-xs hover:bg-slate-50 ${v.id === c ? "bg-slate-100" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{v.username ? `@${v.username}` : `User ${v.participantId.slice(-6)}`}</span>
                    <span className="text-[11px] text-slate-400">{when(v.lastMessageAt)}</span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="line-clamp-1 text-slate-500">{v.preview ?? "(attachment)"}</span>
                    {v.unread > 0 && <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">{v.unread}</span>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section className="rounded-xl border border-slate-200 bg-white">
        {!thread ? (
          <EmptyRow>Pick a conversation.</EmptyRow>
        ) : (
          <div className="flex h-full flex-col">
            <header className="border-b border-slate-100 px-4 py-3 text-xs">
              <span className="font-semibold text-slate-900">
                {thread.conversation.username ? `@${thread.conversation.username}` : `User ${thread.conversation.participantId.slice(-6)}`}
              </span>
              <span className={`ml-2 ${thread.conversation.windowOpen ? "text-emerald-700" : "text-slate-400"}`}>
                {thread.conversation.windowOpen ? "Reply window open" : "Reply window closed — they need to write first"}
              </span>
            </header>
            <ol className="max-h-[55vh] flex-1 space-y-2 overflow-y-auto p-4">
              {thread.messages.map((m) => (
                <li key={m.id} className={`flex ${m.direction === "out" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[75%] rounded-2xl px-3 py-2 text-xs ${
                      m.direction === "out" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-800"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.text ?? (m.hasAttachment ? "(attachment)" : "")}</p>
                    <p className={`mt-1 text-[10px] ${m.direction === "out" ? "text-slate-300" : "text-slate-400"}`}>
                      {when(m.sentAt)}
                      {m.direction === "out" && ` · ${m.source === "echo" ? "from the Instagram app" : SOURCE_LABEL[m.source] ?? m.source}`}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <ThreadReply
              conversationId={thread.conversation.id}
              windowOpen={thread.conversation.windowOpen}
              unread={thread.conversation.unread}
              templates={templates.filter((t) => t.channel !== "reply")}
            />
          </div>
        )}
      </section>
    </div>
  )
}
