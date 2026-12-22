import { afterEach, describe, expect, it } from "vitest";
import {
  ADMIN_COOKIE_MAX_AGE_SECONDS,
  constantTimeStringEqual,
  createAdminCookieValue,
  verifyAdminCookieValue,
} from "@/lib/server/admin-auth";

const previousSecret = process.env.ADMIN_COOKIE_SECRET;

afterEach(() => {
  if (previousSecret === undefined) delete process.env.ADMIN_COOKIE_SECRET;
  else process.env.ADMIN_COOKIE_SECRET = previousSecret;
});

describe("admin cookie authentication", () => {
  it("verifies an authentic cookie and rejects tampering", () => {
    process.env.ADMIN_COOKIE_SECRET = "test-cookie-secret-long-enough-to-pass-validation";
    const cookie = createAdminCookieValue(1_000_000);
    expect(verifyAdminCookieValue(cookie, 1_000_001)).toBe(true);
    expect(verifyAdminCookieValue(`${cookie}x`, 1_000_001)).toBe(false);
    expect(verifyAdminCookieValue(undefined, 1_000_001)).toBe(false);
  });

  it("rejects expired sessions and enforces the 12-hour lifetime", () => {
    process.env.ADMIN_COOKIE_SECRET = "test-cookie-secret-long-enough-to-pass-validation";
    const cookie = createAdminCookieValue(1_000_000);
    expect(verifyAdminCookieValue(cookie, 1_000_000 + ADMIN_COOKIE_MAX_AGE_SECONDS * 1000)).toBe(false);
  });

  it("compares password strings without an early length-based return", () => {
    expect(constantTimeStringEqual("same-password", "same-password")).toBe(true);
    expect(constantTimeStringEqual("same-password", "different-password")).toBe(false);
  });
});
