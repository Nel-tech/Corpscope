import "server-only";

const BLOCKED_WORDS = ["idiot", "stupid", "useless fool"];
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const LINK_PATTERN = /\b(?:https?:\/\/|www\.)\S+|\b(?:[a-z0-9-]+\.)+(?:com|org|net|ng|edu|gov|info|co)(?:\/\S*)?\b/i;
const NIGERIAN_PHONE_PATTERN = /(?:^|\D)(?:\+?234[\s().-]*[789](?:[\s().-]*\d){9}|0[789](?:[\s().-]*\d){9})(?!\d)/;

function configuredBlockedNames() {
  return (process.env.PUBLIC_BLOCKED_NAMES ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
}

export function validatePublicText(
  body: string,
  options: { minLength?: number; maxLength?: number; maxSentences?: number } = {},
) {
  const trimmed = body.trim();
  if (trimmed.length < (options.minLength ?? 20)) return `Write at least ${options.minLength ?? 20} characters.`;
  if (trimmed.length > (options.maxLength ?? 1200)) return `Keep the text under ${(options.maxLength ?? 1200).toLocaleString("en-NG")} characters.`;
  if (LINK_PATTERN.test(trimmed)) return "Do not add links. Keep this about the PPA experience.";
  if (EMAIL_PATTERN.test(trimmed)) return "Remove email addresses to protect people’s privacy.";
  if (NIGERIAN_PHONE_PATTERN.test(trimmed)) return "Remove phone numbers to protect people’s privacy.";
  const lowered = trimmed.toLowerCase();
  if (BLOCKED_WORDS.some((word) => new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lowered))) {
    return "Remove insulting language and describe what happened.";
  }
  const flaggedNames = configuredBlockedNames();
  if (flaggedNames.some((name) => new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(trimmed))) {
    return "Remove a flagged name and describe the situation without identifying anyone.";
  }
  const sentenceCount = trimmed.split(/[.!?]+/).filter((part) => part.trim().length > 0).length;
  if (options.maxSentences && sentenceCount > options.maxSentences) {
    return `Keep this to ${options.maxSentences} sentences or fewer.`;
  }
  return null;
}