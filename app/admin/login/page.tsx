import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { hasAdminPageSession } from "@/lib/server/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Admin login | Corpscope",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  if (await hasAdminPageSession()) redirect("/admin");
  return (
    <div className="container-shell py-10 sm:py-16">
      <section className="mx-auto max-w-lg rounded-card border border-border bg-surface p-5 sm:p-8">
        <p className="text-sm font-bold uppercase tracking-[0.1em] text-primary">Corpscope moderation</p>
        <h1 className="mt-2 text-3xl font-bold">Admin login</h1>
        <p className="mt-3 leading-7 text-muted">This area is for reviewing reports and hidden content. There are no admin accounts.</p>
        <AdminLoginForm />
      </section>
    </div>
  );
}
