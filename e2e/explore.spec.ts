import { expect, test } from "@playwright/test";

/** E5b: signed-out visitors see the first 20 maps, then "Join to see more"; tiles open the public map page. */
test("signed-out Explore shows 20 maps, and a map opens its public page", async ({ page }) => {
  await page.goto("/explore");
  const tiles = page.locator("#all-maps a[href^='/m/']");
  await expect(tiles).toHaveCount(20);
  await expect(page.getByText("Join to see more maps")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Collections picked by Graticule" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Trending searches" })).toBeVisible();

  // topics: big words that open in place (one at a time), with a line, map cards and "See all"
  const topics = page.locator("section[aria-labelledby='topics']");
  await expect(topics.getByRole("heading", { name: "Topics" })).toBeVisible();
  const cities = topics.locator("details", { hasText: "Cities & towns" }).first();
  await cities.locator("summary").click();
  await expect(cities).toHaveAttribute("open", "");
  await expect(cities.getByText("Street grids, downtowns")).toBeVisible();
  // opening another row closes this one
  const orbit = topics.locator("details", { hasText: /^\s*Orbit/i }).first();
  await orbit.locator("summary").click();
  await expect(cities).not.toHaveAttribute("open", "");
  await cities.locator("summary").click();
  await cities.getByRole("link", { name: /See all \d+ cities & towns maps/ }).click();
  await expect(page).toHaveURL(/topic=cities/);
  await expect(page.getByRole("heading", { name: "Cities & towns" })).toBeVisible();
  await expect(page.locator("#all-maps a[href^='/m/']").first()).toBeVisible();
  await page.getByRole("link", { name: "← All topics" }).click();
  await expect(page).toHaveURL(/\/explore$/);

  // every page has the footer, with the link to contribute on GitHub
  await expect(page.getByRole("link", { name: "Contribute" })).toHaveAttribute(
    "href",
    "https://github.com/pestren/graticule",
  );

  // a type opens the same way and filters to that type
  await page.goto("/explore");
  const orbitRow = topics.locator("details", { hasText: /^\s*Orbit/i }).first();
  await orbitRow.locator("summary").click();
  await orbitRow.getByRole("link", { name: /See all \d+ orbit maps/ }).click();
  await expect(page).toHaveURL(/type=orbit/);
  await expect(page.getByRole("heading", { name: "Orbit maps" })).toBeVisible();
  for (const c of await page.locator("#all-maps li span.truncate").allTextContents())
    expect(c).toMatch(/^Orbit/);
});

/** SEO: map pages, shelves, robots.txt, the sitemap and llms.txt are open to visitors and crawlers. */
test("signed-out visitors and crawlers get the public pages", async ({ page, request }) => {
  await page.goto("/explore");
  await page.locator("#all-maps a[href^='/m/']").first().click();
  await expect(page).toHaveURL(/\/m\//);
  // the whole map page: title, source, rights, similar maps, and Join instead of Save
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Source" })).toBeVisible();
  await expect(page.getByTestId("rights")).toBeVisible();
  await expect(page.getByTestId("join-box")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Similar maps" })).toBeVisible();
  // similar maps are locked behind Join for visitors: blurred, no links to other maps
  const locked = page.getByTestId("similar-locked");
  await expect(locked.getByText("See similar maps")).toBeVisible();
  await expect(page.locator("#similar a[href^='/m/']")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Save/ })).toHaveCount(0);
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld!)["@type"]).toBe("Map");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/api\/og\//);

  await page.goto("/maps/rivers");
  await expect(
    page.getByRole("heading", { level: 1, name: "Maps of rivers & creeks" }),
  ).toBeVisible();

  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Sitemap:");
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain("/m/");
  const llms = await request.get("/llms.txt");
  expect(llms.status()).toBe(200);
  expect(await llms.text()).toMatch(/^# Graticule/);
  expect((await request.get("/about")).status()).toBe(200);
});
