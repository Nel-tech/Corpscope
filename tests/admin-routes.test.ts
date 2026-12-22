import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  claimAdminLoginAttempt: vi.fn(),
  hashIp: vi.fn(),
  createServiceSupabase: vi.fn(),
}));

vi.mock("@/lib/server/admin-rate-limit", () => ({
  claimAdminLoginAttempt: mocks.claimAdminLoginAttempt,
}));
vi.mock("@/lib/server/security", () => ({
  hashIp: mocks.hashIp,
}));
vi.mock("@/lib/server/supabase", () => ({
  createServiceSupabase: mocks.createServiceSupabase,
}));

import { POST as login } from "@/app/api/admin/login/route";
import { POST as logout } from "@/app/api/admin/logout/route";
import { GET as overview } from "@/app/api/admin/overview/route";
import { GET as queue } from "@/app/api/admin/queue/route";
import { POST as actions } from "@/app/api/admin/actions/route";

function request(path: string, method = "GET", body?: unknown) {
  return new Request(`https://corpscope.example${path}`, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("admin API access and login rate limit", () => {
  beforeEach(() => {
    mocks.claimAdminLoginAttempt.mockReset();
    mocks.hashIp.mockReset().mockReturnValue("hashed-ip");
    mocks.createServiceSupabase.mockReset();
    process.env.ADMIN_PASSWORD = "correct-password";
    process.env.ADMIN_COOKIE_SECRET = "test-cookie-secret-long-enough-to-pass-validation";
  });

  it.each([
    ["logout", (req: Request) => logout(req), "/api/admin/logout", "POST"],
    ["overview", (req: Request) => overview(req), "/api/admin/overview", "GET"],
    ["queue", (req: Request) => queue(req), "/api/admin/queue", "GET"],
    ["moderation actions", (req: Request) => actions(req), "/api/admin/actions", "POST"],
  ])("rejects unauthenticated %s requests", async (_label, handler, path, method) => {
    const response = await handler(request(path, method, method === "POST" ? {} : undefined));
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.createServiceSupabase).not.toHaveBeenCalled();
  });

  it("enforces the login rate limit before password acceptance", async () => {
    mocks.claimAdminLoginAttempt.mockResolvedValue(false);
    const response = await login(request("/api/admin/login", "POST", { password: "correct-password" }));
    expect(response.status).toBe(429);
    expect(mocks.claimAdminLoginAttempt).toHaveBeenCalledWith("hashed-ip");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("rejects a wrong password and does not set an admin cookie", async () => {
    mocks.claimAdminLoginAttempt.mockResolvedValue(true);
    const response = await login(request("/api/admin/login", "POST", { password: "wrong-password" }));
    expect(response.status).toBe(401);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
