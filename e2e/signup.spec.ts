/**
 * The full sign-up (TODO D10): Google-only Join page → (test ticket sign-in) → invite → username → interests → AI → For You.
 * Uses Clerk's test mode (…+clerk_test@ emails, code 424242) and a fresh inviter made by the test; @mapguy (seed) for the look-alike check.
 * Needs .env.local with the dev database and Clerk test keys.
 */
import { createClerkClient } from "@clerk/backend";
import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { config } from "dotenv";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../src/db";
import { users } from "../src/db/schema";
import { foldHandle } from "../src/lib/handles";
import { newId } from "../src/lib/ids";
import { createInvite } from "../src/lib/invites";

config({ path: ".env.local", quiet: true });

test("join with an invite and land on For You; leaving halfway resumes at the same step", async ({
  page,
}) => {
  test.setTimeout(120_000);
  test.skip(
    !process.env.CLERK_SECRET_KEY || !process.env.DATABASE_URL,
    "needs .env.local with the dev database and Clerk test keys",
  );
  const db = getDb();
  const [seeded] = await db.select({ id: users.id }).from(users).where(eq(users.handle, "mapguy"));
  test.skip(!seeded, "run npm run db:seed first (the look-alike check needs @mapguy)");
  // a fresh inviter each run, so the 5-a-day invite limit never blocks the test
  const stamp = Date.now() % 1_000_000;
  const inviter = { id: newId(), handle: `inviter${stamp}` };
  await db.insert(users).values({
    id: inviter.id,
    clerkUserId: `e2e_${stamp}`,
    handle: inviter.handle,
    handleFold: foldHandle(inviter.handle),
    onboardingStep: 6,
    createdAt: new Date(Date.now() - 30 * 864e5),
  });
  const { code } = await createInvite(db, inviter.id);
  // repeated local runs share one IP; start each run with a clean redeem counter (dev database only)
  await db.execute(sql`delete from rate_limits where key like 'inviteRedeemIp:%'`);

  // Join is Google-only: one button, no email or password fields
  await setupClerkTestingToken({ page });
  await page.goto("/join");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);

  // Google itself can't be automated, so the test makes the Clerk account directly and signs in with a one-time ticket
  const clerkApi = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY! });
  const email = `graticule${stamp}+clerk_test@example.com`;
  const clerkUser = await clerkApi.users.createUser({
    emailAddress: [email],
    skipPasswordRequirement: true,
  });
  test.info().attach("clerk user", { body: clerkUser.id });
  try {
    await clerk.signIn({ page, emailAddress: email });
    await page.goto("/home");
    await page.waitForURL(/\/onboarding/, { timeout: 30_000 });

    // step 2: a wrong code is refused clearly, the right one shows the inviter
    await page.getByLabel("Invite code").fill("ZZZZ-ZZZZ-ZZZZ");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("That code doesn't exist. Check for typos.")).toBeVisible();
    await page.getByLabel("Invite code").fill(code.toLowerCase());
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText(`Invited by @${inviter.handle}`)).toBeVisible();

    // leaving now and coming back resumes at the username step
    await page.getByLabel("Username").waitFor();
    await page.goto("/home");
    await expect(page).toHaveURL(/\/onboarding/);
    await expect(page.getByText("Choose a username")).toBeVisible();

    // step 3: look-alike refused with suggestions, then a free one
    await page.getByLabel("Username").fill("rnapguy");
    await expect(page.getByText("That's too close to an existing username.")).toBeVisible();
    await expect(page.getByText("Suggestions:")).toBeVisible();
    await page.getByLabel("Username").fill(`tester${stamp}`);
    await expect(page.getByText(`@tester${stamp} is available`)).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();

    // step 4: 3 picks max, the rest greyed out
    await expect(page.getByText("What maps would you like to see?")).toBeVisible();
    for (const t of ["Historic", "Orbit", "Planet"])
      await page.getByRole("button", { name: new RegExp(t) }).click();
    await expect(page.getByRole("button", { name: /Farm/ })).toBeDisabled();
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    // step 5: Blur is the default
    await expect(page.getByRole("radio", { name: /Blur them/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.getByRole("button", { name: "Start exploring" }).click();
    await page.waitForURL(/\/home/);

    const [me] = await db
      .select()
      .from(users)
      .where(eq(users.handle, `tester${stamp}`));
    expect(me).toMatchObject({
      invitedBy: inviter.id,
      interests: ["historic", "orbit", "planet"],
      aiPref: "blur",
      onboardingStep: 6,
    });

    // D11: the new member's Invites page — the limits show and hold
    await page.goto("/settings/invites");
    await expect(page.getByTestId("invites-left")).toHaveText("25");
    await expect(page.getByText("0 / 5")).toBeVisible();
    await page.getByRole("button", { name: "Create invite link" }).click();
    const link = page.getByTestId("invite-link");
    await expect(link).toContainText("/join?invite=");
    await expect(page.getByTestId("invites-left")).toHaveText("24");
    await expect(page.getByText(/^Waiting · expires/)).toBeVisible();
    await page.getByRole("button", { name: "Revoke" }).click();
    await expect(page.getByText("Revoked", { exact: true })).toBeVisible();
    await expect(page.getByTestId("invites-left")).toHaveText("25"); // a revoked, unused code is given back

    // the link remembers the code for whoever opens it
    const url = (await link.textContent())!;
    const other = await page.context().browser()!.newContext();
    const p2 = await other.newPage();
    await p2.goto(url);
    expect((await other.cookies()).find((c) => c.name === "g_invite")?.value).toBe(
      url.split("invite=")[1],
    );
    await other.close();
  } finally {
    await clerkApi.users.deleteUser(clerkUser.id).catch(() => {});
  }
});
