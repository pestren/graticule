import { describe, expect, it } from "vitest";
import { parseProfileLink } from "./links-shared";

describe("profile link", () => {
  it("accepts web addresses, adding https:// when missing", () => {
    expect(parseProfileLink("yoursite.com")).toEqual({ ok: true, url: "https://yoursite.com/" });
    expect(parseProfileLink(" https://maps.example.org/a?b=1 ")).toEqual({
      ok: true,
      url: "https://maps.example.org/a?b=1",
    });
    expect(parseProfileLink("http://old.example.com")).toMatchObject({ ok: true });
  });
  it("empty means no link", () => {
    expect(parseProfileLink("  ")).toEqual({ ok: true, url: null });
  });
  it.each([
    "hello",
    "ankita",
    "localhost",
    "1.2.3.4",
    "javascript:alert(1)",
    "mailto:a@b.com",
    "ftp://files.example.com",
    "my site.com",
    "https://",
  ])("refuses %s", (raw) => {
    expect(parseProfileLink(raw).ok).toBe(false);
  });
  it("refuses very long links", () => {
    expect(parseProfileLink(`https://a.com/${"x".repeat(200)}`)).toEqual({
      ok: false,
      error: "Links are up to 200 characters.",
    });
  });
});
