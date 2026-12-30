import { TEST_SECRET } from "@/test/secrets";
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DB } from "@/db";
import { auditLog, notifications, users } from "@/db/schema";
import { testDb } from "@/test/pglite";
import { foldHandle } from "./handles";
import { createInvite } from "./invites";
import { StepError, submitAiPref, submitHandle, submitInterests, submitInvite } from "./onboarding";
import { RateLimitedError } from "./rate-limit";
import { STEP, upsertUser } from "./users";

process.env.INVITE_HMAC_SECRET = TEST_SECRET;
const INVITER = "0190f000-0000-7000-8000-0000000000aa";
const ip = { ip: "1.2.3.4", ipHash: "iphash" };
let db: DB;

beforeAll(async () => {
  ({ db } = await testDb());
}, 120_000);
beforeEach(async () => {
  await db.execute(sql`truncate users, invites, rate_limits, audit_log cascade`);
  await db.insert(users).values({
    id: INVITER,
    clerkUserId: "inv",
    handle: "mapfolk",
    handleFold: foldHandle("mapfolk"),
    createdAt: new Date(Date.now() - 30 * 864e5),
  });
});

const fresh = async () =>
  upsertUser(db, { clerkUserId: `c-${Math.random()}`, email: "ada@example.com" });
const reload = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0];

describe("sign-up steps", () => {
  it("runs all the way through and records each step", async () => {
    let u = await fresh();
    expect(u.onboardingStep).toBe(STEP.invite);
    const { code } = await createInvite(db, INVITER);
    expect(await submitInvite(db, u, code, ip)).toBe(INVITER);
    u = await reload(u.id);
    expect(u).toMatchObject({ onboardingStep: STEP.username, invitedBy: INVITER });

    expect(await submitHandle(db, u, "Ada.Mapfolk")).toEqual({ ok: true });
    // the inviter hears that someone joined with their invite
    expect(
      await db.select().from(notifications).where(eq(notifications.userId, INVITER)),
    ).toMatchObject([{ kind: "invite_joined", actorId: u.id }]);
    u = await reload(u.id);
    expect(u).toMatchObject({
      handle: "ada.mapfolk",
      handleFold: "adamapfolk",
      onboardingStep: STEP.interests,
    });

    expect(await submitInterests(db, u, ["historic", "orbit"])).toEqual({ ok: true });
    u = await reload(u.id);
    expect(u.interests).toEqual(["historic", "orbit"]);

    expect(await submitAiPref(db, u, "hide")).toEqual({ ok: true });
    u = await reload(u.id);
    expect(u).toMatchObject({ aiPref: "hide", onboardingStep: STEP.done });

    const actions = (await db.select().from(auditLog)).map((r) => r.action).sort();
    expect(actions).toEqual(["handle_set", "invite_redeemed"]);
  });

  it("can't skip ahead or redo a step", async () => {
    const u = await fresh();
    await expect(submitHandle(db, u, "skipper")).rejects.toBeInstanceOf(StepError);
    await expect(submitAiPref(db, u, "show")).rejects.toBeInstanceOf(StepError);
  });

  it("refuses a taken or look-alike username with suggestions", async () => {
    const u = { ...(await fresh()), onboardingStep: STEP.username };
    await db.update(users).set({ onboardingStep: STEP.username }).where(eq(users.id, u.id));
    const r = await submitHandle(db, u, "rnapfolk");
    expect(r).toMatchObject({ ok: false });
    expect(r.ok === false && r.suggestions?.length).toBe(3);
  });

  it("interests: at least 1, at most 3, only real types", async () => {
    const u = await fresh();
    await db.update(users).set({ onboardingStep: STEP.interests }).where(eq(users.id, u.id));
    const at4 = await reload(u.id);
    expect(await submitInterests(db, at4, [])).toMatchObject({ ok: false });
    expect(await submitInterests(db, at4, ["historic", "orbit", "planet", "farm"])).toMatchObject({
      ok: false,
    });
    expect(await submitInterests(db, at4, ["historic", "not-a-type"])).toEqual({ ok: true });
    expect((await reload(u.id)).interests).toEqual(["historic"]);
  });

  it("the 6th invite try in 10 minutes from one IP is blocked", async () => {
    for (let i = 0; i < 5; i++) {
      const u = await fresh();
      await expect(submitInvite(db, u, "ZZZZ-ZZZZ-ZZZZ", ip)).rejects.toMatchObject({
        code: "invite_not_found",
      });
    }
    const u = await fresh();
    await expect(submitInvite(db, u, "ZZZZ-ZZZZ-ZZZZ", ip)).rejects.toBeInstanceOf(
      RateLimitedError,
    );
  });
});
