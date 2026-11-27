"use client"

import { useActionState, useState, useTransition } from "react"

import { connectAccount, disconnectAccount, saveSettings, testReading, type ConnectCheck, type Reading, type Result, type Settings } from "../actions"
import { box, Chip, danger, ghost, hint, label, Note, primary } from "../_ui"
import { CATEGORY_LABEL, CATEGORY_TONE } from "../_format"

/* ── Connecting ────────────────────────────────────────────────────────────────────────────── */

export function ConnectForm({ defaultIgUserId, defaultPageId }: { defaultIgUserId: string; defaultPageId: string }) {
  const [state, action, pending] = useActionState(connectAccount, {} as Result & { checks?: ConnectCheck[] })
  return (
    <form action={action} className="space-y-3">
      <label className="block">
        <span className={label}>System User access token</span>
        <textarea name="token" rows={3} required autoComplete="off" spellCheck={false} placeholder="EAA…" className={`${box} font-mono`} />
        <span className={hint}>Business Manager → Business settings → Users → System users → Generate new token.</span>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={label}>Instagram account id</span>
          <input name="igUserId" defaultValue={defaultIgUserId} className={`${box} font-mono`} />
        </label>
        <label className="block">
          <span className={label}>Facebook Page id (optional)</span>
          <input name="pageId" defaultValue={defaultPageId} placeholder="Found automatically if left empty" className={`${box} font-mono`} />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Checking with Meta…" : "Connect and check"}
        </button>
        <Note result={state} />
      </div>
      {state.checks && (
        <ul className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          {state.checks.map((c) => (
            <li key={c.step} className="flex gap-2">
              <span className={c.ok ? "text-emerald-700" : "text-rose-700"}>{c.ok ? "✓" : "✕"}</span>
              <span>
                <span className="font-semibold text-slate-900">{c.step}:</span> <span className="text-slate-700">{c.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}

export function DisconnectButton({ accountId, username }: { accountId: string; username: string }) {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={pending}
        className={danger}
        onClick={() =>
          confirm(`Disconnect @${username}? Every campaign pauses and the tokens are deleted. The inbox history is kept.`) &&
          start(async () => setResult(await disconnectAccount(accountId)))
        }
      >
        {pending ? "Disconnecting…" : "Disconnect"}
      </button>
      <Note result={result} />
    </div>
  )
}

/* ── Automation controls ───────────────────────────────────────────────────────────────────── */

const AUTO_ALLOWED = ["praise", "question", "request", "other"] as const

const MODES = [
  {
    key: "manual",
    title: "Manual",
    body: "AI reads and sorts every comment; people write every reply.",
  },
  {
    key: "approve",
    title: "AI drafts, people approve",
    body: "Each comment gets a draft in the brand's voice. Nothing is posted until someone approves it.",
  },
  {
    key: "auto",
    title: "Automatic for safe comments",
    body: "AI replies on its own only to low-risk comments in the categories you tick. Everything else waits for approval.",
  },
] as const

export function AutomationForm({ accountId, initial }: { accountId: string; initial: Settings }) {
  const [s, setS] = useState<Settings>(initial)
  const [pending, start] = useTransition()
  const [result, setResult] = useState<Result | null>(null)
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }))

  return (
    <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Comment automation</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Campaigns run in every mode. These settings decide what happens to all other comments.
        </p>
      </div>

      <label className="flex items-start gap-2 text-xs text-slate-700">
        <input type="checkbox" className="mt-0.5" checked={s.aiEnabled} onChange={(e) => set("aiEnabled", e.target.checked)} />
        <span>
          <span className="font-semibold text-slate-900">AI reads every comment</span>
          <span className={hint}>
            Off: comments land in the inbox unread, and intent and any-comment campaigns cannot run. Keyword campaigns still work.
          </span>
        </span>
      </label>

      <fieldset disabled={!s.aiEnabled} className="space-y-5 disabled:opacity-50">
        <div className="grid gap-2 sm:grid-cols-3">
          {MODES.map((m) => (
            <label key={m.key} className={`cursor-pointer rounded-lg border p-3 text-xs ${s.replyMode === m.key ? "border-slate-900 bg-slate-50" : "border-slate-200"}`}>
              <input type="radio" className="mr-2" checked={s.replyMode === m.key} onChange={() => set("replyMode", m.key)} />
              <span className="font-semibold text-slate-900">{m.title}</span>
              <span className="mt-1 block text-[11px] text-slate-500">{m.body}</span>
            </label>
          ))}
        </div>

        {s.replyMode === "auto" && (
          <div className="grid gap-4 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
            <div>
              <span className={label}>May be answered automatically</span>
              <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-700">
                {AUTO_ALLOWED.map((c) => (
                  <label key={c} className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={s.autoCategories.includes(c)}
                      onChange={(e) =>
                        set("autoCategories", e.target.checked ? [...s.autoCategories, c] : s.autoCategories.filter((x) => x !== c))
                      }
                    />
                    {CATEGORY_LABEL[c]}
                  </label>
                ))}
              </div>
              <span className={hint}>
                Health questions, complaints, spam and abuse are never answered automatically, and nor is anything the AI
                rates medium or high risk.
              </span>
            </div>
            <label className="block">
              <span className={label}>Automatic replies per hour, max</span>
              <input type="number" min={0} max={500} value={s.autoReplyHourlyCap} onChange={(e) => set("autoReplyHourlyCap", Number(e.target.value))} className={box} />
              <span className={hint}>Above this, drafts wait for approval instead.</span>
            </label>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex items-start gap-2 text-xs text-slate-700 sm:col-span-1">
            <input type="checkbox" className="mt-0.5" checked={s.autoHideSpam} onChange={(e) => set("autoHideSpam", e.target.checked)} />
            <span>
              Hide spam and abuse automatically
              <span className={hint}>Hidden from everyone but the author; reversible in Instagram.</span>
            </span>
          </label>
          <label className="block">
            <span className={label}>AI readings per day, max</span>
            <input type="number" min={0} max={20000} value={s.aiDailyLimit} onChange={(e) => set("aiDailyLimit", Number(e.target.value))} className={box} />
            <span className={hint}>Cost ceiling. Beyond it, comments wait unread.</span>
          </label>
          <label className="block">
            <span className={label}>Model</span>
            <input value={s.aiModel} onChange={(e) => set("aiModel", e.target.value)} className={`${box} font-mono`} />
          </label>
        </div>

        <label className="block">
          <span className={label}>Brand voice and rules</span>
          <textarea value={s.brandVoice} onChange={(e) => set("brandVoice", e.target.value)} rows={8} maxLength={4000} className={box} />
          <span className={hint}>
            What the AI knows about PranaJiva and how it should sound. The safety rules (no medical advice, no links, no
            prices, health questions to a person) are built in and cannot be switched off here.
          </span>
        </label>
      </fieldset>

      <div className="flex items-center gap-3">
        <button type="button" disabled={pending} className={primary} onClick={() => start(async () => setResult(await saveSettings(accountId, s)))}>
          {pending ? "Saving…" : "Save settings"}
        </button>
        <Note result={result} />
      </div>
    </section>
  )
}

/* ── Trying a comment ──────────────────────────────────────────────────────────────────────── */

export function TryComment({ accountId }: { accountId: string }) {
  const [text, setText] = useState("")
  const [pending, start] = useTransition()
  const [out, setOut] = useState<{ error?: string; reading?: Reading; keywordCampaign?: string | null; intentCampaign?: string | null } | null>(null)

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Try a comment</h2>
        <p className="mt-0.5 text-xs text-slate-500">See what would happen to a comment. Nothing is stored or sent. Save settings first to test them.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. calendar bhej do please 🙏" className={`${box} mt-0`} />
        <button type="button" disabled={pending || !text.trim()} className={ghost} onClick={() => start(async () => setOut(await testReading(accountId, text)))}>
          {pending ? "Reading…" : "Try it"}
        </button>
      </div>
      {out?.error && <p className="text-xs text-rose-700">{out.error}</p>}
      {out?.reading && (
        <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={CATEGORY_TONE[out.reading.category]}>{CATEGORY_LABEL[out.reading.category] ?? out.reading.category}</Chip>
            <Chip>{out.reading.sentiment}</Chip>
            <Chip>{out.reading.risk} risk</Chip>
            <Chip>{out.reading.language}</Chip>
            {out.reading.needsHuman && <Chip tone="bg-rose-100 text-rose-800">needs a person</Chip>}
          </div>
          <p className="text-slate-600">{out.reading.reason}</p>
          {out.keywordCampaign && <p className="text-emerald-700">Keyword campaign “{out.keywordCampaign}” would fire first.</p>}
          {!out.keywordCampaign && out.intentCampaign && <p className="text-emerald-700">The AI would send campaign “{out.intentCampaign}”.</p>}
          {!out.keywordCampaign && !out.intentCampaign && (
            <p className="text-amber-800">
              No live campaign matched, so nothing would be sent automatically. If this comment asks for a freebie, check that its
              campaign is <strong>active</strong> on the Campaigns tab.
            </p>
          )}
          {out.reading.reply && (
            <p>
              <span className="text-slate-500">{out.keywordCampaign || out.intentCampaign ? "AI draft (not used — the campaign sends its own DM and reply):" : "Draft reply:"}</span>{" "}
              <span className="text-slate-900">{out.reading.reply}</span>
            </p>
          )}
        </div>
      )}
    </section>
  )
}
