"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/ui/inline-error";
import { TurnstileWidget } from "./turnstile";

const tags = ["stipend paid", "work assigned", "good welfare", "accommodation", "CDS-friendly", "hostile staff", "no work"] as const;

export function ReviewForm({ ppaId, ppaName }: { ppaId: string; ppaName: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [body, setBody] = useState("");
  const [batch, setBatch] = useState("");
  const [website, setWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteTokenNotice, setDeleteTokenNotice] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!rating) return setError("Choose a rating from 1 to 5.");
    if (!turnstileToken) return setError("Complete the submission check first.");
    setBusy(true);
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ppaId, rating, tags: selectedTags, body, batch: batch || undefined, turnstileToken, website }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(payload.error ?? "Could not save your review.");
        return;
      }
      try {
        localStorage.setItem(`ppa-review-${payload.id}`, payload.deleteToken);
      } catch {
        setDeleteTokenNotice(payload.deleteToken);
        setError("Your review was saved, but this browser could not store its delete token. Copy and keep the token below.");
        return;
      }
      router.push(`/ppa/${ppaId}?review=thanks`);
    } catch {
      setError("Could not save your review. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div><h1 className="text-3xl font-bold">Review {ppaName}</h1><p className="mt-2 text-muted">Keep it factual and useful to the next corps member.</p></div>
      <fieldset><legend className="mb-2 font-bold">Rating</legend><div className="flex flex-wrap gap-2">{[1,2,3,4,5].map((value) => <button key={value} type="button" aria-label={`${value} out of 5`} aria-pressed={rating === value} onClick={() => setRating(value)} className={`size-12 rounded-[10px] border text-lg font-bold ${rating >= value ? "border-accent bg-accent text-ink" : "border-border bg-surface"}`}>★</button>)}</div></fieldset>
      <fieldset><legend className="mb-2 font-bold">Tags</legend><div className="flex flex-wrap gap-2">{tags.map((tag) => { const selected = selectedTags.includes(tag); return <button key={tag} type="button" aria-pressed={selected} onClick={() => setSelectedTags(selected ? selectedTags.filter((item) => item !== tag) : [...selectedTags, tag])} className={`min-h-11 rounded-full border px-3 text-sm font-bold ${selected ? "border-primary bg-[#EEF5F1] text-primary" : "border-border bg-surface"}`}>{tag}</button>; })}</div></fieldset>
      <div><label htmlFor="review-body" className="mb-2 block font-bold">What happened?</label><textarea id="review-body" value={body} onChange={(event) => setBody(event.target.value)} rows={5} className="w-full rounded-[10px] border border-border bg-surface px-4 py-3" placeholder="Stick to what happened, e.g. what you were asked to do." required minLength={50} maxLength={1200} /><p className="mt-2 text-sm text-muted">50–1,200 characters. Keep it factual and useful.</p></div>
      <div><label htmlFor="review-batch" className="mb-2 block font-bold">Batch <span className="font-normal text-muted">(optional)</span></label><input id="review-batch" value={batch} onChange={(event) => setBatch(event.target.value.toUpperCase())} className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4" placeholder="2026B" pattern="[0-9]{4}[A-C]" /></div>
      <div className="hidden" aria-hidden="true"><label htmlFor="review-website">Website</label><input id="review-website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
      <TurnstileWidget onToken={setTurnstileToken} />
      {error ? <InlineError id="review-error">{error}</InlineError> : null}
      {deleteTokenNotice ? <p className="break-all rounded-[10px] border border-border bg-canvas p-3 text-sm" role="status">Private delete token — keep it safe: <code>{deleteTokenNotice}</code></p> : null}
      <Button type="submit" disabled={busy}>{busy ? "Saving..." : "Submit review"}</Button>
    </form>
  );
}