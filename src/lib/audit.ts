import type { DB } from "@/db";
import { auditLog } from "@/db/schema";
import { newId } from "./ids";

export type AuditAction =
  | "sign_in"
  | "account_deleted"
  | "terms_accepted"
  | "invite_redeemed"
  | "invite_created"
  | "invite_revoked"
  | "handle_set"
  | "handle_changed"
  | "map_posted"
  | "map_deleted"
  | "report_filed"
  | "mod_action";

export async function audit(
  db: DB,
  actorId: string | null,
  action: AuditAction,
  meta: Record<string, unknown> = {},
  fp?: { ipHash?: string; userAgentHash?: string },
) {
  await db.insert(auditLog).values({
    id: newId(),
    actorId,
    action,
    meta,
    ipHash: fp?.ipHash,
    userAgentHash: fp?.userAgentHash,
  });
}
