/**
 * The member side end to end (I17 and screens 03, 09, 10, 13): log in with an email code, the
 * greyed-out Map post under 100 karma, the map page (like, save to a new private collection,
 * comment, report), posting a map with a source, a follower seeing it in Following, the signed-out
 * share view, and a moderator dismissing the report.
 * Needs .env.local with the dev database and Clerk test keys, and `npm run db:seed`.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClerkClient } from "@clerk/backend";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { config } from "dotenv";
import { and, eq, isNull, like } from "drizzle-orm";
import sharp from "sharp";
import { getDb } from "../src/db";
import {
  collections,
  comments,
  follows,
  maps,
  notifications,
  reports,
  users,
} from "../src/db/schema";
import { foldHandle } from "../src/lib/handles";
import { newId } from "../src/lib/ids";
import { act } from "../src/lib/moderation-queue";
import { followingFeed } from "../src/lib/social";

config({ path: ".env.local", quiet: true });

test("member: map page, save, comment, report, post a map, follower sees it", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  test.skip(!process.env.CLERK_SECRET_KEY || !process.env.DATABASE_URL, "needs .env.local");
  const db = getDb();
  const [seeded] = await db
    .select({ id: maps.id, slug: maps.slug, ownerId: maps.ownerId })
    .from(maps)
    .where(eq(maps.status, "ready"))
    .limit(1);
  test.skip(!seeded, "run npm run db:seed first");

  const stamp = Date.now() % 1_000_000;
  const email = `poster${stamp}+clerk_test@example.com`;
  const handle = `poster${stamp}`;
  const clerkApi = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY! });
  const cu = await clerkApi.users.createUser({
    emailAddress: [email],
    skipPasswordRequirement: true,
  });
  const meId = newId();
  await db.insert(users).values({
    id: meId,
    clerkUserId: cu.id,
    email,
    handle,
    handleFold: foldHandle(handle),
    onboardingStep: 6,
    interests: ["historic", "orbit", "3d"],
    karma: 38,
  });
  const followerId = newId();
  await db.insert(users).values({
    id: followerId,
    clerkUserId: `e2e_f_${stamp}`,
    handle: `fan${stamp}`,
    onboardingStep: 6,
  });
  await db.insert(follows).values({ followerId, followeeId: meId });
  const dir = mkdtempSync(join(tmpdir(), "graticule-e2e-"));

  try {
    // log in with an email code (no password anywhere)
    await setupClerkTestingToken({ page });
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Continue with email" }).click();
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("Code").fill("424242");
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    // a member who hasn't agreed to the current Terms is asked once, and the box is required
    await page.waitForURL(/\/agree/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "We've updated our terms" })).toBeVisible();
    const agree = page.getByRole("button", { name: "Continue", exact: true });
    await expect(agree).toBeDisabled();
    await expect(
      page.getByRole("main").getByRole("link", { name: "Terms", exact: true }),
    ).toHaveAttribute("target", "_blank");
    await page.getByRole("checkbox", { name: /18 or older/ }).check();
    await agree.click();
    await page.waitForURL(/\/home/, { timeout: 30_000 });
    await page.goto("/explore");
    await expect(page).toHaveURL(/\/explore/); // asked only once
    await page.goto("/home");

    // G1: For You shows the picks and the save-5 card
    await expect(page.getByText("Based on your picks:")).toBeVisible();
    await expect(page.getByTestId("save-goal")).toContainText("0 of 5 saved");

    // G7: below 100 karma, Map post is greyed out and its tooltip is reachable by keyboard
    await page.getByRole("button", { name: "Create" }).click();
    const post = page.getByRole("menuitem", { name: /Map post/ });
    await expect(post).toHaveAttribute("aria-disabled", "true");
    await post.focus();
    await expect(page.getByRole("tooltip")).toContainText("Not enough karma to post yet");
    await page.keyboard.press("Escape");

    // F1: a seeded map page with its required source card
    await page.goto(`/m/${seeded.slug}`);
    // who holds the rights, and what reuse the licence allows (TERMS 4a)
    await expect(page.getByTestId("rights")).toContainText(/^(©|Public domain)/);
    await expect(page.getByRole("heading", { level: 2, name: "Source" })).toBeVisible();
    await expect(page.getByText("Creator")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Similar maps" })).toBeVisible();
    await expect(page.locator("#similar a[href^='/m/']")).toHaveCount(12);

    // F2: like, then save into a new private collection
    await page.getByRole("button", { name: "Like" }).click();
    await expect(page.getByRole("button", { name: "Unlike" })).toBeVisible();
    await page.getByRole("button", { name: /^Profile/ }).click();
    await page.getByRole("menuitem", { name: "+ New collection" }).click();
    await page.getByLabel("Name").fill("Secret sheets");
    await page.getByRole("switch", { name: /Make private/ }).click();
    await page.getByRole("button", { name: "Create and save" }).click();
    await expect(page.getByText("Saved to Secret sheets")).toBeVisible();
    const [col] = await db
      .select()
      .from(collections)
      .where(and(eq(collections.ownerId, meId), eq(collections.name, "Secret sheets")));
    expect(col.visibility).toBe("private");
    expect(col.itemCount).toBe(1);

    // a collection's name and description show as text: typed HTML never runs
    const evil = `<script>alert("x")</script><img src=x onerror=alert(1)>`;
    await db
      .update(collections)
      .set({ name: `<script>alert("n")</script>`, description: `About ${evil}` })
      .where(eq(collections.id, col.id));
    let alerted = false;
    page.on("dialog", (d) => {
      alerted = true;
      void d.dismiss();
    });
    await page.goto(`/c/${col.slug}`);
    await expect(page.getByRole("heading", { name: `<script>alert("n")</script>` })).toBeVisible();
    await expect(page.getByRole("main").getByText(`About ${evil}`)).toBeVisible();
    await expect(page.locator("img[src='x']")).toHaveCount(0);
    expect(alerted).toBe(false);
    await db
      .update(collections)
      .set({ name: "Secret sheets", description: null })
      .where(eq(collections.id, col.id));
    await page.goBack();

    // F3: a comment with HTML stays text; its link is nofollow ugc
    const xss = `<b>bold</b><script>alert(1)</script> source https://example.com/sheet`;
    await page.getByPlaceholder("Add a comment").fill(xss);
    await page.getByRole("button", { name: "Comment", exact: true }).click();
    const body = page.getByTestId("comment-body").last();
    await expect(body).toContainText("<b>bold</b><script>alert(1)</script>");
    await expect(body.getByRole("link")).toHaveAttribute("rel", "nofollow ugc noopener");
    await expect
      .poll(
        async () => (await db.select().from(comments).where(eq(comments.authorId, meId))).length,
      )
      .toBe(1);
    // the box is empty and ready, the count went up, and the comment is still there after a reload
    await expect(page.getByPlaceholder("Add a comment")).toHaveValue("");
    await expect(page.getByRole("heading", { name: /^Comments · \d+$/ })).toContainText(/· [1-9]/);
    const second = `second note ${stamp}`;
    await page.getByPlaceholder("Add a comment").fill(second);
    await page.getByRole("button", { name: "Comment", exact: true }).click();
    // it shows at once (no waiting for the page), and stays after a reload
    await expect(page.getByTestId("comment-body").filter({ hasText: second })).toHaveCount(1);
    await page.reload();
    await expect(page.getByTestId("comment-body").filter({ hasText: second })).toHaveCount(1);
    await db
      .delete(comments)
      .where(and(eq(comments.authorId, meId), like(comments.body, "second note%")));

    // karma from others: upvote someone else's comment (+2 to them, once), never my own
    const fanComment = newId();
    await db.insert(comments).values({
      id: fanComment,
      mapId: seeded.id,
      authorId: followerId,
      body: `fan note ${stamp}`,
    });
    await page.reload();
    const rowOf = (text: string) =>
      page.getByTestId("comment-body").filter({ hasText: text }).locator("xpath=ancestor::li[1]");
    const fanRow = rowOf(`fan note ${stamp}`);
    await fanRow.getByRole("button", { name: "Upvote" }).click();
    await expect(fanRow.getByRole("button", { name: "Remove upvote" })).toHaveText("▲ 1");
    await expect
      .poll(async () => (await db.select().from(users).where(eq(users.id, followerId)))[0].karma)
      .toBe(2);
    await page.reload();
    await expect(fanRow.getByRole("button", { name: "Remove upvote" })).toHaveText("▲ 1");
    // my own comment has a count but no button
    const myRow = rowOf("<b>bold</b>").last(); // earlier runs left the same text
    await expect(myRow).toContainText("▲ 0");
    await expect(myRow.getByRole("button", { name: /Upvote/ })).toHaveCount(0);
    await db.delete(comments).where(eq(comments.id, fanComment));

    // follow a public collection of someone else's: the count goes up and survives a reload
    const [pubCol] = await db
      .select({ slug: collections.slug, id: collections.id, followers: collections.followerCount })
      .from(collections)
      .where(and(eq(collections.ownerId, seeded.ownerId), eq(collections.visibility, "public")))
      .limit(1);
    await page.goto(`/c/${pubCol.slug}`);
    // click once the page's scripts are running (a click before that is just a plain button)
    await expect(async () => {
      const b = page.getByRole("button", { name: "Follow collection" });
      if (await b.isVisible()) await b.click();
      await expect(page.getByRole("button", { name: "Following" })).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    // counted from what it was (earlier aborted runs can leave follows behind)
    const after = pubCol.followers + 1;
    await expect(
      page.getByText(`${after} ${after === 1 ? "follower" : "followers"}`, { exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
    await page.getByRole("button", { name: "Following" }).click();
    await expect(page.getByRole("button", { name: "Follow collection" })).toBeVisible();
    await page.goto(`/m/${seeded.slug}`);

    // G8: report with a reason; thanks state; a row is stored once
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: /Report/ }).click();
    await page.getByRole("radio", { name: /Spam/ }).check();
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Thanks, we'll take a look")).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    const [rep] = await db.select().from(reports).where(eq(reports.reporterId, meId));
    expect(rep.reason).toBe("spam");

    // I1–I13: with 150 karma, post a map end to end
    await db.update(users).set({ karma: 150, level: "contributor" }).where(eq(users.id, meId));
    await page.goto("/new");
    await expect(page.getByRole("heading", { name: "New map" })).toBeVisible();
    await expect(page.getByText("0 of 3 today")).toBeVisible();
    const file = join(dir, "test-sheet.jpg");
    writeFileSync(
      file,
      await sharp({
        create: {
          width: 900,
          height: 700,
          channels: 3,
          background: { r: 200, g: (stamp % 200) + 20, b: 120 },
        },
      })
        .composite([
          {
            input: Buffer.from(
              `<svg width="900" height="700"><text x="60" y="360" font-size="90">${stamp}</text><rect x="100" y="100" width="${200 + (stamp % 300)}" height="80"/></svg>`,
            ),
          },
        ])
        .jpeg()
        .toBuffer(),
    );
    await page.getByTestId("file-input").setInputFiles(file);
    await expect(page.getByLabel("Title")).toHaveValue("test sheet");
    const title = `E2E sheet ${stamp}`;
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Description").fill("one https://a.example and two https://b.example");
    await expect(page.getByText("One link per post.")).toBeVisible();
    await page.getByLabel("Description").fill("A test sheet posted by the end-to-end test.");
    await page.getByRole("button", { name: "Historic", exact: true }).click();
    const postBtn = page.getByRole("button", { name: /^Post/ });
    await expect(postBtn).toBeDisabled();
    await page.getByRole("button", { name: /Add source/ }).click();
    await page.getByRole("radio", { name: "I made it" }).click();
    await expect(
      page.getByRole("dialog").getByRole("button", { name: "Add source" }),
    ).toBeDisabled();
    await page.getByRole("checkbox").check();
    await page.getByRole("dialog").getByRole("button", { name: "Add source" }).click();
    await expect(postBtn).toBeEnabled({ timeout: 30_000 });
    await expect(postBtn).toHaveText("Post");
    await postBtn.click();
    await page.waitForURL(/\/m\/e2e-sheet-/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText("Made by the poster")).toBeVisible();
    const [mine] = await db.select().from(maps).where(eq(maps.title, title));
    expect(mine.status).toBe("ready");
    const imgOk = await page.request.get(`/api/media/${mine.mediaKey}`);
    expect(imgOk.status()).toBe(200);
    expect(imgOk.headers()["content-type"]).toBe("image/jpeg");
    expect((await page.request.get(`/api/media/${mine.originalKey}`)).status()).toBe(404); // originals never served

    // I13: the follower's Following feed shows the post
    const feed = await followingFeed(db, followerId);
    expect(feed.items.some((a) => a.verb === "posted" && a.maps[0]?.slug === mine.slug)).toBe(true);

    // E5c (2027-01-02): signed out, the whole map page shows (for search), but saving and comments are for members
    const guest = await browser.newContext();
    const g = await guest.newPage();
    await g.goto(`/m/${mine.slug}`);
    await expect(g.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(
      g.getByTestId("join-box").getByRole("link", { name: "Join Graticule" }),
    ).toBeVisible();
    await expect(g.getByRole("heading", { name: "Source" })).toBeVisible();
    await expect(g.getByRole("button", { name: /^Save/ })).toHaveCount(0);
    await expect(g.getByRole("heading", { name: "Saved by" })).toHaveCount(0);
    await expect(g.getByRole("link", { name: "Join to read and comment" })).toBeVisible();
    await expect(g.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      new RegExp(`/api/og/${mine.slug}$`),
    );
    expect((await g.request.get(`/api/og/${mine.slug}`)).headers()["content-type"]).toBe(
      "image/png",
    );
    // F6: the private collection is a 404 to anyone else
    await g.goto(`/c/${col.slug}`);
    await expect(g).not.toHaveURL(new RegExp(`/c/${col.slug}$`)); // signed out → sent to sign in
    await guest.close();

    // J5: a moderator dismisses the report; it's logged
    const [mod] = await db.select().from(users).where(eq(users.role, "admin")).limit(1);
    if (mod) {
      await act(db, mod, "dismiss", { type: "map", id: seeded.id });
      const [after] = await db.select().from(reports).where(eq(reports.id, rep.id));
      expect(after.status).toBe("dismissed");
    }

    // F5: the ⋯ menu on someone else's map: Download and Find similar work, owner items are hidden
    await page.goto(`/m/${seeded.slug}`);
    await page.getByRole("button", { name: "More" }).click();
    await expect(page.getByRole("menuitem", { name: /Delete/ })).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: /Edit source/ })).toHaveCount(0);
    const dl = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: /Download/ }).click();
    expect((await dl).suggestedFilename()).toBe(`${seeded.slug}.jpg`);
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: /Find similar/ }).click();
    await expect(page).toHaveURL(/#similar$/);
    // …and it actually scrolls there, not just changes the address
    await expect(page.getByRole("heading", { name: "Similar maps" })).toBeInViewport();
    // …and on my own map, Edit source and Delete show
    await page.goto(`/m/${mine.slug}`);
    await page.getByRole("button", { name: "More" }).click();
    await expect(page.getByRole("menuitem", { name: /Delete/ })).toBeVisible();
    await page.getByRole("menuitem", { name: /Edit source/ }).click();
    await expect(page.getByRole("heading", { name: "Edit map" })).toBeVisible();

    // H1–H3, H5: settings tabs, a profile edit, the karma row, the level switch
    for (const [href, h] of [
      ["/settings/account", "Account"],
      ["/settings/feed", "Feed & AI maps"],
      ["/settings/invites", "Invites"],
      ["/settings/profile", "Profile"],
    ]) {
      await page.goto(href);
      await expect(page.getByRole("heading", { level: 1, name: h })).toBeVisible();
    }
    await expect(page.getByTestId("karma-line")).toContainText("150 · Contributor");
    await page.getByLabel("Bio").fill("Old quads and new satellites");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Profile saved")).toBeVisible();
    expect((await db.select({ b: users.bio }).from(users).where(eq(users.id, meId)))[0].b).toBe(
      "Old quads and new satellites",
    );
    await page.getByRole("switch", { name: /Show karma level/ }).click();
    await expect(page.getByRole("switch", { name: /Show karma level/ })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await page.goto(`/u/${handle}`);
    // with the switch off the line is just the handle, no " · Contributor"
    await expect(page.locator("main header p:visible").first()).toHaveText(`@${handle}`);
    // my own profile: Edit profile, never a Follow button
    await expect(page.getByRole("link", { name: "Edit profile" })).toBeVisible();
    await expect(page.locator("main").getByRole("button", { name: /^Follow/ })).toHaveCount(0);
    // following someone updates their count straight away; following myself is refused
    await page.goto(`/u/fan${stamp}`);
    await expect(page.locator("main").getByText(/^0\s*Followers/)).toBeVisible();
    await page.locator("main").getByRole("button", { name: "Follow" }).click();
    await expect(page.locator("main").getByRole("button", { name: "Following" })).toBeVisible();
    await expect(page.locator("main").getByText(/^1\s*Follower\b/)).toBeVisible();
    await page.locator("main").getByRole("button", { name: "Following" }).click();
    await expect(page.locator("main").getByText(/^0\s*Followers/)).toBeVisible();
    expect(
      (await db.select().from(follows).where(eq(follows.followeeId, meId))).some(
        (f) => f.followerId === meId,
      ),
    ).toBe(false);

    // G2: AI-assisted maps follow the setting (blur by default, hide removes them)
    const [aiMap] = await db
      .select({ slug: maps.slug })
      .from(maps)
      .where(and(eq(maps.aiLabel, "assisted"), eq(maps.status, "ready")))
      .limit(1);
    if (aiMap) {
      await page.goto(`/m/${aiMap.slug}`);
      await expect(page.getByText("AI-assisted · hover to view")).toBeVisible();
      await page.goto("/settings/feed");
      await page.getByRole("radio", { name: /^Show/ }).check();
      await expect
        .poll(
          async () =>
            (await db.select({ a: users.aiPref }).from(users).where(eq(users.id, meId)))[0].a,
        )
        .toBe("show");
      await page.goto(`/m/${aiMap.slug}`);
      await expect(page.locator("figure span:visible")).toHaveText("AI-assisted");
      await page.goto("/settings/feed");
      await page.getByRole("radio", { name: /^Hide/ }).check();
      await expect
        .poll(
          async () =>
            (await db.select({ a: users.aiPref }).from(users).where(eq(users.id, meId)))[0].a,
        )
        .toBe("hide");
      await page.goto("/explore?type=ai_assisted");
      await expect(page.locator("main a[href^='/m/']:visible")).toHaveCount(0);
    }

    // G5: a follow shows in the lightning panel, and opening it marks it read
    await db.insert(follows).values({ followerId: meId, followeeId: followerId });
    const { follow: followFn } = await import("../src/lib/social");
    await db.delete(follows).where(eq(follows.followerId, followerId));
    await followFn(db, followerId, meId);
    await page.goto("/home");
    const bell = page.getByRole("button", { name: /Notifications, \d+ new/ });
    await expect(bell).toBeVisible();
    await bell.click();
    await expect(page.getByText("Followed you back")).toBeVisible();
    await expect
      .poll(
        async () =>
          (
            await db
              .select()
              .from(notifications)
              .where(and(eq(notifications.userId, meId), isNull(notifications.readAt)))
          ).length,
      )
      .toBe(0);
    await page.keyboard.press("Escape");

    // G6: profile menu items
    await page.getByRole("button", { name: "Your menu" }).click();
    for (const item of [
      "View profile",
      "All saved maps",
      "Invites",
      "Settings",
      "Help center",
      "Switch account",
      "Log out",
    ])
      await expect(page.getByRole("menuitem", { name: new RegExp(item) })).toBeVisible();
    await page.getByRole("menuitem", { name: "View profile" }).click();
    await page.waitForURL(new RegExp(`/u/${handle}$`));
    await expect(page.getByRole("link", { name: "Maps 1" })).toBeVisible();
    await expect(page.locator("main a[href^='/m/']:visible")).toHaveCount(1);

    // G6: grid size sticks, Help center is a mail link, Log out signs out
    await page.getByRole("button", { name: "Your menu" }).click();
    await page.getByRole("group", { name: "Grid size" }).getByRole("button").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-grid", /.+/);
    await page.getByRole("menuitem", { name: /Log out/ }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/u/"), { timeout: 20_000 });
    await page.goto("/home");
    await expect(page).toHaveURL(/\/sign-in/);
  } finally {
    await db.delete(follows).where(eq(follows.followerId, followerId));
    await db.delete(follows).where(eq(follows.followerId, meId));
    // the test's own post shouldn't linger in the dev Explore
    await db
      .update(maps)
      .set({ status: "deleted", deletedAt: new Date() })
      .where(eq(maps.ownerId, meId));
    await clerkApi.users.deleteUser(cu.id).catch(() => {});
  }
});
