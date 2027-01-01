import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/db";
import { auditLog } from "@/db/schema";

import { TERMS_VERSION } from "./terms-version";

export { TERMS_VERSION };

/** Has this member agreed to the current Terms? (one indexed lookup, once per request) */
export const acceptedCurrentTerms = cache(async (userId: string) => {
  const rows = await getDb()
    .select({ id: auditLog.id })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.actorId, userId),
        eq(auditLog.action, "terms_accepted"),
        sql`${auditLog.meta}->>'terms' = ${TERMS_VERSION}`,
      ),
    )
    .limit(1);
  return rows.length > 0;
});
