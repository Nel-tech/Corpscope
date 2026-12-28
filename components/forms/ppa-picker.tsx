"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { nigerianLocations } from "@/lib/locations";
import { Button } from "@/components/ui/button";

const ppaSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  state: z.string(),
  lga: z.string().nullable(),
  category: z.enum(["school", "bank", "hospital", "government", "ngo", "other"]),
  town_area: z.string().nullable().optional(),
});
const matchesSchema = z.object({ matches: z.array(ppaSchema) });

export type PpaOption = z.infer<typeof ppaSchema>;
export type PpaChoice =
  | { kind: "existing"; ppa: PpaOption }
  | { kind: "new"; name: string; state: string; lga: string | null; category: PpaOption["category"]; townArea: string };

export function PpaPicker({
  initialPpa,
  onContinue,
  continueLabel = "Continue",
}: {
  initialPpa?: PpaOption;
  onContinue: (choice: PpaChoice) => void;
  continueLabel?: string;
}) {
  const [state, setState] = useState(initialPpa?.state ?? "");
  const [lga, setLga] = useState(initialPpa?.lga ?? "");
  const [name, setName] = useState(initialPpa?.name ?? "");
  const [matches, setMatches] = useState<PpaOption[]>([]);
  const [selected, setSelected] = useState<PpaOption | null>(initialPpa ?? null);
  const [expanded, setExpanded] = useState(false);
  const [category, setCategory] = useState<PpaOption["category"]>("other");
  const [townArea, setTownArea] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const stateLocation = nigerianLocations.find((item) => item.state === state);

  useEffect(() => {
    const query = name.trim();
    setError("");
    if (!state || query.length < 2 || selected?.name === query) {
      setMatches([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ q: query, state });
        if (lga) params.set("lga", lga);
        const response = await fetch(`/api/ppas?${params}`, { signal: controller.signal });
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const message = z.object({ error: z.string() }).safeParse(payload);
          throw new Error(message.success ? message.data.error : "Could not check for matching PPAs.");
        }
        const parsed = matchesSchema.safeParse(payload);
        if (!parsed.success) throw new Error("Could not read matching PPA results.");
        setMatches(parsed.data.matches);
      } catch (failure) {
        if (failure instanceof DOMException && failure.name === "AbortError") return;
        setMatches([]);
        setError(failure instanceof Error ? failure.message : "Could not check for matching PPAs.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [lga, name, selected, state]);

  function chooseState(value: string) {
    setState(value);
    setLga("");
    setName("");
    setSelected(null);
    setMatches([]);
    setExpanded(false);
  }

  function continueWithNew() {
    if (!state || name.trim().length < 3) {
      setError("Choose a state and enter a PPA name first.");
      return;
    }
    onContinue({ kind: "new", name: name.trim(), state, lga: lga || null, category, townArea: townArea.trim() });
  }

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="share-state" className="mb-2 block font-bold">State</label>
        <select id="share-state" value={state} onChange={(event) => chooseState(event.target.value)} required className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4">
          <option value="" disabled>Select a state</option>
          {nigerianLocations.map((location) => <option key={location.state} value={location.state}>{location.state}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="share-lga" className="mb-2 block font-bold">LGA <span className="font-normal text-muted">(optional)</span></label>
        <select id="share-lga" value={lga} onChange={(event) => { setLga(event.target.value); setSelected(null); setMatches([]); setExpanded(false); }} disabled={!stateLocation} className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4 disabled:bg-canvas">
          <option value="">I&apos;m not sure</option>
          {stateLocation?.lgas.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="share-ppa-name" className="mb-2 block font-bold">PPA name</label>
        <input
          id="share-ppa-name"
          value={name}
          onChange={(event) => { setName(event.target.value); setSelected(null); setExpanded(false); }}
          autoComplete="off"
          aria-autocomplete="list"
          aria-controls="share-ppa-suggestions"
          aria-expanded={matches.length > 0}
          disabled={!state}
          required
          minLength={3}
          maxLength={160}
          placeholder={state ? "Start typing the organisation name" : "Choose a state first"}
          className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4 disabled:bg-canvas"
        />
        {loading ? <p className="mt-2 text-sm text-muted" role="status">Checking PPAs in {state}{lga ? `, ${lga}` : ""}…</p> : null}
        {matches.length > 0 ? (
          <div className="mt-3 rounded-[10px] border border-border bg-surface p-3">
            <p className="font-bold">Did you mean…?</p>
            <ul id="share-ppa-suggestions" className="mt-2 space-y-2">
              {matches.map((match) => (
                <li key={match.id}>
                  <button
                    type="button"
                    onClick={() => { setSelected(match); setName(match.name); setExpanded(false); }}
                    className={`min-h-12 w-full rounded-[8px] px-3 py-2 text-left hover:bg-canvas ${selected?.id === match.id ? "bg-[#EEF5F1]" : ""}`}
                  >
                    <span className="block font-bold">{match.name}</span>
                    <span className="block text-sm text-muted">{[match.lga, match.state].filter(Boolean).join(", ")}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {error ? <p role="alert" className="mt-2 text-sm font-bold text-danger">{error}</p> : null}
        {state && name.trim().length >= 3 && !loading && !error && !selected ? (
          <button type="button" onClick={() => { setSelected(null); setExpanded(true); }} className="mt-3 inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">
            Can&apos;t find it? Add it here.
          </button>
        ) : null}
      </div>
      {selected ? (
        <div className="rounded-[10px] border border-primary/30 bg-[#EEF5F1] p-4">
          <p className="font-bold">{selected.name}</p>
          <p className="mt-1 text-sm text-muted">{[selected.lga, selected.state].filter(Boolean).join(", ")}</p>
          <Button type="button" className="mt-3" onClick={() => onContinue({ kind: "existing", ppa: selected })}>{continueLabel}</Button>
        </div>
      ) : null}
      {expanded ? (
        <div className="space-y-4 rounded-card border border-border bg-canvas p-4">
          <p className="font-bold">Add this PPA</p>
          <p className="text-sm text-muted">{name.trim()} · {[lga, state].filter(Boolean).join(", ")}</p>
          <div>
            <label htmlFor="share-new-ppa-category" className="mb-2 block font-bold">Category</label>
            <select id="share-new-ppa-category" value={category} onChange={(event) => setCategory(event.target.value as PpaOption["category"])} className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4">
              {(["school", "bank", "hospital", "government", "ngo", "other"] as const).map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="share-new-ppa-town" className="mb-2 block font-bold">Town or area <span className="font-normal text-muted">(optional)</span></label>
            <input id="share-new-ppa-town" value={townArea} onChange={(event) => setTownArea(event.target.value)} maxLength={120} placeholder="For example, Garki or Wuse" className="min-h-12 w-full rounded-[10px] border border-border bg-surface px-4" />
          </div>
          <Button type="button" onClick={continueWithNew}>{continueLabel}</Button>
        </div>
      ) : null}
    </div>
  );
}
