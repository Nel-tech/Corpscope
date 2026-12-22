"use client";

import { Flag, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TurnstileWidget } from "@/components/forms/turnstile";

export type ReportTargetType = "review" | "issue" | "question" | "answer" | "ppa";

type ItemActionProps = {
  targetType: ReportTargetType;
  targetId: string;
};

function readStorage(key: string) {
  try {
    return { value: window.localStorage.getItem(key), error: false };
  } catch {
    return { value: null, error: true };
  }
}

export function ReportButton({ targetType, targetId }: ItemActionProps) {
  const key = `ppa-feed-report-${targetType}-${targetId}`;
  const [reported, setReported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [website, setWebsite] = useState("");
  const [reason, setReason] = useState<"spam" | "personal_information" | "abuse" | "false_information" | "other">("other");

  useEffect(() => {
    setReported(readStorage(key).value === "1");
  }, [key]);

  async function report() {
    if (busy || reported || !turnstileToken) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetType, targetId, reason, turnstileToken, website }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 409) {
        setReported(true);
        setOpen(false);
        setStatus(payload.error ?? "You have already reported this item.");
        try {
          window.localStorage.setItem(key, "1");
        } catch {
          setStatus("This item was already reported. This browser could not save the duplicate check.");
        }
        return;
      }
      if (!response.ok) {
        setError(payload.error ?? "Could not send your report. Please try again.");
        return;
      }
      setReported(true);
      setStatus("Thanks. Your report has been sent for review.");
      setOpen(false);
      setTurnstileToken("");
      try {
        window.localStorage.setItem(key, "1");
      } catch {
        setStatus("Your report was sent. This browser could not save the duplicate check.");
      }
    } catch {
      setError("Could not send your report. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={busy || reported}
        className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-3 text-sm font-bold text-muted underline-offset-4 hover:text-danger hover:underline disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Flag aria-hidden="true" size={16} />
        {busy ? "Reporting…" : reported ? "Reported" : "Report"}
      </button>
      {open && !reported ? (
        <form onSubmit={(event) => { event.preventDefault(); void report(); }} className="mt-2 space-y-3 rounded-[10px] border border-border bg-canvas p-3">
          <p className="text-sm text-muted">Verify before sending this report.</p>
          <label htmlFor={`report-reason-${targetId}`} className="block text-sm font-bold">Reason</label>
          <select id={`report-reason-${targetId}`} value={reason} onChange={(event) => setReason(event.target.value as typeof reason)} className="min-h-11 w-full rounded-[10px] border border-border bg-surface px-3">
            <option value="spam">Spam</option>
            <option value="personal_information">Personal information</option>
            <option value="abuse">Abuse or harassment</option>
            <option value="false_information">False information</option>
            <option value="other">Other</option>
          </select>
          <div className="hidden" aria-hidden="true"><label htmlFor={`report-website-${targetId}`}>Website</label><input id={`report-website-${targetId}`} tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
          <TurnstileWidget onToken={setTurnstileToken} />
          <button type="submit" disabled={busy || !turnstileToken} className="min-h-11 rounded-[10px] bg-primary px-4 font-bold text-white disabled:opacity-60">{busy ? "Reporting…" : "Send report"}</button>
        </form>
      ) : null}
      {status ? <p className="text-sm text-primary" role="status">{status}</p> : null}
      {error ? <p className="text-sm font-bold text-danger" role="alert">{error}</p> : null}
    </div>
  );
}

