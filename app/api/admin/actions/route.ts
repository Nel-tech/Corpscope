import { z } from "zod";
import { adminJson, requireAdminApi } from "@/lib/server/admin-api";
import { createServiceSupabase } from "@/lib/server/supabase";

const actionSchema = z.object({
  action: z.enum(["restore", "hide", "delete"]),
  targetType: z.enum(["ppa", "review", "issue", "question", "answer"]),
  targetId: z.string().uuid(),
}).strict().refine((value) => !(value.action === "delete" && value.targetType === "ppa"), {
  message: "PPAs can be hidden or restored, not permanently deleted here.",
});

// Applies a validated moderation action through the service role and records its audit entry.
export async function POST(request: Request) {
  const denied = await requireAdminApi(request);
  if (denied) return denied;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return adminJson({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return adminJson({ error: parsed.error.issues[0]?.message ?? "Choose a valid moderation action." }, { status: 400 });

  const { action, targetType, targetId } = parsed.data;
  const supabase = createServiceSupabase();
  try {
    const { data: completed, error } = await supabase.rpc("moderate_public_item", {
      action_type: action,
      target_type: targetType,
      target_id: targetId,
    });
    if (error) throw error;
    if (!completed) return adminJson({ error: "This item is no longer available." }, { status: 404 });
    return adminJson({ action, targetType, targetId });
  } catch (error) {
    console.error("Admin moderation action failed", error);
    return adminJson({ error: "Could not complete the moderation action." }, { status: 500 });
  }
}
