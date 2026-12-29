import { expect, test } from "@playwright/test";

/** E5b: signed-out visitors see the first 20 maps, then "Join to see more"; tiles open a Join prompt. */
test("signed-out Explore shows 20 maps and never opens a map page", async ({ page }) => {
  await page.goto("/explore");
  const tiles = page.locator("main a[href^='/m/']");
  await expect(tiles).toHaveCount(20);
  await expect(page.getByText("Join to see more maps")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Collections picked by Graticule" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Trending searches" })).toBeVisible();

  await tiles.first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Join to see this map" })).toBeVisible();
  await expect(page).toHaveURL(/\/explore$/);

  // the type pill filters
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Orbit", exact: true }).click();
  await expect(page).toHaveURL(/type=orbit/);
  await expect(page.getByRole("heading", { name: "Orbit maps" })).toBeVisible();
  for (const c of await page.locator("main li span.truncate").allTextContents())
    expect(c).toMatch(/^Orbit/);
});