export function DeleteOwnItemButton({ targetType, targetId }: ItemActionProps) {
  const router = useRouter();
  const key = `ppa-${targetType}-${targetId}`;
  const [deleteToken, setDeleteToken] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [website, setWebsite] = useState("");

  useEffect(() => {
    const saved = readStorage(key);
    setDeleteToken(saved.value);
    setStorageError(saved.error);
  }, [key]);

  async function remove() {
    if (!deleteToken || busy || !turnstileToken) return;
    if (!window.confirm("Delete this item? This cannot be undone.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetType, targetId, deleteToken, turnstileToken, website }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "Could not delete this item. Please try again.");
        return;
      }
      try {
        window.localStorage.removeItem(key);
      } catch {
        setError("The item was deleted, but this browser could not clear its saved token.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not delete this item. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!deleteToken) return storageError ? <p className="text-xs text-muted">This browser cannot access the saved delete token.</p> : null;

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={busy}
        className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-3 text-sm font-bold text-danger underline-offset-4 hover:underline disabled:cursor-wait disabled:opacity-60"
      >
        <Trash2 aria-hidden="true" size={16} />
        {busy ? "Deleting…" : `Delete my ${targetType}`}
      </button>
      {open ? (
        <form onSubmit={(event) => { event.preventDefault(); void remove(); }} className="mt-2 space-y-3 rounded-[10px] border border-border bg-canvas p-3">
          <p className="text-sm text-muted">This cannot be undone. Verify to continue.</p>
          <div className="hidden" aria-hidden="true"><label htmlFor={`delete-website-${targetId}`}>Website</label><input id={`delete-website-${targetId}`} tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
          <TurnstileWidget onToken={setTurnstileToken} />
          <button type="submit" disabled={busy || !turnstileToken} className="min-h-11 rounded-[10px] bg-danger px-4 font-bold text-white disabled:opacity-60">{busy ? "Deleting…" : "Confirm delete"}</button>
        </form>
      ) : null}
      {error ? <p className="text-sm font-bold text-danger" role="alert">{error}</p> : null}
    </div>
  );
}

type OwnerMenuProps = ItemActionProps & {
  body: string;
  edited: boolean;
  issueStatus?: "ongoing" | "resolved";
};

export function OwnerMenu({ targetType, targetId, body, edited, issueStatus }: OwnerMenuProps) {
  const router = useRouter();
  const [deleteToken, setDeleteToken] = useState<string | null>(null);
  const [mode, setMode] = useState<"edit" | "resolve" | null>(null);
  const [editedBody, setEditedBody] = useState(body);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setDeleteToken(readStorage(`ppa-${targetType}-${targetId}`).value);
  }, [targetId, targetType]);
  useEffect(() => {
    setEditedBody(body);
  }, [body]);

  if (!deleteToken) return null;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!turnstileToken || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/${targetType === "answer" ? "answers" : `${targetType}s`}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          targetId,
          deleteToken,
          turnstileToken,
          website,
          ...(targetType === "issue" && mode === "resolve"
            ? { action: "resolve" }
            : { ...(targetType === "issue" ? { action: "edit" } : {}), body: editedBody }),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "Could not save this change.");
        return;
      }
      setMode(null);
      setTurnstileToken("");
      router.refresh();
    } catch {
      setError("Could not save this change. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="relative">
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-full border border-primary/30 bg-[#EEF5F1] px-3 text-sm font-bold text-primary">
        <span>You</span>{edited ? <span className="text-muted">· Edited</span> : null}
      </summary>
      <div className="absolute right-0 z-10 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-card border border-border bg-surface p-4 shadow-sm">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMode(mode === "edit" ? null : "edit")} className="min-h-10 rounded-[10px] border border-border px-3 text-sm font-bold">Edit</button>
          {targetType === "issue" && issueStatus === "ongoing" ? (
            <button type="button" onClick={() => setMode(mode === "resolve" ? null : "resolve")} className="min-h-10 rounded-[10px] border border-border px-3 text-sm font-bold">Mark resolved</button>
          ) : null}
          <DeleteOwnItemButton targetType={targetType} targetId={targetId} />
        </div>
        {mode ? (
          <form onSubmit={submit} className="mt-4 space-y-3">
            {mode === "edit" ? (
              <div>
                <label htmlFor={`edit-${targetType}-${targetId}`} className="mb-1 block text-sm font-bold">Update your post</label>
                <textarea id={`edit-${targetType}-${targetId}`} value={editedBody} onChange={(event) => setEditedBody(event.target.value)} rows={4} minLength={targetType === "review" || targetType === "issue" ? 50 : 20} maxLength={targetType === "review" || targetType === "issue" ? 1200 : 800} className="w-full rounded-[10px] border border-border bg-surface px-3 py-2" required />
              </div>
            ) : <p className="text-sm text-muted">Mark this issue as resolved?</p>}
            <div className="hidden" aria-hidden="true"><label htmlFor={`owner-website-${targetId}`}>Website</label><input id={`owner-website-${targetId}`} tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
            <TurnstileWidget onToken={setTurnstileToken} />
            <button type="submit" disabled={busy || !turnstileToken} className="min-h-11 rounded-[10px] bg-primary px-4 font-bold text-white disabled:opacity-60">{busy ? "Saving…" : mode === "resolve" ? "Confirm resolved" : "Save edit"}</button>
          </form>
        ) : null}
        {error ? <p role="alert" className="mt-2 text-sm font-bold text-danger">{error}</p> : null}
      </div>
    </details>
  );
}
