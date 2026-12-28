"use client";

import { useState } from "react";
import { z } from "zod";
import { FeedCard } from "@/components/feed/feed-card";
import { EmptyState } from "@/components/ui/empty-state";
import Link from "next/link";
import { getFeedEmptyState } from "@/lib/feed-empty-state";

const feedEntrySchema = z.object({
  post_id: z.string().uuid(),
  post_type: z.enum(["review", "issue"]),
  created_at: z.string(),
  display_name: z.string(),
  ppa_id: z.string().uuid(),
  ppa_name: z.string(),
  state: z.string(),
  lga: z.string().nullable(),
  rating: z.number().int().min(1).max(5).nullable(),
  body: z.string(),
  tags: z.array(z.string()),
  me_too_count: z.number().int().nonnegative(),
  edited_at: z.string().nullable(),
  issue_status: z.enum(["ongoing", "resolved"]).nullable(),
}).strict();

const feedPageSchema = z.object({
  entries: z.array(feedEntrySchema),
  nextCursor: z.string().nullable(),
}).strict();

type FeedEntry = z.infer<typeof feedEntrySchema>;

type FeedListProps = {
  initialEntries: FeedEntry[];
  initialCursor: string | null;
  state?: string;
  sort: "all" | "me-too";
  hasActiveFilters: boolean;
};

export function FeedList({ initialEntries, initialCursor, state, sort, hasActiveFilters }: FeedListProps) {
  const [entries, setEntries] = useState(initialEntries);
  const [cursor, setCursor] = useState(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const emptyState = getFeedEmptyState(hasActiveFilters);

  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ sort, cursor });
      if (state) params.set("state", state);
      const response = await fetch(`/api/feed?${params.toString()}`);
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = z.object({ error: z.string() }).safeParse(payload);
        setError(message.success ? message.data.error : "Could not load more posts. Please try again.");
        return;
      }

      const parsed = feedPageSchema.safeParse(payload);
      if (!parsed.success) {
        setError("The feed returned unexpected data. Please try again.");
        return;
      }
      setEntries((current) => [...current, ...parsed.data.entries]);
      setCursor(parsed.data.nextCursor);
    } catch {
      setError("Could not load more posts. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {entries.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            title={emptyState.title}
            description={emptyState.description}
            action={
              <div className="flex flex-wrap justify-center gap-3">
                {hasActiveFilters ? <Link href="/" className="inline-flex min-h-11 items-center rounded-[10px] border border-border px-4 font-bold text-primary hover:bg-[#EEF5F1]">Show all states</Link> : null}
                <Link href="/share" className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-4 font-bold text-white hover:bg-[#084B30]">{emptyState.actionLabel}</Link>
              </div>
            }
          />
        </div>
      ) : (
        <ul className="mt-5 space-y-4">
          {entries.map((entry) => (
            <li key={`${entry.post_type}-${entry.post_id}`}>
              <FeedCard
                postId={entry.post_id}
                type={entry.post_type}
                displayName={entry.display_name}
                createdAt={entry.created_at}
                ppaName={entry.ppa_name}
                ppaId={entry.ppa_id}
                state={entry.state}
                lga={entry.lga ?? ""}
                rating={entry.rating}
                body={entry.body}
                tags={entry.tags}
                meTooCount={entry.me_too_count}
                editedAt={entry.edited_at}
                issueStatus={entry.issue_status}
              />
            </li>
          ))}
        </ul>
      )}

      {error ? <div className="mt-4 flex flex-wrap items-center gap-3" role="alert">
        <p className="text-sm font-bold text-danger">{error}</p>
        {cursor ? <button type="button" onClick={loadMore} disabled={loading} className="min-h-11 rounded-[10px] border border-border px-4 text-sm font-bold text-primary disabled:opacity-60">Try again</button> : null}
      </div> : null}
      {cursor ? (
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loading}
            className="inline-flex min-h-12 items-center justify-center rounded-[10px] border border-primary px-5 font-bold text-primary hover:bg-[#EEF5F1] disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? <span role="status">Loading more experiences…</span> : "Load more"}
          </button>
        </div>
      ) : null}
    </>
  );
}
