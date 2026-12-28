"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/ui/inline-error";
import { PpaPicker, type PpaChoice } from "@/components/forms/ppa-picker";
import { TurnstileWidget } from "./turnstile";

const addedPpaSchema = z.object({ ppa: z.object({ id: z.string().uuid() }) });

export function AddPpaForm() {
  const router = useRouter();
  const [choice, setChoice] = useState<PpaChoice | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice || choice.kind !== "new") return;
    setError("");
    if (!turnstileToken) return setError("Complete the submission check first.");
    setBusy(true);
    try {
      const response = await fetch("/api/ppas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: choice.name,
          state: choice.state,
          lga: choice.lga ?? "",
          townArea: choice.townArea,
          category: choice.category,
          turnstileToken,
          website,
        }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = z.object({ error: z.string() }).safeParse(payload);
        setError(message.success ? message.data.error : "Could not add the PPA.");
        return;
      }
      const result = addedPpaSchema.safeParse(payload);
      if (!result.success) {
        setError("The PPA was saved, but we could not open its page. Search for it from the home page.");
        return;
      }
      router.push(`/ppa/${result.data.ppa.id}`);
    } catch {
      setError("Could not add the PPA. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">Add a missing PPA</h1>
        <p className="mt-2 text-muted">Check for a similar listing first, then add its location and category.</p>
      </div>
      {!choice ? <PpaPicker onContinue={setChoice} continueLabel="Continue" /> : choice.kind === "existing" ? (
        <div className="rounded-[10px] border border-primary/30 bg-[#EEF5F1] p-4">
          <p className="font-bold">{choice.ppa.name} is already listed.</p>
          <a href={`/ppa/${choice.ppa.id}`} className="mt-3 inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">View this PPA</a>
          <button type="button" onClick={() => setChoice(null)} className="ml-4 inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">Choose another</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <div className="rounded-[10px] border border-primary/30 bg-[#EEF5F1] p-4">
            <p className="font-bold">{choice.name}</p>
            <p className="text-sm text-muted">{[choice.lga, choice.state, choice.townArea].filter(Boolean).join(", ")}</p>
            <button type="button" onClick={() => setChoice(null)} className="mt-2 inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">Change PPA details</button>
          </div>
          <div className="hidden" aria-hidden="true"><label htmlFor="add-ppa-website">Website</label><input id="add-ppa-website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
          <TurnstileWidget onToken={setTurnstileToken} />
          {error ? <InlineError id="add-ppa-error">{error}</InlineError> : null}
          <Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add PPA"}</Button>
        </form>
      )}
    </div>
  );
}
