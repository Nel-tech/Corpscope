import "server-only";
import { createServiceSupabase } from "@/lib/server/supabase";

export async function claimAdminLoginAttempt(visitorHash: string) {
  const { data, error } = await createServiceSupabase().rpc("claim_admin_login_attempt", {
    visitor_hash: visitorHash,
  });
  if (error) throw error;
  if (typeof data !== "boolean") throw new Error("Admin login rate-limit service returned an invalid response");
  return data;
}
