import { createServiceSupabase } from "@/lib/server/supabase";
import { adminJson, requireAdminApi } from "@/lib/server/admin-api";

const tables = ["ppas", "reviews", "issues", "questions", "answers"] as const;

// Returns moderation queue counts only after server-side cookie verification.
export async function GET(request: Request) {
  const denied = await requireAdminApi(request);
  if (denied) return denied;

  try {
    const supabase = createServiceSupabase();
    const counts = await Promise.all(tables.map(async (table) => {
      const [hidden, reported] = await Promise.all([
        supabase.from(table).select("id", { count: "exact", head: true }).eq("status", "hidden"),
        supabase.from(table).select("id", { count: "exact", head: true }).gt("report_count", 0),
      ]);
      if (hidden.error) throw hidden.error;
      if (reported.error) throw reported.error;
      return { table, hidden: hidden.count ?? 0, reported: reported.count ?? 0 };
    }));
    return adminJson({
      hidden: counts.reduce((total, item) => total + item.hidden, 0),
      reported: counts.reduce((total, item) => total + item.reported, 0),
    });
  } catch (error) {
    console.error("Admin overview query failed", error);
    return adminJson({ error: "Could not load moderation counts." }, { status: 500 });
  }
}
