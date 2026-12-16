import "server-only";

const BLOCKED_WORDS = ["idiot", "stupid", "useless fool"];

export function validatePublicText(body: string) {
  const trimmed = body.trim();
  if (trimmed.length < 50) return "Write at least 50 characters so the experience is useful.";
  if (trimmed.length > 1200) return "Keep the text under 1,200 characters.";
  if (/(https?:\/\/|www\.)/i.test(trimmed)) return "Do not add links. Keep this about the PPA experience.";
  const lowered = trimmed.toLowerCase();
  if (BLOCKED_WORDS.some((word) => lowered.includes(word))) return "Remove insulting language and describe what happened.";
  const sentenceCount = trimmed.split(/[.!?]+/).filter((part) => part.trim().length > 0).length;
  if (sentenceCount > 3) return "Keep the review to 1–3 sentences.";
  return null;
}