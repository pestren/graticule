import { clerkSetup } from "@clerk/testing/playwright";
import { test as setup } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

// Gets a Clerk testing token so automated runs pass Clerk's bot protection (dev instance only).
setup("clerk", async () => {
  setup.skip(!process.env.CLERK_SECRET_KEY, "no Clerk keys: sign-up tests will skip");
  await clerkSetup();
});
