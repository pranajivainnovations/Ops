import Link from "next/link"

import { EmptyRow } from "../_components/section"
import { instagramReady, loadAccount, type IgAccount } from "@/lib/pranajiva/instagram"

/**
 * The two states every Instagram screen has to handle before it can show anything: the tables are
 * not installed yet, or no account is connected. Returns the account, or the screen to show instead.
 */
export async function gate(): Promise<{ account: IgAccount } | { screen: React.ReactNode }> {
  if (!(await instagramReady())) {
    return {
      screen: (
        <div className="p-6">
          <EmptyRow>
            The Instagram tables are not in this database yet. They arrive with backend migration
            1729400000000-CreateInstagramAutomation.
          </EmptyRow>
        </div>
      ),
    }
  }
  const account = await loadAccount()
  if (!account) {
    return {
      screen: (
        <div className="p-6">
          <EmptyRow>
            No Instagram account is connected.{" "}
            <Link href="/pranajiva/instagram/settings" className="font-semibold text-slate-900 underline">
              Connect @pranajiva.in in Settings
            </Link>
            .
          </EmptyRow>
        </div>
      ),
    }
  }
  return { account }
}
