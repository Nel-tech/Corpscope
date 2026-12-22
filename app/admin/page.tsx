import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminLogoutButton } from "@/components/admin/admin-logout-button";
import { hasAdminPageSession } from "@/lib/server/admin-auth";
import { createServiceSupabase } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Moderation overview | Corpscope",
  robots: { index: false, follow: false },
};

const tables = ["ppas", "reviews", "issues", "questions", "answers"] as const;

export default async function AdminOverviewPage() {
  if (!(await hasAdminPageSession())) redirect("/admin/login");
  const supabase = createServiceSupabase();
  const counts = await Promise.all(tables.map(async (table) => {
    const [hidden, reported] = await Promise.all([
      supabase.from(table).select("id", { count: "exact", head: true }).eq("status", "hidden"),
      supabase.from(table).select("id", { count: "exact", head: true }).gt("report_count", 0),
    ]);
    if (hidden.error) throw hidden.error;
    if (reported.error) throw reported.error;
    return { hidden: hidden.count ?? 0, reported: reported.count ?? 0 };
  }));
  const hiddenCount = counts.reduce((total, item) => total + item.hidden, 0);
  const reportedCount = counts.reduce((total, item) => total + item.reported, 0);

  return (
    <div className="container-shell py-8 sm:py-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.1em] text-primary">Corpscope moderation</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Admin overview</h1>
        </div>
        <AdminLogoutButton />
      </header>
      <section aria-label="Moderation counts" className="mt-7 grid gap-4 sm:grid-cols-2">
        <article className="rounded-card border border-border bg-surface p-5">
          <h2 className="font-bold text-muted">Hidden items</h2>
          <p className="mt-2 text-4xl font-bold tabular-nums">{hiddenCount}</p>
        </article>
        <article className="rounded-card border border-border bg-surface p-5">
          <h2 className="font-bold text-muted">Reported items</h2>
          <p className="mt-2 text-4xl font-bold tabular-nums">{reportedCount}</p>
        </article>
      </section>
      <Link href="/admin/queue" className="mt-6 inline-flex min-h-12 items-center rounded-[10px] bg-primary px-5 font-bold text-white hover:bg-[#084B30]">
        Open moderation queue
      </Link>
    </div>
  );
}
