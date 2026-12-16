"use client";

import Link from "next/link";
import { Flag, ThumbsUp } from "lucide-react";
import { useEffect, useState } from "react";

export type FeedCardProps = {
  postId: string;
  type: "review" | "issue";
  displayName: string;
  createdAt: string;
  ppaName: string;
  ppaId: string;
  state: string;
  lga: string;
  rating: number | null;
  body: string;
  tags: string[];
  meTooCount: number;
};

const timeUnits: Array<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
  { unit: "year", seconds: 31_536_000 },
  { unit: "month", seconds: 2_592_000 },
  { unit: "week", seconds: 604_800 },
  { unit: "day", seconds: 86_400 },
  { unit: "hour", seconds: 3_600 },
  { unit: "minute", seconds: 60 },
  { unit: "second", seconds: 1 },
];

function formatRelativeTime(value: string) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Unknown time";

  const difference = (timestamp - Date.now()) / 1000;
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const unit = timeUnits.find((candidate) => Math.abs(difference) >= candidate.seconds) ?? timeUnits[timeUnits.length - 1];
  return formatter.format(Math.round(difference / unit.seconds), unit.unit);
}

function readAction(key: string) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function saveAction(key: string) {
  window.localStorage.setItem(key, "1");
}

export function FeedCard({
  postId,
  type,
  displayName,
  createdAt,
  ppaName,
  ppaId,
  state,
  lga,
  rating,
  body,
  tags,
  meTooCount,
}: FeedCardProps) {
  const meTooKey = `ppa-feed-me-too-${type}-${postId}`;
  const reportKey = `ppa-feed-report-${type}-${postId}`;
  const [relativeTime, setRelativeTime] = useState("");
  const [count, setCount] = useState(meTooCount);
  const [hasReacted, setHasReacted] = useState(false);
  const [hasReported, setHasReported] = useState(false);
  const [busyAction, setBusyAction] = useState<"me-too" | "report" | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const updateTime = () => setRelativeTime(formatRelativeTime(createdAt));
    updateTime();
    const timer = window.setInterval(updateTime, 60_000);
    return () => window.clearInterval(timer);
  }, [createdAt]);

  useEffect(() => {
    setHasReacted(readAction(meTooKey));
    setHasReported(readAction(reportKey));
  }, [meTooKey, reportKey]);

  async function submitAction(action: "me-too" | "report") {
    const key = action === "me-too" ? meTooKey : reportKey;
    const alreadyDone = action === "me-too" ? hasReacted : hasReported;
    if (alreadyDone || busyAction) return;
    if (readAction(key)) {
      if (action === "me-too") setHasReacted(true);
      else setHasReported(true);
      setError("");
      setStatus(action === "me-too" ? "You’ve already added your support." : "You’ve already reported this post.");
      return;
    }

    setBusyAction(action);
    setStatus("");
    setError("");
    try {
      const response = await fetch(action === "me-too" ? "/api/feed/me-too" : "/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(action === "me-too"
          ? { targetId: postId, targetType: type }
          : { targetType: type, targetId: postId }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? (action === "me-too" ? "Could not record your support. Please try again." : "Could not send your report. Please try again."));
        return;
      }

      try {
        saveAction(key);
      } catch {
        setStatus(action === "me-too"
          ? "Your support was recorded, but this browser could not save the duplicate check."
          : "Your report was sent, but this browser could not save the duplicate check.");
      }

      if (action === "me-too") {
        setHasReacted(true);
        if (typeof payload.count === "number") setCount(payload.count);
        else setCount((current) => current + 1);
        if (!status) setStatus("Thanks for adding your support.");
      } else {
        setHasReported(true);
        if (!status) setStatus("Thanks. Your report has been sent for review.");
      }
    } catch {
      setError(action === "me-too" ? "Could not record your support. Check your connection and try again." : "Could not send your report. Check your connection and try again.");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <article className="rounded-card border border-border bg-surface p-5 sm:p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-bold">{displayName}</p>
        <time dateTime={createdAt} className="text-sm text-muted" suppressHydrationWarning>
          {relativeTime || "…"}
        </time>
      </header>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <Link href={`/ppa/${ppaId}`} className="font-bold text-primary underline-offset-4 hover:underline">
          {ppaName}
        </Link>
        <span className="text-muted">{lga}, {state}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[#F1EEE6] px-3 py-1 text-xs font-bold uppercase tracking-wide text-muted">
          {type}
        </span>
        {rating !== null ? (
          <span className="text-sm font-bold text-[#8A5B00]" aria-label={`Rated ${rating} out of 5`}>
            {"★".repeat(Math.max(0, Math.min(5, rating)))}{"☆".repeat(Math.max(0, 5 - Math.min(5, rating)))}
            <span className="ml-1 text-ink">{rating}/5</span>
          </span>
        ) : null}
      </div>

      <p className="mt-4 whitespace-pre-wrap leading-7">{body}</p>

      {tags.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Post tags">
          {tags.map((tag) => (
            <li key={tag} className="rounded-full border border-border bg-canvas px-3 py-1 text-sm text-ink">
              {tag}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border pt-4">
        <button
          type="button"
          onClick={() => submitAction("me-too")}
          disabled={Boolean(busyAction) || hasReacted}
          aria-pressed={hasReacted}
          className="inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-border px-3 font-bold text-ink hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ThumbsUp aria-hidden="true" size={17} />
          Me too <span aria-label={`${count} people agree`}>{count}</span>
        </button>
        <button
          type="button"
          onClick={() => submitAction("report")}
          disabled={Boolean(busyAction) || hasReported}
          className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-3 font-bold text-muted underline-offset-4 hover:text-danger hover:underline disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Flag aria-hidden="true" size={16} />
          {busyAction === "report" ? "Reporting…" : hasReported ? "Reported" : "Report"}
        </button>
      </div>
      {status ? <p className="mt-3 text-sm text-primary" role="status">{status}</p> : null}
      {error ? <p className="mt-3 text-sm font-bold text-danger" role="alert">{error}</p> : null}
    </article>
  );
}
