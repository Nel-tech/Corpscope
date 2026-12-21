import { afterEach, describe, expect, it } from "vitest";
import { validatePublicText } from "@/lib/server/content";

const clearBlockedNames = process.env.PUBLIC_BLOCKED_NAMES;
const safeText = "The office assigned filing work each morning, and the staff explained the daily process clearly.";

afterEach(() => {
  if (clearBlockedNames === undefined) delete process.env.PUBLIC_BLOCKED_NAMES;
  else process.env.PUBLIC_BLOCKED_NAMES = clearBlockedNames;
});

describe("public content filter", () => {
  it("accepts plain experience text", () => {
    expect(validatePublicText(safeText, { minLength: 20 })).toBeNull();
  });

  it.each([
    ["links", "More details are at https://example.com/ppa"],
    ["emails", "Contact me at corps.member@example.com for more details"],
    ["Nigerian phone numbers", "Call me on 08012345678 for more details"],
    ["blocked words", "The people were stupid and refused to explain the process."],
  ])("rejects %s", (_label, text) => {
    expect(validatePublicText(text, { minLength: 20 })).not.toBeNull();
  });

  it("rejects configured flagged names", () => {
    process.env.PUBLIC_BLOCKED_NAMES = "A Person";
    expect(validatePublicText("A Person handled the work at this office.", { minLength: 20 })).toContain("flagged name");
  });

  it("applies the review sentence limit only when requested", () => {
    const text = "The office assigned work. Staff explained it. The team was helpful. I learned a lot.";
    expect(validatePublicText(text, { minLength: 20, maxSentences: 3 })).toContain("3 sentences");
  });
});
