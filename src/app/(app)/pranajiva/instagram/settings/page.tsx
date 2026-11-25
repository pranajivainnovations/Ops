import { EmptyRow } from "../../_components/section"
import { instagramReady, loadAccount } from "@/lib/pranajiva/instagram"

import { getSettings } from "../actions"
import { when } from "../_format"
import { AutomationForm, ConnectForm, DisconnectButton, TryComment } from "./forms"

export const dynamic = "force-dynamic"

const PRANAJIVA_IG_ID = "17841480323662890"

export default async function SettingsPage() {
  if (!(await instagramReady())) {
    return (
      <div className="p-6">
        <EmptyRow>The Instagram tables are not in this database yet. They arrive with backend migration 1729400000000.</EmptyRow>
      </div>
    )
  }
  const account = await loadAccount()
  const settings = account ? await getSettings(account.id) : null

  return (
    <div className="max-w-4xl space-y-8 p-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-bold text-slate-900">Connection</h2>
        {account && (
          <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-[180px_1fr]">
            <dt className="text-slate-500">Instagram</dt>
            <dd>
              @{account.username} <span className="font-mono text-slate-400">{account.igUserId}</span>{" "}
              <span className={account.status === "active" ? "text-emerald-700" : "text-rose-700"}>{account.status}</span>
            </dd>
            <dt className="text-slate-500">Facebook Page (sends DMs)</dt>
            <dd className={account.pageId ? "" : "text-rose-700"}>
              {account.pageId ? `${account.pageName ?? ""} (${account.pageId})` : "Not linked — DMs cannot be sent"}
            </dd>
            <dt className="text-slate-500">App installed on the Page</dt>
            <dd className={account.webhookSubscribed ? "" : "text-rose-700"}>{account.webhookSubscribed ? "Yes" : "No — comments may not arrive"}</dd>
            <dt className="text-slate-500">Token</dt>
            <dd>
              System user · …{account.tokenLast4 ?? "????"} · {account.tokenExpiresAt ? `expires ${when(account.tokenExpiresAt)}` : "never expires"}
            </dd>
            <dt className="text-slate-500">Permissions</dt>
            <dd className="break-words text-slate-600">{account.scopes.length ? account.scopes.join(", ") : "not reported by Meta"}</dd>
            <dt className="text-slate-500">Last daily check</dt>
            <dd>{when(account.lastCheckedAt)}</dd>
            <dt className="text-slate-500">Webhook URL</dt>
            <dd className="font-mono">https://api.pranajiva.in/hooks/meta</dd>
            {account.lastError && (
              <>
                <dt className="text-rose-700">Last problem</dt>
                <dd className="text-rose-700">{account.lastError}</dd>
              </>
            )}
          </dl>
        )}
        <div className="mt-4 border-t border-slate-100 pt-4">
          <p className="mb-3 text-xs text-slate-500">
            {account
              ? "Paste a token again to replace it or to re-run the checks (Page link, webhook install)."
              : "Paste the System User access token from Business Manager. It is checked with Meta, then stored encrypted on the server; nobody can read it back."}
          </p>
          <ConnectForm defaultIgUserId={account?.igUserId ?? PRANAJIVA_IG_ID} defaultPageId={account?.pageId ?? ""} />
        </div>
        {account && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <DisconnectButton accountId={account.id} username={account.username} />
          </div>
        )}
      </section>

      {account && settings?.settings && (
        <>
          <AutomationForm accountId={account.id} initial={settings.settings} />
          <TryComment accountId={account.id} />
        </>
      )}
      {account && settings?.error && <EmptyRow>Could not load the automation settings: {settings.error}</EmptyRow>}
    </div>
  )
}
