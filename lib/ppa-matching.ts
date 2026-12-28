import { normalizeText } from "@/lib/server/security";

export type PpaMatchCandidate = {
  id: string;
  name: string;
  state: string;
  lga: string | null;
  category: "school" | "bank" | "hospital" | "government" | "ngo" | "other";
  town_area?: string | null;
};

function editDistance(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const current = [i];
    for (let j = 1; j <= right.length; j++) {
      current[j] = Math.min(
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1),
        current[j - 1] + 1,
        previous[j] + 1,
      );
    }
    for (let j = 0; j <= right.length; j++) previous[j] = current[j];
  }
  return previous[right.length];
}

export function findSimilarPpas(query: string, candidates: PpaMatchCandidate[]) {
  const normalizedQuery = normalizeText(query);
  return candidates
    .map((candidate) => {
      const normalizedName = normalizeText(candidate.name);
      const maxLength = Math.max(normalizedQuery.length, normalizedName.length, 1);
      return { ...candidate, similarity: 1 - editDistance(normalizedQuery, normalizedName) / maxLength };
    })
    .filter((candidate) => candidate.similarity >= 0.42)
    .sort((left, right) => right.similarity - left.similarity || left.name.localeCompare(right.name))
    .slice(0, 5);
}
