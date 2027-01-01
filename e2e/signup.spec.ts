/**
 * The full sign-up (TODO D10): Join page (Google or email code; test email + 424242) → invite → username → interests → AI → For You.
 * Uses Clerk's test mode (…+clerk_test@ emails, code 424242) and a fresh inviter made by the test; @ogmapfolk (seed) for the look-alike check.
 * Needs .env.local with the dev database and Clerk test keys.
 */
import { createClerkClient } from "@clerk/backend";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { config } from "dotenv";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../src/db";
import { searchCounts, users } from "../src/db/schema";
import { foldHandle } from "../src/lib/handles";
import { newId } from "../src/lib/ids";
import { createPosterInvite } from "../src/lib/invites";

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
  const [seeded] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.handle, "ogmapfolk"));
  test.skip(!seeded, "run npm run db:seed first (the look-alike check needs @ogmapfolk)");
  // a fresh inviter each run, so the 5-a-day invite limit never blocks the test
  const stamp = Date.now() % 1_000_000;
  const inviter = { id: newId(), handle: `inviter${stamp}` };
  await db.insert(users).values({
    id: inviter.id,
    clerkUserId: `e2e_${stamp}`,
    handle: inviter.handle,
    handleFold: foldHandle(inviter.handle),
    onboardingStep: 6,
    role: "admin", // so it can make a poster invite: the new member may post before 100 karma
    createdAt: new Date(Date.now() - 30 * 864e5),
  });
  // poster invites are capped at 25 site-wide; free the dev database's slots from earlier runs
  await db.execute(sql`update invites set revoked_at = now() where can_post and used_at is null`);
  const { code } = await createPosterInvite(db, inviter.id);
  // repeated local runs share one IP; start each run with a clean redeem counter (dev database only)
  await db.execute(sql`delete from rate_limits where key like 'inviteRedeemIp:%'`);

  // Join offers Google or an email code; never a password box
  await setupClerkTestingToken({ page });
  await page.goto("/join");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);

  // email path through our own screen: Clerk test emails accept the code 424242
  const email = `graticule${stamp}+clerk_test@example.com`;
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("Code").fill("424242");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  const clerkApi = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY! });
  try {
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

    // step 3: too short a name part is refused with suggestions, then a free one (+ "mapfolk")
    await page.getByLabel("Username").fill("x");
    await expect(page.getByText(/Pick at least 2 characters before/)).toBeVisible();
    await expect(page.getByText("Suggestions:")).toBeVisible();
    await page.getByLabel("Username").fill(`t${stamp}`);
    await expect(page.getByText(`@t${stamp}mapfolk is available`)).toBeVisible();
    // Next waits for the 18+ and terms box
    await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
    await page.getByRole("checkbox", { name: /18 or older/ }).check();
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
      .where(eq(users.handle, `t${stamp}mapfolk`));
    expect(me).toMatchObject({
      invitedBy: inviter.id,
      interests: ["historic", "orbit", "planet"],
      aiPref: "blur",
      onboardingStep: 6,
      canPost: true,
    });
    // joined with a poster invite: posting is open at 0 karma
    await page.goto("/new");
    await expect(page.getByText(/Not enough karma/)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "New map" })).toBeVisible();

    // E6: members get infinite scroll past the first 30 maps, with no repeats
    await page.goto("/explore");
    const tiles = page.locator("#all-maps a[href^='/m/']");
    await expect(tiles).toHaveCount(30);
    await page.mouse.wheel(0, 30_000);
    await expect.poll(() => tiles.count(), { timeout: 15_000 }).toBeGreaterThan(30);
    const hrefs = await tiles.evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(new Set(hrefs).size).toBe(hrefs.length);

    // E8 + E7: search finds maps even with a typo, and the search is counted
    await page.goto("/search?q=Milpitsa");
    await expect(page.getByRole("heading", { name: "Maps for ‘Milpitsa’" })).toBeVisible();
    await expect.poll(() => page.locator("main a[href^='/m/']").count()).toBeGreaterThan(0);
    const [counted] = await db
      .select({ n: searchCounts.n })
      .from(searchCounts)
      .where(eq(searchCounts.term, "milpitsa"));
    expect(counted?.n).toBeGreaterThan(0);

    // D11: the new member's Invites page — the limits show and hold
    await page.goto("/settings/invites");
    await expect(page.getByTestId("invites-left")).toHaveText("25");
    await expect(page.getByText("0 / 5")).toBeVisible();
    await expect(page.getByText("Poster invites")).toHaveCount(0); // admins only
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
    // remove the test account from Clerk again
    const { data } = await clerkApi.users.getUserList({ emailAddress: [email] });
    for (const u of data) await clerkApi.users.deleteUser(u.id).catch(() => {});
  }
});
