/** J4: the health check answers 200 when the database and file store respond, 503 when not. */
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.doUnmock("@/db");
  vi.doUnmock("@/lib/storage");
});

async function call(dbOk: boolean, storeOk = true) {
  vi.doMock("@/db", () => ({
    getDb: () => ({
      execute: dbOk
        ? async () => ({ rows: [{}] })
        : async () => Promise.reject(new Error("connection refused")),
    }),
  }));
  vi.doMock("@/lib/storage", () => ({ storageOk: async () => storeOk }));
  const { GET } = await import("./route");
  const res = await GET();
  return { status: res.status, body: await res.json(), cache: res.headers.get("cache-control") };
}

describe("/api/health (J4)", () => {
  it("200 when everything answers", async () => {
    expect(await call(true)).toEqual({
      status: 200,
      body: { ok: true, database: true, storage: true },
      cache: "no-store",
    });
  });
  it("503 when the database is down, without leaking the error", async () => {
    const r = await call(false);
    expect(r.status).toBe(503);
    expect(r.body).toEqual({ ok: false, database: false, storage: false });
  });
  it("503 when the file store is down", async () => {
    expect((await call(true, false)).status).toBe(503);
  });
});
