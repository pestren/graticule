import { describe, expect, it } from "vitest";
import { beforeSend, scrubText } from "./scrub";

describe("Sentry scrubbing (J3)", () => {
  it("removes emails, IPs and phone numbers from text", () => {
    expect(scrubText("ann@example.com from 203.0.113.9 call +1 (408) 555-0199")).toBe(
      "[email] from [ip] call [phone]",
    );
  });
  it("drops headers, cookies and user details, keeps the user id", () => {
    const e = beforeSend({
      message: "boom for bob@x.io",
      user: { id: "u1", email: "bob@x.io", ip_address: "10.0.0.1" },
      request: {
        headers: { cookie: "s=1", authorization: "Bearer x", "user-agent": "UA" },
        url: "/m/abc",
      },
      extra: { invite: "ABCD-1234", map: "abc" },
    });
    expect(e).toEqual({
      message: "boom for [email]",
      user: { id: "u1" },
      request: {
        headers: { cookie: "[removed]", authorization: "[removed]", "user-agent": "UA" },
        url: "/m/abc",
      },
      extra: { invite: "[removed]", map: "abc" },
    });
  });
});
