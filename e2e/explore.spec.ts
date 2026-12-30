import { expect, test } from "@playwright/test";

/** E5b: signed-out visitors see the first 20 maps, then "Join to see more"; tiles open a Join prompt. */
test("signed-out Explore shows 20 maps and never opens a map page", async ({ page }) => {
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
  // a map card asks visitors to join instead of opening the map
  await cities.locator("a[href^='/m/']").first().click();
  await expect(page.getByRole("heading", { name: "Join to see this map" })).toBeVisible();
  await expect(page).toHaveURL(/\/explore$/);
  await page.keyboard.press("Escape");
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
  await expect(page.getByRole("link", { name: "Contribute on GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/pestren/graticule",
  );

  await tiles.first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Join to see this map" })).toBeVisible();
  await expect(page).toHaveURL(/\/explore$/);

  // a type opens the same way and filters to that type
  await page.keyboard.press("Escape");
  const orbitRow = topics.locator("details", { hasText: /^\s*Orbit/i }).first();
  await orbitRow.locator("summary").click();
  await orbitRow.getByRole("link", { name: /See all \d+ orbit maps/ }).click();
  await expect(page).toHaveURL(/type=orbit/);
  await expect(page.getByRole("heading", { name: "Orbit maps" })).toBeVisible();
  for (const c of await page.locator("#all-maps li span.truncate").allTextContents())
    expect(c).toMatch(/^Orbit/);
});
