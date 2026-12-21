import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  claimSubmissionSlot: vi.fn(),
  verifyTurnstile: vi.fn(),
  hashIp: vi.fn(),
  honeypotIsEmpty: vi.fn(),
}));

vi.mock("@/lib/server/security", () => ({
  verifyTurnstile: mocks.verifyTurnstile,
  hashIp: mocks.hashIp,
  honeypotIsEmpty: mocks.honeypotIsEmpty,
}));
vi.mock("@/lib/server/submission-limit", () => ({
  claimSubmissionSlot: mocks.claimSubmissionSlot,
}));
vi.mock("@/lib/server/supabase", () => ({
  createServiceSupabase: () => ({}),
}));

import { guardPublicWrite } from "@/lib/server/public-write-guard";

const request = new Request("http://localhost/api/write", { method: "POST" });
const payload = { turnstileToken: "challenge", website: "" };

describe("shared public write guard", () => {
  beforeEach(() => {
    mocks.claimSubmissionSlot.mockReset().mockResolvedValue({ accepted: true, eventId: "slot-id" });
    mocks.verifyTurnstile.mockReset().mockResolvedValue({ ok: true });
    mocks.hashIp.mockReset().mockReturnValue("visitor-hash");
    mocks.honeypotIsEmpty.mockReset().mockReturnValue(true);
  });

  it("verifies Turnstile, hashes the visitor and reserves a rate-limit slot", async () => {
    const result = await guardPublicWrite(request, payload, { rateLimit: "qna", text: "A useful answer to the question." });
    expect(result).toEqual({ ok: true, visitorHash: "visitor-hash", eventId: "slot-id" });
    expect(mocks.claimSubmissionSlot).toHaveBeenCalledWith({}, "visitor-hash", "qna");
  });

  it("rejects a filled honeypot before making a reservation", async () => {
    mocks.honeypotIsEmpty.mockReturnValue(false);
    const result = await guardPublicWrite(request, payload, { rateLimit: "share" });
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(mocks.verifyTurnstile).not.toHaveBeenCalled();
    expect(mocks.claimSubmissionSlot).not.toHaveBeenCalled();
  });

  it("rejects filtered text before reserving quota", async () => {
    const result = await guardPublicWrite(request, payload, { rateLimit: "qna", text: "Contact corps.member@example.com for the details." });
    expect(result).toMatchObject({ ok: false, status: 400 });
    expect(mocks.verifyTurnstile).not.toHaveBeenCalled();
  });

  it("rejects failed Turnstile checks before reserving quota", async () => {
    mocks.verifyTurnstile.mockResolvedValue({ ok: false, error: "Try again." });
    const result = await guardPublicWrite(request, payload, { rateLimit: "report" });
    expect(result).toMatchObject({ ok: false, status: 400, error: "Try again." });
    expect(mocks.claimSubmissionSlot).not.toHaveBeenCalled();
  });

  it("returns a rate-limit response when no slot is available", async () => {
    mocks.claimSubmissionSlot.mockResolvedValue({ accepted: false, eventId: null });
    const result = await guardPublicWrite(request, payload, { rateLimit: "edit" });
    expect(result).toMatchObject({ ok: false, status: 429 });
  });
});
