import { z } from "zod";
import locationData from "@/data/ng-locations.json";

const locationSchema = z.array(z.object({
  state: z.string().trim().min(1),
  alias: z.string().trim().min(1),
  lgas: z.array(z.string().trim().min(1)).min(1),
}).strict()).min(1);

export const nigerianLocations = locationSchema.parse(locationData)
  .sort((left, right) => left.state.localeCompare(right.state, "en"));

export function findStateLocation(state: string) {
  const normalizedState = state.trim().toLocaleLowerCase("en");
  return nigerianLocations.find((location) => location.state.toLocaleLowerCase("en") === normalizedState);
}

export function findLgaLocation(state: string, lga: string) {
  const stateLocation = findStateLocation(state);
  const normalizedLga = lga.trim().toLocaleLowerCase("en");
  const canonicalLga = stateLocation?.lgas.find((item) => item.toLocaleLowerCase("en") === normalizedLga);
  return stateLocation && canonicalLga ? { state: stateLocation.state, lga: canonicalLga } : undefined;
}
