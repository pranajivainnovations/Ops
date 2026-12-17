import { getDbPool } from "@/lib/db"

/**
 * Writes on the PranaJiva Homepage and Hamper contents screens need an active OPS account. A
 * session outlives a deactivation by up to seven days, so the account is checked at the moment of
 * writing (as Ingredient links does). OPS has no roles: any active user may save, publish and
 * restore (owner decision, 9 Dec 2026 — roles are a later, separate project).
 */
export class InactiveAccountError extends Error {}

export async function assertActiveOpsUser(id: string): Promise<void> {
  const { rows } = await getDbPool().query(`SELECT 1 FROM baker_network.ops_users WHERE id::text = $1 AND is_active`, [id])
  if (!rows.length) throw new InactiveAccountError("Your OPS account is not active, so nothing was changed.")
}
