/**
 * B5 + responsive check: every main page at phone, tablet, laptop and desktop widths.
 * - nothing scrolls sideways (no element wider than the screen)
 * - axe finds no serious or critical accessibility issues
 * - a screenshot of each lands in test-results/devices/ for a look by eye
 */
import AxeBuilder from "@axe-core/playwright";
import { createClerkClient } from "@clerk/backend";
import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test, type Page } from "@playwright/test";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { auditLog, collections, maps, users } from "../src/db/schema";
import { foldHandle } from "../src/lib/handles";
import { newId } from "../src/lib/ids";
import { TERMS_VERSION } from "../src/lib/terms-version";

config({ path: ".env.local", quiet: true });

const ALL_DEVICES = [
  { name: "phone-360", width: 360, height: 760 },
  { name: "iphone-390", width: 390, height: 844 },
  { name: "ipad-768", width: 768, height: 1024 },
  { name: "ipad-land-1024", width: 1024, height: 768 },
  { name: "laptop-1366", width: 1366, height: 768 },
  { name: "desktop-1920", width: 1920, height: 1080 },
];
const DEVICES = process.env.DEVICES_ONLY
  ? ALL_DEVICES.filter((d) => d.name === process.env.DEVICES_ONLY)
  : ALL_DEVICES;

async function check(page: Page, label: string, device: string) {
  // some pages never go fully quiet (the landing spiral, sign-in polling): wait a little, not forever
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  const overflow = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const wide: string[] = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // things inside a sideways scroller or deliberately clipped don't count
      let p: Element | null = el.parentElement;
      let clipped = false;
      while (p && p !== document.body) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === "auto" || ox === "scroll" || ox === "hidden" || ox === "clip") {
          clipped = true;
          break;
        }
        p = p.parentElement;
      }
      if (clipped || getComputedStyle(el).position === "fixed") continue;
      if (r.right > w + 1 || r.left < -1) {
        const id =
          el.tagName.toLowerCase() +
          (el.id ? `#${el.id}` : "") +
          (typeof el.className === "string" && el.className
            ? `.${el.className.split(" ").slice(0, 3).join(".")}`
            : "");
        wide.push(`${id} (${Math.round(r.left)}→${Math.round(r.right)})`);
      }
    }
    return { scroll: document.documentElement.scrollWidth > w + 1, wide: wide.slice(0, 12) };
  });
  expect
    .soft(overflow, `${label} @ ${device} scrolls sideways: ${overflow.wide.join(", ")}`)
    .toEqual({
      scroll: false,
      wide: [],
    });
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const bad = axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect
    .soft(
      bad.map(
        (v) =>
          `${v.id}: ${v.nodes
            .slice(0, 2)
            .map((n) => n.target.join(" "))
            .join(" | ")}`,
      ),
      `${label} @ ${device} accessibility`,
    )
    .toEqual([]);
  await page.screenshot({ path: `test-results/devices/${device}/${label}.png` });
}

test("every page fits phones, tablets, laptops and desktops, with no serious accessibility issues", async ({
  page,
}) => {
  test.setTimeout(600_000);
  test.skip(!process.env.CLERK_SECRET_KEY || !process.env.DATABASE_URL, "needs .env.local");
  const db = getDb();
  const [seeded] = await db
    .select({ slug: maps.slug })
    .from(maps)
    .where(eq(maps.status, "ready"))
    .limit(1);
  test.skip(!seeded, "run npm run db:seed first");

  const stamp = Date.now() % 1_000_000;
  const email = `devices${stamp}+clerk_test@example.com`;
  const handle = `devices${stamp}`;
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
    karma: 150,
    level: "contributor",
  });
  // already agreed to the current Terms, so sign-in goes straight to For You
  await db.insert(auditLog).values({
    id: newId(),
    actorId: meId,
    action: "terms_accepted",
    meta: { terms: TERMS_VERSION, adult: true },
  });

  try {
    // signed out
    for (const d of DEVICES) {
      await page.setViewportSize(d);
      for (const [label, url] of [
        ["landing", "/"],
        ["explore-guest", "/explore"],
        ["map-guest", `/m/${seeded.slug}`],
        ["shelf", "/maps/rivers"],
        ["about", "/about"],
        ["sign-in", "/sign-in"],
        ["join", "/sign-up"],
        ["terms", "/legal/terms"],
      ]) {
        await page.goto(url);
        await check(page, label, d.name);
      }
    }

    // signed in
    await setupClerkTestingToken({ page });
    await page.setViewportSize(ALL_DEVICES[5]);
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Continue with email" }).click();
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Email me a code" }).click();
    await page.getByLabel("Code").fill("424242");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.waitForURL(/\/home/, { timeout: 30_000 });

    for (const d of DEVICES) {
      await page.setViewportSize(d);
      for (const [label, url] of [
        ["for-you", "/home"],
        ["following", "/following"],
        ["explore", "/explore"],
        ["search", "/search?q=sanborn"],
        ["map", `/m/${seeded.slug}`],
        ["profile", `/u/${handle}`],
        ["new-map", "/new"],
        ["settings-profile", "/settings/profile"],
        ["settings-feed", "/settings/feed"],
        ["invites", "/settings/invites"],
        ["new-collection", "/collections/new"],
      ]) {
        await page.goto(url);
        await check(page, label, d.name);
      }
    }
  } finally {
    await db
      .delete(collections)
      .where(eq(collections.ownerId, meId))
      .catch(() => {});
    await db
      .delete(users)
      .where(eq(users.id, meId))
      .catch(() => {});
    await clerkApi.users.deleteUser(cu.id).catch(() => {});
  }
});
