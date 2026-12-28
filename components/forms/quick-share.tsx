"use client";

import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/ui/inline-error";
import { TurnstileWidget } from "./turnstile";

const tags = ["stipend paid", "work assigned", "good welfare", "accommodation", "CDS-friendly", "hostile staff", "no work"] as const;
const issueCategories = [
  { value: "stipend", label: "Stipend" },
  { value: "no_work", label: "No work" },
  { value: "personal_errands", label: "Personal errands" },
  { value: "accommodation", label: "Accommodation" },
  { value: "safety", label: "Safety" },
  { value: "harassment", label: "Harassment" },
  { value: "clearance", label: "Clearance" },
  { value: "other", label: "Other" },
] as const;
type ShareType = "review" | "issue";

type PpaMatch = {
  id: string;
  name: string;
  state: string;
  lga: string | null;
};

function sentenceCount(value: string) {
  return value.trim().split(/[.!?]+(?:\s+|$)/).filter((sentence) => sentence.trim().length > 0).length;
}

export function QuickShare({ issueOnly = false }: { issueOnly?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [shareType, setShareType] = useState<ShareType>(issueOnly ? "issue" : "review");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<PpaMatch[]>([]);
  const [selectedPpa, setSelectedPpa] = useState<PpaMatch | null>(null);
  const [lookupError, setLookupError] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [issueCategory, setIssueCategory] = useState("");
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [deleteTokenNotice, setDeleteTokenNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchId = "quick-share-ppa-search";

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const search = query.trim();
    setLookupError("");
    if (selectedPpa || search.length < 2) {
      setMatches([]);
      return () => controller.abort();
    }

    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/ppas?q=${encodeURIComponent(search)}`, { signal: controller.signal });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          setLookupError(payload.error ?? "Could not search for that PPA. Try again.");
          setMatches([]);
          return;
        }
        setMatches(Array.isArray(payload.matches) ? payload.matches : []);
      } catch (lookupFailure) {
        if (lookupFailure instanceof DOMException && lookupFailure.name === "AbortError") return;
        setLookupError("Could not search for that PPA. Check your connection and try again.");
        setMatches([]);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, selectedPpa]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) setOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [open, busy]);

  function closeModal() {
    if (busy) return;
    setOpen(false);
    setError("");
    setStatus("");
  }

  function choosePpa(ppa: PpaMatch) {
    setSelectedPpa(ppa);
    setQuery(ppa.name);
    setMatches([]);
    setLookupError("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setStatus("");
    if (!selectedPpa) return setError("Search for and select your PPA first.");
    if (rating !== null && (rating < 1 || rating > 5)) return setError("Choose a rating from 1 to 5, or leave it blank.");
    if (shareType === "review" && rating === null) return setError("Choose a rating for your review.");
    if (shareType === "issue" && !issueCategory) return setError("Choose an issue category.");
    const sentences = sentenceCount(body);
    if (sentences < 1 || sentences > 3) return setError("Keep your update to 1–3 sentences.");
    if (!turnstileToken) return setError("Complete the submission check first.");

    setBusy(true);
    try {
      const response = await fetch(shareType === "review" ? "/api/reviews" : "/api/issues", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ppaId: selectedPpa.id,
          ...(shareType === "issue" ? { category: issueCategory } : {}),
          ...(shareType === "review" ? { rating } : rating === null ? {} : { rating }),
          tags: shareType === "review" ? selectedTags : [],
          body: body.trim(),
          turnstileToken,
          website,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "Could not share your update. Please try again.");
        return;
      }
      if (typeof payload.id !== "string" || typeof payload.deleteToken !== "string") {
        setError("Your update may have been saved, but we couldn’t confirm its private delete token. Please contact support before retrying.");
        return;
      }

      try {
        window.localStorage.setItem(`ppa-${shareType}-${payload.id}`, payload.deleteToken);
      } catch {
        setDeleteTokenNotice(payload.deleteToken);
        setStatus("Your update was saved, but this browser could not store its delete token. Copy and keep the token below.");
        router.refresh();
        return;
      }
      setStatus(`Thanks for sharing. Your ${shareType} is saved, and its delete token is stored on this device.`);
      setQuery("");
      setSelectedPpa(null);
      setRating(null);
      setSelectedTags([]);
      setIssueCategory("");
      setBody("");
      setWebsite("");
      setTurnstileToken("");
      setTurnstileKey((value) => value + 1);
      router.refresh();
    } catch {
      setError("Could not share your update. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant={issueOnly ? "secondary" : "primary"} onClick={() => setOpen(true)}>{issueOnly ? "Share an issue" : "Share your take"}</Button>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/60 p-4 sm:items-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal();
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-share-title"
            tabIndex={-1}
            className="my-4 w-full max-w-2xl rounded-card border border-border bg-surface p-5 shadow-xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="quick-share-title" className="text-2xl font-bold">Share your take</h2>
                <p className="mt-2 text-sm text-muted">Share a concise, factual update that could help another corps member.</p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={busy}
                aria-label="Close quick share"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-canvas hover:text-ink disabled:opacity-50"
              >
                <X aria-hidden="true" size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {!issueOnly ? <fieldset>
                <legend className="mb-2 font-bold">What are you sharing?</legend>
                <div className="flex flex-wrap gap-2">
                  {(["review", "issue"] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={shareType === type}
                      onClick={() => setShareType(type)}
                      className={`min-h-11 rounded-full border px-4 font-bold capitalize ${shareType === type ? "border-primary bg-[#EEF5F1] text-primary" : "border-border bg-surface"}`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </fieldset> : null}
              <div className="relative">
                <label htmlFor={searchId} className="mb-2 block font-bold">PPA</label>
                <div className="relative">
                  <Search aria-hidden="true" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id={searchId}
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setSelectedPpa(null);
                    }}
                    autoComplete="off"
                    aria-autocomplete="list"
                    aria-controls="quick-share-ppa-results"
                    aria-expanded={matches.length > 0}
                    aria-describedby={selectedPpa ? "quick-share-ppa-location" : undefined}
                    className="min-h-12 w-full rounded-[10px] border border-border bg-surface pl-10 pr-4"
                    placeholder="Search by PPA name"
                    required
                  />
                </div>
                {matches.length > 0 ? (
                  <ul id="quick-share-ppa-results" role="listbox" className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-[10px] border border-border bg-surface p-1 shadow-lg">
                    {matches.map((match) => (
                      <li key={match.id} role="option" aria-selected={selectedPpa?.id === match.id}>
                        <button
                          type="button"
                          onClick={() => choosePpa(match)}
                          className="min-h-12 w-full rounded-md px-3 py-2 text-left hover:bg-canvas"
                        >
                          <span className="block font-bold">{match.name}</span>
                          <span className="block text-sm text-muted">{[match.lga, match.state].filter(Boolean).join(", ")}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {lookupError ? <p className="mt-2 text-sm font-bold text-danger" role="alert">{lookupError}</p> : null}
                {selectedPpa ? (
                  <p id="quick-share-ppa-location" className="mt-2 text-sm text-muted">
                    Location: {[selectedPpa.lga, selectedPpa.state].filter(Boolean).join(", ")}
                  </p>
                ) : query.trim().length >= 2 && !lookupError && matches.length === 0 ? (
                  <p className="mt-2 text-sm text-muted" aria-live="polite">Searching for matching PPAs…</p>
                ) : null}
              </div>

              <fieldset>
                <legend className="mb-2 font-bold">Rating <span className="font-normal text-muted">{shareType === "issue" ? "(optional)" : "(required for reviews)"}</span></legend>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-label={`${value} out of 5`}
                      aria-pressed={rating === value}
                      onClick={() => setRating(rating === value ? null : value)}
                      className={`size-11 rounded-[10px] border text-lg font-bold ${rating !== null && rating >= value ? "border-accent bg-accent text-ink" : "border-border bg-surface"}`}
                    >
                      ★
                    </button>
                  ))}
                  {rating !== null ? (
                    <button type="button" onClick={() => setRating(null)} className="min-h-11 px-2 text-sm font-bold text-muted underline">
                      Clear
                    </button>
                  ) : null}
                </div>
              </fieldset>

              {shareType === "issue" ? (
                <div>
                  <label htmlFor="quick-share-category" className="mb-2 block font-bold">Issue category</label>
                  <select
                    id="quick-share-category"
                    value={issueCategory}
                    onChange={(event) => setIssueCategory(event.target.value)}
                    className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4"
                    required
                  >
                    <option value="" disabled>Select one category</option>
                    {issueCategories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                </div>
              ) : (
                <fieldset>
                  <legend className="mb-2 font-bold">Tags <span className="font-normal text-muted">(optional)</span></legend>
                  <div className="flex flex-wrap gap-2">
                    {tags.map((tag) => {
                      const selected = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setSelectedTags(selected ? selectedTags.filter((item) => item !== tag) : [...selectedTags, tag])}
                          className={`min-h-11 rounded-full border px-3 text-sm font-bold ${selected ? "border-primary bg-[#EEF5F1] text-primary" : "border-border bg-surface hover:border-[#BDB5A6]"}`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <div>
                <label htmlFor="quick-share-body" className="mb-2 block font-bold">{shareType === "review" ? "Your review" : "Your issue"}</label>
                <textarea
                  id="quick-share-body"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  rows={4}
                  maxLength={1200}
                  className="w-full rounded-[10px] border border-border bg-surface px-4 py-3"
                  placeholder="Stick to what happened, e.g. what you were asked to do."
                  required
                />
                <p className="mt-2 text-sm text-muted">Use 1–3 sentences. Keep it factual and avoid identifying people. {body.length}/1,200</p>
              </div>

              <div className="hidden" aria-hidden="true">
                <label htmlFor="quick-share-website">Website</label>
                <input id="quick-share-website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
              </div>
              <TurnstileWidget key={turnstileKey} onToken={setTurnstileToken} />
              {error ? <InlineError id="quick-share-error">{error}</InlineError> : null}
              {status ? <p className="text-sm font-bold text-primary" role="status">{status}</p> : null}
              {deleteTokenNotice ? <p className="break-all rounded-[10px] border border-border bg-canvas p-3 text-sm" role="status">Private delete token — keep it safe: <code>{deleteTokenNotice}</code></p> : null}
              <div className="flex flex-wrap justify-end gap-3">
                <Button type="button" variant="secondary" onClick={closeModal} disabled={busy}>Cancel</Button>
                <Button type="submit" disabled={busy}>{busy ? "Sharing…" : `Submit ${shareType}`}</Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
