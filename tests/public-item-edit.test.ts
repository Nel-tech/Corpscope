import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  guardPublicWrite: vi.fn(),
}));

vi.mock("@/lib/server/supabase", () => ({
  createServiceSupabase: () => ({ rpc: mocks.rpc }),
}));
vi.mock("@/lib/server/public-write-guard", () => ({
  guardPublicWrite: mocks.guardPublicWrite,
}));
vi.mock("@/lib/server/security", () => ({
  hashToken: (token: string) => `hashed:${token}`,
}));
vi.mock("@/lib/server/submission-limit", () => ({
  releaseSubmissionSlot: vi.fn(),
}));

import { PATCH as patchAnswer } from "@/app/api/answers/route";
import { PATCH as patchIssue } from "@/app/api/issues/route";
import { PATCH as patchQuestion } from "@/app/api/questions/route";
import { PATCH as patchReview } from "@/app/api/reviews/route";

const requestBase = {
  targetId: "9f62419b-0c1a-4b2a-a9ca-02cd5a33714e",
  deleteToken: "private-token-that-is-long-enough",
  turnstileToken: "valid-turnstile-response",
  website: "",
};

function request(body: unknown) {
  return new Request("http://localhost/api/test", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("public item PATCH routes", () => {
  beforeEach(() => {
    mocks.rpc.mockReset().mockResolvedValue({ data: true, error: null });
    mocks.guardPublicWrite.mockReset().mockResolvedValue({ ok: true, visitorHash: "visitor-hash", eventId: "event-id" });
  });

  it.each([
    ["review", patchReview, { body: "A factual update with enough detail to help the next corps member understand this PPA experience.", rating: 4, tags: [], batch: "2026B" }],
    ["issue", patchIssue, { action: "edit", body: "A factual update with enough detail to help the next corps member understand this PPA issue." }],
    ["question", patchQuestion, { body: "What should a corps member prepare before resuming at this PPA?" }],
    ["answer", patchAnswer, { body: "The office usually asks corps members to report with their documents and clearance letter.", batch: "2026B" }],
  ])("authorizes %s edits through the token-checking RPC", async (type, handler, fields) => {
    const response = await handler(request({ ...requestBase, ...fields }));
    expect(response.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith("edit_public_item", expect.objectContaining({
      target_type: type,
      target_id: requestBase.targetId,
      token_hash: `hashed:${requestBase.deleteToken}`,
    }));
    expect(mocks.guardPublicWrite).toHaveBeenCalledWith(expect.any(Request), expect.objectContaining({
      deleteToken: requestBase.deleteToken,
      turnstileToken: requestBase.turnstileToken,
      website: "",
    }), expect.objectContaining({ rateLimit: "edit" }));
  });

  it("allows an owner to mark an issue resolved", async () => {
    await patchIssue(request({ ...requestBase, action: "resolve" }));
    expect(mocks.rpc).toHaveBeenCalledWith("edit_public_item", expect.objectContaining({
      target_type: "issue",
      changes: { issue_status: "resolved" },
    }));
  });

  it("rejects malformed edit payloads before calling the database", async () => {
    const response = await patchReview(request({ ...requestBase, body: "short" }));
    expect(response.status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("does not accept an invalid owner token", async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    const response = await patchQuestion(request({ ...requestBase, body: "What should I bring on my first day at this PPA?" }));
    expect(response.status).toBe(404);
  });
});
