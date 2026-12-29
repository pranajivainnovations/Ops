"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import type { IgMediaRow } from "@/lib/pranajiva/instagram"

import { saveCampaign, syncMedia, type CampaignInput, type Result } from "../actions"
import { box, ghost, hint, label, Note, primary } from "../_ui"
import { ACTION_LABEL, MATCH_LABEL, TRIGGER_LABEL } from "../_format"
import type { CampaignDraft } from "./defaults"

/* datetime-local works in the browser's zone; these screens are always IST. */
const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 16) : "")
const fromLocal = (v: string) => (v ? `${v}:00+05:30` : null)

function TemplateList({
  title,
  items,
  setItems,
  rows,
  max,
  maxLen,
  help,
}: {
  title: string
  items: string[]
  setItems: (v: string[]) => void
  rows: number
  max: number
  maxLen: number
  help: string
}) {
  return (
    <div>
      <span className={label}>{title}</span>
      <div className="mt-1 space-y-2">
        {items.map((t, i) => (
          <div key={i} className="flex gap-2">
            <textarea
              value={t}
              rows={rows}
              maxLength={maxLen}
              onChange={(e) => setItems(items.map((x, j) => (j === i ? e.target.value : x)))}
              className={`${box} mt-0`}
              aria-label={`${title} ${i + 1}`}
            />
            {items.length > 1 && (
              <button type="button" className={`${ghost} self-start`} onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Remove">
                ✕
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 flex items-center gap-3">
        {items.length < max && (
          <button type="button" className="text-xs font-semibold text-slate-700 underline" onClick={() => setItems([...items, ""])}>
            Add another version
          </button>
        )}
        <span className="text-[11px] text-slate-500">{help}</span>
      </div>
    </div>
  )
}

export function CampaignForm({
  accountId,
  initial,
  media,
  offers = [],
}: {
  accountId: string
  initial: CampaignDraft
  media: IgMediaRow[]
  /** PranaJiva offers that have not ended, for the optional {offer} link. */
  offers?: { id: string; name: string; status: string }[]
}) {
  const router = useRouter()
  const [d, setD] = useState<CampaignDraft>(initial)
  const kw = initial.triggers.find((t) => t.kind === "keyword")
  const it = initial.triggers.find((t) => t.kind === "intent")
  const [anyComment, setAnyComment] = useState(initial.triggers.some((t) => t.kind === "any_comment"))
  const [useKeywords, setUseKeywords] = useState(Boolean(kw))
  const [keywords, setKeywords] = useState((kw?.keywords ?? []).join(", "))
  const [matchMode, setMatchMode] = useState<"exact" | "word" | "contains">(kw?.matchMode ?? "word")
  const [useIntent, setUseIntent] = useState(Boolean(it))
  const [intent, setIntent] = useState(it?.intent ?? "")
  const [respond, setRespond] = useState<"dm" | "reply" | "both">(
    initial.dmTemplates.length && initial.replyTemplates.length ? "both" : initial.replyTemplates.length && !initial.dmTemplates.length ? "reply" : "dm"
  )
  const [allPosts, setAllPosts] = useState(!initial.mediaIds?.length)
  const [result, setResult] = useState<Result | null>(null)
  const [pending, start] = useTransition()
  const [syncing, startSync] = useTransition()

  const set = <K extends keyof CampaignDraft>(k: K, v: CampaignDraft[K]) => setD((x) => ({ ...x, [k]: v }))
  const selected = d.mediaIds ?? []
  const toggle = (id: string) => set("mediaIds", selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  const postsMode = anyComment ? "selected" : allPosts ? "all" : "selected"

  const triggers = (): CampaignInput["triggers"] =>
    anyComment
      ? [{ kind: "any_comment" }]
      : [
          ...(useKeywords
            ? [{ kind: "keyword" as const, matchMode, keywords: keywords.split(/[,\n]/).map((k) => k.trim()).filter(Boolean) }]
            : []),
          ...(useIntent ? [{ kind: "intent" as const, intent }] : []),
        ]

  const save = (status: "active" | "paused") =>
    start(async () => {
      const input: CampaignInput = {
        campaignId: d.id,
        accountId,
        name: d.name,
        status,
        triggers: triggers(),
        mediaIds: postsMode === "all" ? [] : selected,
        respondWith: respond,
        dmTemplates: respond === "reply" ? [] : d.dmTemplates.filter((t) => t.trim()),
        replyTemplates: respond === "dm" ? [] : d.replyTemplates.filter((t) => t.trim()),
        lateReplyTemplates: respond === "reply" ? [] : (d.lateTemplates ?? []).filter((t) => t.trim()),
        hideAfter: d.hideAfter,
        linkUrl: d.linkUrl ?? "",
        resourceName: d.resourceName ?? "",
        offerCampaignId: d.offerCampaignId ?? null,
        oncePerPerson: anyComment ? true : d.oncePerPerson,
        dailyDmCap: d.dailyDmCap,
        priority: d.priority,
        startsAt: d.startsAt,
        endsAt: d.endsAt,
      }
      const r = await saveCampaign(input)
      setResult(r)
      if (r.id && !d.id) router.replace(`/pranajiva/instagram/campaigns/${r.id}`)
      else if (!r.error) router.refresh()
    })

  return (
    <div className="max-w-4xl space-y-6">
      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_140px]">
        <label className="block">
          <span className={label}>Campaign name</span>
          <input value={d.name} onChange={(e) => set("name", e.target.value)} maxLength={120} className={box} />
        </label>
        <label className="block">
          <span className={label}>Priority</span>
          <input type="number" min={1} max={1000} value={d.priority} onChange={(e) => set("priority", Number(e.target.value))} className={box} />
          <span className={hint}>Lower wins when two match.</span>
        </label>
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-900">When does it fire?</h2>
        <p className="text-[11px] text-slate-500">Tick one or both — either is enough. Keywords answer instantly; intent catches people who ask in their own words.</p>

        <div className={`space-y-3 rounded-lg border p-3 ${useKeywords && !anyComment ? "border-slate-900" : "border-slate-200"}`}>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={useKeywords && !anyComment} disabled={anyComment} onChange={(e) => setUseKeywords(e.target.checked)} />
            <span className="font-semibold text-slate-900">{TRIGGER_LABEL.keyword}</span>
            <span className="text-slate-500">— the comment contains a word you choose. Instant, no AI.</span>
          </label>
          {useKeywords && !anyComment && (
            <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
              <label className="block">
                <span className={label}>Keywords</span>
                <input value={keywords} onChange={(e) => setKeywords(e.target.value)} className={box} />
                <span className={hint}>Comma separated, any number. Capitals, punctuation and emoji are ignored; Hindi works.</span>
              </label>
              <label className="block">
                <span className={label}>Match</span>
                <select value={matchMode} onChange={(e) => setMatchMode(e.target.value as typeof matchMode)} className={box}>
                  {(["word", "exact", "contains"] as const).map((m) => (
                    <option key={m} value={m}>
                      {MATCH_LABEL[m]}
                    </option>
                  ))}
                </select>
                <span className={hint}>
                  {matchMode === "exact"
                    ? "The whole comment is the keyword: “Calendar 🙏” yes, “send calendar” no."
                    : matchMode === "word"
                    ? "Keyword as a whole word: “send calendar” yes, “calendars” no."
                    : "Keyword anywhere: “calendars”, “mycalendar” — catches more, including some you did not mean."}
                </span>
              </label>
            </div>
          )}
        </div>

        <div className={`space-y-3 rounded-lg border p-3 ${useIntent && !anyComment ? "border-slate-900" : "border-slate-200"}`}>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={useIntent && !anyComment} disabled={anyComment} onChange={(e) => setUseIntent(e.target.checked)} />
            <span className="font-semibold text-slate-900">{TRIGGER_LABEL.intent}</span>
            <span className="text-slate-500">— the AI recognises the request in any wording, Hindi, English or Hinglish.</span>
          </label>
          {useIntent && !anyComment && (
            <label className="block">
              <span className={label}>What are people asking for?</span>
              <textarea value={intent} onChange={(e) => setIntent(e.target.value)} rows={3} maxLength={600} className={box} />
              <span className={hint}>
                Plain words; the AI matches “pdf bhejo”, “mujhe bhi chahiye”, “link please”, “कैलेंडर भेजिए”. Needs AI on in Settings.
              </span>
            </label>
          )}
        </div>

        <div className={`rounded-lg border p-3 ${anyComment ? "border-slate-900" : "border-slate-200"}`}>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={anyComment} onChange={(e) => setAnyComment(e.target.checked)} />
            <span className="font-semibold text-slate-900">{TRIGGER_LABEL.any_comment}</span>
            <span className="text-slate-500">— every safe, positive comment on the posts you pick. Used on its own.</span>
          </label>
        </div>

        {anyComment && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
            To keep this within Instagram&apos;s messaging rules, an any-comment campaign only ever: runs on the posts you
            select; answers top-level comments (not replies inside someone else&apos;s thread); sends one DM per person; skips
            spam, abuse, complaints, health questions and negative or risky comments (AI reads every comment first, so
            AI must be on). The DM should give what the post promised, not advertise.
          </p>
        )}

        <div>
          <span className={label}>On which posts</span>
          {!anyComment && (
            <div className="mt-1 flex flex-wrap gap-4 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input type="radio" checked={allPosts} onChange={() => setAllPosts(true)} /> Every post and reel, including future ones
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="radio" checked={!allPosts} onChange={() => setAllPosts(false)} /> Only the ones I pick
              </label>
            </div>
          )}
          <p className="mt-1 text-[11px] text-slate-500">
            This is where the keywords fire on their own. On any other post, the AI still sends this campaign when someone
            clearly asks for it (“calendar kaise milega?” under a different reel).
          </p>
          {postsMode === "selected" && (
            <div className="mt-3">
              {media.length === 0 ? (
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  No posts loaded yet.
                  <button
                    type="button"
                    className={ghost}
                    disabled={syncing}
                    onClick={() => startSync(async () => { setResult(await syncMedia(accountId)); router.refresh() })}
                  >
                    {syncing ? "Loading…" : "Load posts from Instagram"}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
                  {media.map((m) => {
                    const on = selected.includes(m.mediaId)
                    return (
                      <button
                        key={m.mediaId}
                        type="button"
                        onClick={() => toggle(m.mediaId)}
                        className={`relative overflow-hidden rounded-lg border-2 text-left ${on ? "border-emerald-500" : "border-transparent"}`}
                        title={m.caption ?? ""}
                        aria-pressed={on}
                      >
                        <div className="aspect-[4/5] bg-slate-100">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {m.thumbnail && <img src={m.thumbnail} alt="" className="h-full w-full object-cover" />}
                        </div>
                        <p className="truncate p-1 text-[10px] text-slate-600">{m.caption?.split("\n")[0] || "No caption"}</p>
                        {on && <span className="absolute right-1 top-1 rounded-full bg-emerald-500 px-1.5 text-[10px] font-bold text-white">✓</span>}
                      </button>
                    )
                  })}
                </div>
              )}
              <p className={hint}>{selected.length} selected. New posts appear after “Refresh posts” on the Posts tab.</p>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-900">What does it do?</h2>
        <div className="flex flex-wrap gap-4 text-xs text-slate-700">
          {(["both", "dm", "reply"] as const).map((a) => (
            <label key={a} className="inline-flex items-center gap-2">
              <input type="radio" checked={respond === a} onChange={() => setRespond(a)} /> {ACTION_LABEL[a]}
            </label>
          ))}
          <label className="inline-flex items-center gap-2 border-l border-slate-200 pl-4">
            <input type="checkbox" checked={d.hideAfter} onChange={(e) => set("hideAfter", e.target.checked)} /> Then hide the comment
          </label>
        </div>
        {d.hideAfter && (
          <p className="text-[11px] text-slate-500">
            Hidden from everyone but its author once answered — useful when many identical comments would crowd the post.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={label}>Link (used as {"{link}"})</span>
            <input value={d.linkUrl ?? ""} onChange={(e) => set("linkUrl", e.target.value)} placeholder="https://pranajiva.in/…" className={box} />
            <span className={hint}>A page, a PDF in /downloads, a product. Add utm_ tags to see the visits in analytics.</span>
          </label>
          <label className="block">
            <span className={label}>Resource name (used as {"{resource}"})</span>
            <input value={d.resourceName ?? ""} onChange={(e) => set("resourceName", e.target.value)} maxLength={160} className={box} />
          </label>
          <label className="block sm:col-span-2">
            <span className={label}>Offer (optional, used as {"{offer}"} in DMs)</span>
            <select value={d.offerCampaignId ?? ""} onChange={(e) => set("offerCampaignId", e.target.value || null)} className={box}>
              <option value="">No offer</option>
              {offers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.status})
                </option>
              ))}
            </select>
            <span className={hint}>
              Write everything about the offer (the discount, the code, the free gift) on the same line as {"{offer}"}, for example
              “15% off your first order: {"{offer}"}”. It becomes the offer’s link when the DM is sent — and if the offer is not running then
              (paused, ended, not started, used up or Offers switched off), that whole line is left out, so the DM never promises an offer
              that has stopped. Saving is refused if offer wording sits on another line. Never in public replies.
            </span>
          </label>
        </div>

        {respond !== "reply" && (
          <TemplateList
            title="DM message"
            items={d.dmTemplates.length ? d.dmTemplates : [""]}
            setItems={(v) => set("dmTemplates", v)}
            rows={6}
            max={10}
            maxLen={900}
            help="{username} {link} {resource} {offer} are filled in. One version is picked at random per person."
          />
        )}
        {respond !== "dm" && (
          <TemplateList
            title="Public reply"
            items={d.replyTemplates.length ? d.replyTemplates : [""]}
            setItems={(v) => set("replyTemplates", v)}
            rows={2}
            max={15}
            maxLen={300}
            help="No links here — Instagram treats them as spam. Several versions, so 200 replies do not look like a bot."
          />
        )}
        {respond !== "reply" && (
          <TemplateList
            title="Public reply for comments older than 7 days (optional)"
            items={d.lateTemplates?.length ? d.lateTemplates : [""]}
            setItems={(v) => set("lateTemplates", v)}
            rows={2}
            max={15}
            maxLen={300}
            help="Instagram allows a DM only within 7 days of the comment. For older ones this reply asks them to DM us the keyword, and the campaign answers that DM with the link. Leave empty to skip older comments."
          />
        )}
      </section>

      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex items-start gap-2 text-xs text-slate-700 sm:col-span-2">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={anyComment || d.oncePerPerson}
            disabled={anyComment}
            onChange={(e) => set("oncePerPerson", e.target.checked)}
          />
          <span>
            One DM per person for this campaign
            <span className={hint}>{anyComment ? "Always on for any-comment campaigns." : "Someone who comments three times gets it once."}</span>
          </span>
        </label>
        <label className="block">
          <span className={label}>DMs per 24 hours, max</span>
          <input type="number" min={1} max={5000} value={d.dailyDmCap} onChange={(e) => set("dailyDmCap", Number(e.target.value))} className={box} />
        </label>
        <div />
        <label className="block">
          <span className={label}>Starts (optional)</span>
          <input type="datetime-local" value={toLocal(d.startsAt)} onChange={(e) => set("startsAt", fromLocal(e.target.value))} className={box} />
        </label>
        <label className="block">
          <span className={label}>Ends (optional)</span>
          <input type="datetime-local" value={toLocal(d.endsAt)} onChange={(e) => set("endsAt", fromLocal(e.target.value))} className={box} />
        </label>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={pending} onClick={() => save("active")} className={primary}>
          {pending ? "Saving…" : d.status === "active" ? "Save (stays live)" : "Save and activate"}
        </button>
        <button type="button" disabled={pending} onClick={() => save("paused")} className={ghost}>
          {d.status === "active" ? "Save and pause" : "Save paused"}
        </button>
        <Note result={result} />
      </div>
    </div>
  )
}
