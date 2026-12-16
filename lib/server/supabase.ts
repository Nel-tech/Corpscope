import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const urlSchema = z.string().url();
const keySchema = z.string().min(1);

export function createServiceSupabase(): SupabaseClient {
  const url = urlSchema.parse(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = keySchema.parse(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}