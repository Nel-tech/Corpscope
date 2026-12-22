import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminQueue } from "@/components/admin/admin-queue";
import { hasAdminPageSession } from "@/lib/server/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Moderation queue | Corpscope",
  robots: { index: false, follow: false },
};

export default async function AdminQueuePage() {
  if (!(await hasAdminPageSession())) redirect("/admin/login");
  return <AdminQueue />;
}
