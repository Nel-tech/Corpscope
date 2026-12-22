"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function AdminLogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
      router.replace("/admin/login");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" onClick={logout} disabled={busy} className="inline-flex min-h-11 items-center rounded-[10px] border border-border px-4 text-sm font-bold text-ink hover:border-primary hover:text-primary disabled:opacity-60">
      {busy ? "Signing out…" : "Log out"}
    </button>
  );
}
