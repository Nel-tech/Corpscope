"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { InlineError } from "@/components/ui/inline-error";
import { Button } from "@/components/ui/button";
import { TurnstileWidget } from "./turnstile";

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    return () => opener?.focus();
  }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )].filter((element) => element.offsetParent !== null);
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-ink/40 p-0 sm:items-center sm:justify-center sm:p-6" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={handleKeyDown} className="max-h-[90vh] w-full overflow-y-auto rounded-t-[12px] border border-border bg-surface p-5 shadow-none sm:max-w-lg sm:rounded-card sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-xl font-bold">{title}</h2>
          <button ref={closeRef} type="button" onClick={onClose} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] text-muted hover:bg-canvas" aria-label="Close dialog"><X aria-hidden="true" size={20} /></button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function AskQuestionModal({ ppaId }: { ppaId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteTokenNotice, setDeleteTokenNotice] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!token) return setError("Complete the submission check first.");
    setBusy(true);
    try {
      const response = await fetch("/api/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ppaId, body, turnstileToken: token, website }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) return setError(payload.error ?? "Could not save the question.");
      try {
        localStorage.setItem(`ppa-question-${payload.id}`, payload.deleteToken);
      } catch {
        setDeleteTokenNotice(payload.deleteToken);
        setError("Your question was posted, but this browser could not store its delete token. Copy and keep the token below.");
        router.refresh();
        return;
      }
      setOpen(false);
      setBody("");
      router.refresh();
    } catch {
      setError("Could not save the question. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOpen(true)}>Ask a question</Button>
      {open ? (
        <Modal title="Ask about this PPA" onClose={() => setOpen(false)}>
          <form onSubmit={submit} className="mt-5 space-y-5">
            <div>
              <label htmlFor="qna-question" className="mb-2 block font-bold">Your question</label>
              <textarea id="qna-question" value={body} onChange={(event) => setBody(event.target.value)} rows={4} minLength={20} maxLength={800} required className="w-full rounded-[10px] border border-border bg-surface px-4 py-3" placeholder="Ask about accommodation, transport, work, welfare or anything useful." />
              <p className="mt-2 text-sm text-muted">20–800 characters.</p>
            </div>
            <div className="hidden" aria-hidden="true"><label htmlFor="qna-question-website">Website</label><input id="qna-question-website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
            <TurnstileWidget onToken={setToken} />
            {error ? <InlineError id="question-error">{error}</InlineError> : null}
            {deleteTokenNotice ? <p className="break-all rounded-[10px] border border-border bg-canvas p-3 text-sm" role="status">Private delete token — keep it safe: <code>{deleteTokenNotice}</code></p> : null}
            <Button type="submit" disabled={busy}>{busy ? "Posting..." : "Post question"}</Button>
          </form>
        </Modal>
      ) : null}
    </>
  );
}

export function AnswerQuestionModal({ questionId }: { questionId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [batch, setBatch] = useState("");
  const [website, setWebsite] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteTokenNotice, setDeleteTokenNotice] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!token) return setError("Complete the submission check first.");
    setBusy(true);
    try {
      const response = await fetch("/api/answers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ questionId, body, batch: batch || undefined, turnstileToken: token, website }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) return setError(payload.error ?? "Could not save the answer.");
      try {
        localStorage.setItem(`ppa-answer-${payload.id}`, payload.deleteToken);
      } catch {
        setDeleteTokenNotice(payload.deleteToken);
        setError("Your answer was posted, but this browser could not store its delete token. Copy and keep the token below.");
        router.refresh();
        return;
      }
      setOpen(false);
      setBody("");
      router.refresh();
    } catch {
      setError("Could not save the answer. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-[10px] border border-border px-3 text-sm font-bold text-primary hover:bg-[#EEF5F1]">Answer publicly</button>
      {open ? (
        <Modal title="Post a public answer" onClose={() => setOpen(false)}>
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            <div>
              <label htmlFor={`answer-${questionId}`} className="mb-2 block font-bold">Your answer</label>
              <textarea id={`answer-${questionId}`} value={body} onChange={(event) => setBody(event.target.value)} rows={4} minLength={20} maxLength={800} required className="w-full rounded-[10px] border border-border bg-surface px-4 py-3" placeholder="Share the most useful direct answer." />
            </div>
            <div><label htmlFor={`batch-${questionId}`} className="mb-2 block font-bold">Batch <span className="font-normal text-muted">(optional)</span></label><input id={`batch-${questionId}`} value={batch} onChange={(event) => setBatch(event.target.value.toUpperCase())} pattern="[0-9]{4}[A-C]" placeholder="2026B" className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4" /></div>
            <div className="hidden" aria-hidden="true"><label htmlFor={`answer-website-${questionId}`}>Website</label><input id={`answer-website-${questionId}`} tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
            <TurnstileWidget onToken={setToken} />
            {error ? <InlineError id={`answer-error-${questionId}`}>{error}</InlineError> : null}
            {deleteTokenNotice ? <p className="break-all rounded-[10px] border border-border bg-canvas p-3 text-sm" role="status">Private delete token — keep it safe: <code>{deleteTokenNotice}</code></p> : null}
            <Button type="submit" disabled={busy}>{busy ? "Posting..." : "Post answer"}</Button>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
