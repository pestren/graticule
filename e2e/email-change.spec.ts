import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

/**
 * A typo'd email, then "Use a different email" several times, must still end in a working code.
 * Clerk test emails (+clerk_test) take the code 424242 and send no real mail. Clerk limits code
 * requests per address and IP, so the test stays at 3 sends.
 */
test("changing the email several times still signs you up", async ({ page }) => {
  test.setTimeout(120_000);
  const stamp = Date.now() % 1_000_000;
  await setupClerkTestingToken({ page }); // skips Clerk's bot check, which flags test browsers
  await page.goto("/join");
  await page.getByRole("button", { name: /Continue with email/ }).click();

  for (const n of [1, 2]) {
    const email = `typo${n}-${stamp}+clerk_test@example.com`;
    await page.locator("#auth-email").fill(email);
    await page.getByRole("button", { name: "Email me a code" }).click();
    await expect(page.getByText(/We sent a 6-digit code to/)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(email)).toBeVisible();
    await page.getByRole("button", { name: "Use a different email" }).click();
    await expect(page.locator("#auth-email")).toBeVisible();
  }

  const right = `right-${stamp}+clerk_test@example.com`;
  await page.locator("#auth-email").fill(right);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByText(right)).toBeVisible({ timeout: 20_000 });
  await page.locator("#auth-code").fill("424242");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.waitForURL(/\/(onboarding|home)/, { timeout: 30_000 });
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
});
