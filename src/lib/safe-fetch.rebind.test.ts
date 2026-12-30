import { describe, expect, it, vi } from "vitest";

// The up-front check is fooled into seeing a public address, as in a DNS rebinding attack…
vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.215.14", family: 4 }],
}));

describe("safeFetch against DNS rebinding", () => {
  it("still refuses, because the connection checks the address it actually uses", async () => {
    // …but "localhost" really resolves to 127.0.0.1 when the socket connects.
    const { safeFetch } = await import("./safe-fetch");
    await expect(safeFetch("https://localhost/")).rejects.toThrow("That address isn't allowed.");
  });
});
