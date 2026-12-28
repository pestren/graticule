import { expect, test } from "@playwright/test";

test("signed-out visitors are sent to our sign-in page", async ({ page }) => {
  await page.goto("/home");
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByText("Sign in to Graticule")).toBeVisible();
});

test("protected API answers 401 when signed out", async ({ request }) => {
  const res = await request.get("/api/me");
  expect(res.status()).toBe(401);
  expect(await res.json()).toEqual({ error: "sign_in_required" });
});

test("public pages stay open", async ({ request }) => {
  expect((await request.get("/")).status()).toBe(200);
  expect((await request.get("/sign-in")).status()).toBe(200);
  expect((await request.get("/join")).status()).toBe(200);
});

test("signed-out visitors can't open map, profile, collection or search pages", async ({
  page,
}) => {
  for (const path of ["/m/hist-00", "/u/mapguy", "/c/some-collection", "/search?q=sanborn"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in/);
  }
});
