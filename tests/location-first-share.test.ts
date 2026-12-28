import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  guardPublicWrite: vi.fn(),
  records: [] as Array<{ id: string; name: string; state: string; lga: string | null; category: "school" }>,
  from: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@/lib/server/supabase", () => ({
  createServiceSupabase: () => ({ rpc: mocks.rpc, from: mocks.from }),
}));
vi.mock("@/lib/server/public-write-guard", () => ({
  guardPublicWrite: mocks.guardPublicWrite,
}));
vi.mock("@/lib/server/security", () => ({
  createDeleteToken: () => "owner-delete-token",
  createUniqueDisplayName: vi.fn().mockResolvedValue("Anonymous corps member"),
  hashToken: (token: string) => `hashed:${token}`,
  normalizeText: (text: string) => text.trim().toLowerCase().replace(/\s+/g, " "),
}));
vi.mock("@/lib/server/content", () => ({
  validatePublicText: () => null,
}));

import { POST } from "@/app/api/share/route";

const validBody = "The staff assigned me useful work and explained what was expected during my service year.";
const basePayload = {
  rating: 4,
  tags: ["work assigned"],
  body: validBody,
  batch: "2026B",
  turnstileToken: "valid-turnstile-token",
  website: "",
};

function request(payload: unknown) {
  return new Request("http://localhost/api/share", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

function acceptedResult(createdPpa: boolean) {
  return {
    data: [{
      accepted: true,
      reason: "created",
      ppa_id: "a2f3b0de-e608-4f78-9b11-f5a0ec92fd6f",
      review_id: "4fbfae82-8aeb-4334-8e14-5d57c646b9c6",
      created_ppa: createdPpa,
    }],
    error: null,
  };
}

const newPpa = {
  name: "Lagos State Ministry of Education",
  state: "Lagos",
  lga: "Ikeja",
  category: "government",
  townArea: "",
};

describe("combined location-first share route", () => {
  beforeEach(() => {
    mocks.records = [];
    mocks.rpc.mockReset().mockResolvedValue(acceptedResult(true));
    mocks.guardPublicWrite.mockReset().mockResolvedValue({
      ok: true,
      visitorHash: "visitor-hash",
      eventId: null,
    });
    mocks.insert.mockReset();
    mocks.from.mockReset().mockImplementation(() => {
      const query = {
        select: vi.fn(() => query),
        insert: mocks.insert,
        eq: vi.fn(() => query),
        is: vi.fn(() => query),
        order: vi.fn(() => query),
        limit: vi.fn(async () => ({ data: mocks.records, error: null })),
      };
      return query;
    });
  });

  it("creates a new PPA and its first review through one RPC", async () => {
    const response = await POST(request({ ...basePayload, newPpa }));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ createdPpa: true, deleteToken: "owner-delete-token" });
    expect(mocks.guardPublicWrite).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith("create_public_review_with_ppa", expect.objectContaining({
      new_ppa_name: newPpa.name,
      new_ppa_state: "Lagos",
      new_ppa_lga: "Ikeja",
      token_hash: "hashed:owner-delete-token",
    }));
  });

  it("submits a review for an existing PPA through the same RPC", async () => {
    mocks.rpc.mockResolvedValue(acceptedResult(false));
    const response = await POST(request({
      ...basePayload,
      ppaId: "a2f3b0de-e608-4f78-9b11-f5a0ec92fd6f",
    }));
    expect(response.status).toBe(201);
    expect(mocks.rpc).toHaveBeenCalledWith("create_public_review_with_ppa", expect.objectContaining({
      selected_ppa_id: "a2f3b0de-e608-4f78-9b11-f5a0ec92fd6f",
      new_ppa_name: null,
    }));
  });

  it("rejects a close match until the user explicitly confirms", async () => {
    mocks.records = [{
      id: "b2f3b0de-e608-4f78-9b11-f5a0ec92fd6f",
      name: "Lagos Ministry of Education",
      state: "Lagos",
      lga: "Ikeja",
      category: "school",
    }];
    const response = await POST(request({ ...basePayload, newPpa }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "near_duplicate" });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("checks matching PPAs across the selected state when the LGA is unknown", async () => {
    mocks.records = [{
      id: "b2f3b0de-e608-4f78-9b11-f5a0ec92fd6f",
      name: "Lagos Ministry of Education",
      state: "Lagos",
      lga: "Ikeja",
      category: "school",
    }];
    const response = await POST(request({
      ...basePayload,
      newPpa: { ...newPpa, lga: "" },
    }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "near_duplicate" });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("allows an explicit override of a close match", async () => {
    mocks.records = [{
      id: "b2f3b0de-e608-4f78-9b11-f5a0ec92fd6f",
      name: "Lagos Ministry of Education",
      state: "Lagos",
      lga: "Ikeja",
      category: "school",
    }];
    const response = await POST(request({ ...basePayload, newPpa, confirmNewPpa: true }));
    expect(response.status).toBe(201);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["share", "share_limit"],
    ["new PPA", "ppa_limit"],
  ])("returns a limit response when the atomic function denies the %s counter", async (_name, reason) => {
    mocks.rpc.mockResolvedValue({
      data: [{ accepted: false, reason, ppa_id: null, review_id: null, created_ppa: false }],
      error: null,
    });
    const response = await POST(request({ ...basePayload, newPpa }));
    expect(response.status).toBe(429);
  });

  it("does not leave an orphan PPA when the atomic review write fails", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "review insert failed" } });
    const response = await POST(request({ ...basePayload, newPpa }));
    expect(response.status).toBe(500);
    expect(mocks.from).toHaveBeenCalledTimes(1);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
});
