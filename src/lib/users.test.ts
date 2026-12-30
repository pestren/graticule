import { Webhook } from "standardwebhooks";
import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { NextRequest } from "next/server";
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { auditLog, users } from "@/db/schema";
import { testDb } from "@/test/pglite";
import { handleClerkEvent, promoteListedAdmin, STEP, upsertUser } from "./users";

let db: DB;
beforeAll(async () => {
  ({ db } = await testDb());
}, 120_000);
beforeEach(async () => {
  await db.execute(sql`truncate users, webhook_events, audit_log cascade`);
  process.env.GRATICULE_ADMIN_EMAILS = "founder@example.com";
});

const created = {
  type: "user.created",
  data: {
    id: "user_1",
    first_name: "Ada",
    last_name: "Map",
    image_url: "https://img.clerk.com/a.png",
    primary_email_address_id: "e1",
    email_addresses: [{ id: "e1", email_address: "ada@example.com" }],
  },
};

describe("Clerk users", () => {
  it("the webhook creates the row once; a replayed event is ignored", async () => {
    expect(await handleClerkEvent(db, "msg_1", created)).toBe(true);
    expect(await handleClerkEvent(db, "msg_1", created)).toBe(false);
    const rows = await db.select().from(users);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      clerkUserId: "user_1",
      email: "ada@example.com",
      displayName: "Ada Map",
      onboardingStep: STEP.invite,
    });
  });

  it("first visit and webhook together still make one row", async () => {
    await upsertUser(db, { clerkUserId: "user_1" });
    await handleClerkEvent(db, "msg_2", created);
    const rows = await db.select().from(users);
    expect(rows).toHaveLength(1);
    expect(rows[0].email).toBe("ada@example.com");
  });

  it("admin emails skip the invite step", async () => {
    const u = await upsertUser(db, { clerkUserId: "user_f", email: "Founder@example.com" });
    expect(u).toMatchObject({ role: "admin", onboardingStep: STEP.username });
  });

  it("an account made before its email was listed becomes admin at its next sign-in", async () => {
    const before = await upsertUser(db, { clerkUserId: "user_late", email: "later@example.com" });
    expect(before.role).toBe("member");
    process.env.GRATICULE_ADMIN_EMAILS = "founder@example.com,later@example.com";
    try {
      // on every page load the viewer's row goes through promoteListedAdmin
      expect((await promoteListedAdmin(db, before)).role).toBe("admin");
      const after = await upsertUser(db, { clerkUserId: "user_late", email: "later@example.com" });
      expect(after.role).toBe("admin");
    } finally {
      process.env.GRATICULE_ADMIN_EMAILS = "founder@example.com";
    }
    // a moderator stays a moderator: only "member" is ever raised
    const m = await upsertUser(db, { clerkUserId: "user_other", email: "o@example.com" });
    expect(m.role).toBe("member");
  });

  it("a new session writes a sign_in audit row", async () => {
    await handleClerkEvent(db, "msg_5", created);
    await handleClerkEvent(db, "msg_6", {
      type: "session.created",
      data: { id: "sess_1", user_id: "user_1" } as never,
    });
    const rows = await db.select().from(auditLog);
    expect(rows.map((r) => r.action)).toEqual(["sign_in"]);
  });

  it("deleting the Clerk account wipes personal fields", async () => {
    await handleClerkEvent(db, "msg_3", created);
    await handleClerkEvent(db, "msg_4", { type: "user.deleted", data: { id: "user_1" } });
    const [u] = await db.select().from(users).where(eq(users.clerkUserId, "user_1"));
    expect(u).toMatchObject({ status: "deleted", email: null, displayName: null });
  });
});

describe("webhook signature", () => {
  const secret = "whsec_" + Buffer.from("a-test-signing-secret-32-bytes!!").toString("base64");
  const body = JSON.stringify(created);
  function request(sig: string) {
    const ts = Math.floor(Date.now() / 1000);
    const wh = new Webhook(secret);
    const good = wh.sign("msg_9", new Date(ts * 1000), body);
    return new NextRequest("http://localhost/api/webhooks/clerk", {
      method: "POST",
      body,
      headers: {
        "svix-id": "msg_9",
        "svix-timestamp": String(ts),
        "svix-signature": sig === "good" ? good : "v1,AAAA",
      },
    });
  }
  it("accepts a correctly signed event", async () => {
    await expect(verifyWebhook(request("good"), { signingSecret: secret })).resolves.toMatchObject({
      type: "user.created",
    });
  });
  it("rejects a forged one", async () => {
    await expect(verifyWebhook(request("bad"), { signingSecret: secret })).rejects.toThrow();
  });
});
