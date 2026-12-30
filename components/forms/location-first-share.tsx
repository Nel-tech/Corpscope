"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { InlineError } from "@/components/ui/inline-error";
import { Button } from "@/components/ui/button";
import { PpaPicker, type PpaChoice, type PpaOption } from "@/components/forms/ppa-picker";
import { TurnstileWidget } from "@/components/forms/turnstile";

const tags = ["stipend paid", "work assigned", "good welfare", "accommodation", "CDS-friendly", "hostile staff", "no work"] as const;
const responseSchema = z.object({
  ppaId: z.string().uuid(),
  id: z.string().uuid(),
  deleteToken: z.string().min(1),
  createdPpa: z.boolean(),
});
const nearMatchSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  state: z.string(),
  lga: z.string().nullable(),
  category: z.enum(["school", "bank", "hospital", "government", "ngo", "other"]),
  town_area: z.string().nullable().optional(),
});
const errorSchema = z.object({ error: z.string(), code: z.string().optional(), matches: z.array(nearMatchSchema).optional() });

export function LocationFirstShare({ initialPpa }: { initialPpa?: PpaOption }) {
  const router = useRouter();
  const [choice, setChoice] = useState<PpaChoice | null>(initialPpa ? { kind: "existing", ppa: initialPpa } : null);
  const [rating, setRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [body, setBody] = useState("");
  const [batch, setBatch] = useState("");
  const [website, setWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<PpaOption[]>([]);
  const [matchCode, setMatchCode] = useState<"duplicate" | "near_duplicate" | null>(null);
  const [confirmNewPpa, setConfirmNewPpa] = useState(false);
  const [busy, setBusy] = useState(false);
  const ppaName = choice?.kind === "existing" ? choice.ppa.name : choice?.name;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!choice) return setError("Choose a PPA before writing your review.");
    if (!rating) return setError("Choose a rating from 1 to 5.");
    if (!turnstileToken) return setError("Complete the submission check first.");
    if (choice.kind === "new" && matchCode === "near_duplicate" && !confirmNewPpa) {
      return setError("Confirm that this is a different PPA, or choose an existing match.");
    }

    setBusy(true);
    try {
      const response = await fetch("/api/share", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...(choice.kind === "existing" ? { ppaId: choice.ppa.id } : {
            newPpa: {
              name: choice.name,
              state: choice.state,
              lga: choice.lga ?? "",
              category: choice.category,
              townArea: choice.townArea,
            },
          }),
          confirmNewPpa,
          rating,
          tags: selectedTags,
          body,
          batch: batch || undefined,
          turnstileToken,
          website,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const parsed = errorSchema.safeParse(payload);
        setError(parsed.success ? parsed.data.error : "Could not save your review. Try again.");
        if (parsed.success && parsed.data.matches) {
          setMatches(parsed.data.matches);
          setMatchCode(parsed.data.code === "duplicate" || parsed.data.code === "near_duplicate" ? parsed.data.code : null);
        }
        return;
      }
      const result = responseSchema.safeParse(payload);
      if (!result.success) {
        setError("Your review may have been saved, but we could not confirm its private delete token. Please contact support before retrying.");
        return;
      }
      try {
        localStorage.setItem(`ppa-review-${result.data.id}`, result.data.deleteToken);
      } catch {
        setError(`Your review was saved, but this browser could not store its delete token. Keep this token safe: ${result.data.deleteToken}`);
        return;
      }
      router.push(`/ppa/${result.data.ppaId}?review=thanks`);
    } catch {
      setError("Could not save your review. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <p className="text-sm font-bold uppercase tracking-[0.1em] text-primary">Share an experience</p>
      <h1 className="mt-2 text-3xl font-bold">Review a PPA</h1>
      <p className="mt-3 text-muted">Choose the location and PPA here. If it is missing, add it without leaving this page.</p>

      {!choice ? (
        <section className="mt-6 rounded-card border border-border bg-surface p-5 sm:p-7" aria-label="Choose a PPA">
          <h2 className="mb-5 text-xl font-bold">1. Choose your PPA</h2>
          <PpaPicker onContinue={(nextChoice) => { setChoice(nextChoice); setMatches([]); setMatchCode(null); }} continueLabel="Continue to review" />
        </section>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-6 rounded-card border border-border bg-surface p-5 sm:p-7">
          <section className="rounded-[10px] border border-primary/30 bg-[#EEF5F1] p-4" aria-label="Selected PPA">
            <p className="text-sm font-bold uppercase tracking-wide text-primary">Reviewing</p>
            <p className="mt-1 font-bold">{ppaName}</p>
            <p className="mt-1 text-sm text-muted">{choice.kind === "existing" ? [choice.ppa.lga, choice.ppa.state].filter(Boolean).join(", ") : [choice.lga, choice.state].filter(Boolean).join(", ")}</p>
            {!initialPpa ? <button type="button" onClick={() => { setChoice(null); setMatches([]); setConfirmNewPpa(false); }} className="mt-2 inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">Change PPA</button> : null}
          </section>

          {matches.length > 0 ? (
            <section className="rounded-[10px] border border-accent bg-[#FFF8E6] p-4" aria-label="Similar PPAs">
              <p className="font-bold">Did you mean one of these?</p>
              <ul className="mt-2 space-y-2">
                {matchCode === "duplicate" ? <p className="mt-1 text-sm text-muted">This PPA is already listed. Select it below to continue.</p> : null}
                {matches.map((match) => (
                  <li key={match.id}>
                      <button type="button" onClick={() => { setChoice({ kind: "existing", ppa: match }); setMatches([]); setMatchCode(null); setConfirmNewPpa(false); setError(""); }} className="min-h-11 text-left font-bold text-primary underline underline-offset-4">
                      {match.name} — {[match.lga, match.state].filter(Boolean).join(", ")}
                    </button>
                  </li>
                ))}
              </ul>
              {choice.kind === "new" && matchCode === "near_duplicate" ? (
                <label className="mt-4 flex min-h-11 items-start gap-3">
                  <input type="checkbox" checked={confirmNewPpa} onChange={(event) => setConfirmNewPpa(event.target.checked)} className="mt-1 size-5 accent-[#0B5D3B]" />
                  <span className="font-bold">I confirm this is a different PPA and want to add it anyway.</span>
                </label>
              ) : null}
            </section>
          ) : null}

          <fieldset>
            <legend className="mb-2 font-bold">Rating</legend>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <button key={value} type="button" aria-label={`${value} out of 5`} aria-pressed={rating === value} onClick={() => setRating(value)} className={`size-12 rounded-[10px] border text-lg font-bold ${rating >= value ? "border-accent bg-accent text-ink" : "border-border bg-surface"}`}>★</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 font-bold">Tags</legend>
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => {
                const selected = selectedTags.includes(tag);
                return <button key={tag} type="button" aria-pressed={selected} onClick={() => setSelectedTags(selected ? selectedTags.filter((item) => item !== tag) : [...selectedTags, tag])} className={`min-h-11 rounded-full border px-3 text-sm font-bold ${selected ? "border-primary bg-[#EEF5F1] text-primary" : "border-border bg-surface"}`}>{tag}</button>;
              })}
            </div>
          </fieldset>
          <div>
            <label htmlFor="share-review-body" className="mb-2 block font-bold">What happened?</label>
            <textarea id="share-review-body" value={body} onChange={(event) => setBody(event.target.value)} rows={5} required minLength={50} maxLength={1200} placeholder="Stick to what happened, e.g. what you were asked to do." className="w-full rounded-[10px] border border-border bg-surface px-4 py-3" />
            <p className="mt-2 text-sm text-muted">50–1,200 characters. Keep it factual and useful.</p>
          </div>
          <div>
            <label htmlFor="share-review-batch" className="mb-2 block font-bold">Batch <span className="font-normal text-muted">(optional)</span></label>
            <input id="share-review-batch" value={batch} onChange={(event) => setBatch(event.target.value.toUpperCase())} pattern="[0-9]{4}[A-C]" placeholder="2026B" className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4" />
          </div>
          <div className="hidden" aria-hidden="true"><label htmlFor="share-review-website">Website</label><input id="share-review-website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
          <TurnstileWidget onToken={setTurnstileToken} />
          {error ? <InlineError id="share-review-error">{error}</InlineError> : null}
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Submit review"}</Button>
        </form>
      )}
    </div>
  );
}
