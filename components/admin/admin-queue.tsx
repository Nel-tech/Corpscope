"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { AdminLogoutButton } from "./admin-logout-button";

const itemSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(["ppa", "review", "issue", "question", "answer"]),
  text: z.string(),
  ppaId: z.string().uuid().nullable(),
  ppaName: z.string(),
  reportCount: z.number().int().nonnegative(),
  reasons: z.array(z.string()),
  createdAt: z.string(),
  status: z.string(),
}).strict();
const payloadSchema = z.object({ items: z.array(itemSchema), nextCursor: z.string().nullable() }).strict();
type QueueItem = z.infer<typeof itemSchema>;

const statusLabels = {
  all: "Hidden and reported",
  hidden: "Hidden",
  reported: "Reported",
} as const;

export function AdminQueue() {
  const [type, setType] = useState("all");
  const [status, setStatus] = useState<keyof typeof statusLabels>("all");
  const [items, setItems] = useState<QueueItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pendingAction, setPendingAction] = useState<{ item: QueueItem; action: "restore" | "hide" | "delete" } | null>(null);
  const [busy, setBusy] = useState(false);

  async function load(nextCursor?: string, append = false) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ type, status });
      if (nextCursor) params.set("cursor", nextCursor);
      const response = await fetch(`/api/admin/queue?${params.toString()}`, { cache: "no-store" });
      const body: unknown = await response.json().catch(() => null);
      if (response.status === 401) {
        window.location.assign("/admin/login");
        return;
      }
      if (!response.ok) throw new Error(z.object({ error: z.string() }).parse(body).error);
      const parsed = payloadSchema.safeParse(body);
      if (!parsed.success) throw new Error("The queue returned an unexpected response.");
      setItems((current) => append ? [...current, ...parsed.data.items] : parsed.data.items);
      setCursor(parsed.data.nextCursor);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not load the queue.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [type, status]);

  async function applyAction() {
    if (!pendingAction || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: pendingAction.action,
          targetType: pendingAction.item.type,
          targetId: pendingAction.item.id,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.assign("/admin/login");
        return;
      }
      if (!response.ok) throw new Error(body.error ?? "Could not complete the action.");
      setPendingAction(null);
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not complete the action.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container-shell py-8 sm:py-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.1em] text-primary">Corpscope moderation</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Review queue</h1>
        </div>
        <AdminLogoutButton />
      </header>

      <div className="mt-7 grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor="admin-type" className="mb-1 block text-sm font-bold">Content type</label>
          <select id="admin-type" value={type} onChange={(event) => setType(event.target.value)} className="min-h-11 w-full rounded-[10px] border border-border bg-surface px-3">
            <option value="all">All types</option>
            <option value="ppa">PPAs</option>
            <option value="review">Reviews</option>
            <option value="issue">Issues</option>
            <option value="question">Questions</option>
            <option value="answer">Answers</option>
          </select>
        </div>
        <div>
          <label htmlFor="admin-status" className="mb-1 block text-sm font-bold">Queue status</label>
          <select id="admin-status" value={status} onChange={(event) => setStatus(event.target.value as keyof typeof statusLabels)} className="min-h-11 w-full rounded-[10px] border border-border bg-surface px-3">
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <p className="min-h-11 self-end text-sm text-muted sm:pb-3">Sorted by report count, highest first</p>
      </div>

      {error ? <p role="alert" className="mt-5 rounded-[10px] border border-danger/30 bg-white p-4 text-sm font-bold text-danger">{error}</p> : null}
      {loading && items.length === 0 ? <p className="mt-8 text-muted" role="status">Loading queue…</p> : null}
      {!loading && items.length === 0 ? (
        <p className="mt-8 rounded-card border border-border bg-surface p-6 text-muted">Nothing needs review right now.</p>
      ) : null}

      <ul className="mt-5 space-y-4">
        {items.map((item) => (
          <li key={`${item.type}-${item.id}`} className="rounded-card border border-border bg-surface p-4 sm:p-5">
            <article>
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-canvas px-3 py-1 text-xs font-bold uppercase tracking-wide">{item.type}</span>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${item.status === "hidden" ? "bg-[#FDEBE9] text-danger" : "bg-[#FFF3D1] text-[#654200]"}`}>{item.status}</span>
                </div>
                <p className="text-sm font-bold tabular-nums">{item.reportCount} reports</p>
              </header>
              <p className="mt-3 text-sm text-muted">{item.ppaName}</p>
              <p className="mt-2 whitespace-pre-wrap leading-7 text-ink">{item.text}</p>
              <p className="mt-3 text-sm text-muted">
                Reasons: {item.reasons.length ? item.reasons.join(", ") : "No report reasons"}
              </p>
              <time className="mt-1 block text-xs text-muted" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString("en-NG")}</time>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
                {item.status === "hidden" || item.reportCount > 0 ? (
                  <button type="button" onClick={() => setPendingAction({ item, action: "restore" })} className="min-h-11 rounded-[10px] bg-primary px-4 text-sm font-bold text-white hover:bg-[#084B30]">Restore</button>
                ) : null}
                {item.status !== "hidden" ? (
                  <button type="button" onClick={() => setPendingAction({ item, action: "hide" })} className="min-h-11 rounded-[10px] border border-border px-4 text-sm font-bold hover:border-danger hover:text-danger">Hide</button>
                ) : null}
                {item.type !== "ppa" ? (
                  <button type="button" onClick={() => setPendingAction({ item, action: "delete" })} className="min-h-11 rounded-[10px] border border-danger/40 px-4 text-sm font-bold text-danger hover:bg-[#FDEBE9]">Delete permanently</button>
                ) : null}
              </div>
            </article>
          </li>
        ))}
      </ul>

      {cursor ? (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => void load(cursor, true)} disabled={loading} className="min-h-12 rounded-[10px] border border-primary px-5 font-bold text-primary disabled:opacity-60">{loading ? "Loading…" : "Load more"}</button>
        </div>
      ) : null}

      {pendingAction ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-6" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !busy && setPendingAction(null)}>
          <section role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title" className="w-full rounded-t-[12px] border border-border bg-surface p-5 sm:max-w-md sm:rounded-card sm:p-6">
            <h2 id="admin-confirm-title" className="text-xl font-bold">
              {pendingAction.action === "delete" ? "Delete this item permanently?" : pendingAction.action === "hide" ? "Hide this item?" : "Restore this item?"}
            </h2>
            <p className="mt-3 text-muted">
              {pendingAction.action === "delete"
                ? "This cannot be undone. The item and its reports will be removed."
                : pendingAction.action === "hide"
                  ? "The item will no longer be visible to the public."
                  : "The item will be visible again and existing reports will be cleared."}
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => setPendingAction(null)} className="min-h-11 rounded-[10px] border border-border px-4 font-bold">Cancel</button>
              <button type="button" disabled={busy} onClick={() => void applyAction()} className={`min-h-11 rounded-[10px] px-4 font-bold text-white disabled:opacity-60 ${pendingAction.action === "delete" ? "bg-danger" : "bg-primary"}`}>{busy ? "Saving…" : "Confirm"}</button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
