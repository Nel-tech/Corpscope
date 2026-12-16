import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { nigerianLocations } from "@/lib/locations";
import { toRouteSlug } from "../route-validation";

export default function StatesPage() {
  return (
    <div className="container-shell py-12">
      <p className="mb-2 text-sm font-bold uppercase tracking-[0.1em] text-primary">Browse PPAs</p>
      <h1 className="text-3xl font-bold sm:text-4xl">Choose a state</h1>
      <p className="mt-3 max-w-2xl text-muted">Start with a state, then choose an LGA to see places of primary assignment.</p>
      <div className="mt-7">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {nigerianLocations.map(({ state }) => (
              <li key={state}>
                <Link href={`/states/${toRouteSlug(state)}`} className="flex min-h-14 items-center justify-between rounded-card border border-border bg-surface px-5 font-bold hover:border-primary hover:text-primary">
                  {state}<ArrowRight aria-hidden="true" size={18} />
                </Link>
              </li>
            ))}
        </ul>
      </div>
    </div>
  );
}
