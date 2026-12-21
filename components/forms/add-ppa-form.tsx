"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { InlineError } from "@/components/ui/inline-error";
import { nigerianLocations } from "@/lib/locations";
import { TurnstileWidget } from "./turnstile";

const categories = ["school", "bank", "hospital", "government", "ngo", "other"] as const;

export function AddPpaForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [state, setState] = useState("");
  const [lga, setLga] = useState("");
  const [townArea, setTownArea] = useState("");
  const selectedState = nigerianLocations.find((location) => location.state === state);
  const [category, setCategory] = useState<(typeof categories)[number]>("other");
  const [website, setWebsite] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [error, setError] = useState("");
  const [matches, setMatches] = useState<Array<{ id: string; name: string; state: string; lga: string | null; similarity: number }>>([]);
  const [busy, setBusy] = useState(false);

  async function checkMatches(value = name) {
    if (value.trim().length < 3) return;
    const response = await fetch(`/api/ppas?q=${encodeURIComponent(value.trim())}`);
    const payload = await response.json();
    setMatches(response.ok ? payload.matches ?? [] : []);
  }


  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!turnstileToken) return setError("Complete the submission check first.");
    setBusy(true);
    const response = await fetch("/api/ppas", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, state, lga, townArea, category, turnstileToken, website }),
    });
    const payload = await response.json();
    setBusy(false);
    if (!response.ok) return setError(payload.error ?? "Could not add the PPA.");
    router.push(`/ppa/${payload.ppa.id}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label htmlFor="ppa-name" className="mb-2 block font-bold">PPA name</label>
        <input id="ppa-name" value={name} onChange={(event) => setName(event.target.value)} onBlur={() => checkMatches()} className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4" placeholder="Full name of the organisation or office" required minLength={3} maxLength={160} />
        {matches.length > 0 ? (
          <div className="mt-3 rounded-[10px] border border-accent bg-[#FFF8E6] p-4" aria-live="polite">
            <p className="font-bold">Did you mean?</p>
            <ul className="mt-2 space-y-2">
              {matches.map((match) => <li key={match.id}><a className="inline-flex min-h-11 items-center text-primary underline" href={`/ppa/${match.id}`}>{match.name} — {[match.lga, match.state].filter(Boolean).join(", ")}</a></li>)}
            </ul>
          </div>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="ppa-state" className="mb-2 block font-bold">State</label>
          <select
            id="ppa-state"
            value={state}
            onChange={(event) => {
              setState(event.target.value);
              setLga("");
            }}
            className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4"
            required
          >
            <option value="" disabled>Select a state</option>
            {nigerianLocations.map((location) => <option key={location.state} value={location.state}>{location.state}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ppa-lga" className="mb-2 block font-bold">LGA</label>
          <select
            id="ppa-lga"
            value={lga}
            onChange={(event) => setLga(event.target.value)}
            className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4 disabled:cursor-not-allowed disabled:bg-canvas"
            disabled={!selectedState}
          >
            <option value="">I’m not sure of the LGA</option>
            {selectedState?.lgas.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="ppa-town-area" className="mb-2 block font-bold">Town or area <span className="font-normal text-muted">(optional)</span></label>
        <input id="ppa-town-area" value={townArea} onChange={(event) => setTownArea(event.target.value)} maxLength={120} className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4" placeholder="For example, Garki or Wuse" />
      </div>
      <fieldset>
        <legend className="mb-2 font-bold">Category</legend>
        <div className="flex flex-wrap gap-2">{categories.map((item) => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)} className={`min-h-11 rounded-full border px-3 text-sm font-bold ${category === item ? "border-primary bg-[#EEF5F1] text-primary" : "border-border bg-surface"}`}>{item}</button>)}</div>
      </fieldset>
      <div className="hidden" aria-hidden="true"><label htmlFor="website">Website</label><input id="website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
      <TurnstileWidget onToken={setTurnstileToken} />
      {error ? <InlineError id="add-ppa-error">{error}</InlineError> : null}
      <Button type="submit" disabled={busy}>{busy ? "Adding..." : "Add PPA"}</Button>
    </form>
  );
}