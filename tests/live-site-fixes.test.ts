import { describe, expect, it } from "vitest";
import { getFeedEmptyState } from "@/lib/feed-empty-state";
import { nigerianLocations } from "@/lib/locations";
import { createPpaMetadata, createSiteMetadata } from "@/lib/metadata";

describe("live-site polish", () => {
  it("shows the first-share prompt only for an unfiltered empty feed", () => {
    expect(getFeedEmptyState(false)).toEqual({
      title: "No posts yet. Be the first to share your PPA experience.",
      description: "Share what happened at your place of primary assignment.",
      actionLabel: "Share your experience",
    });
    expect(getFeedEmptyState(true)).toEqual({
      title: "No experiences match these filters",
      description: "Clear the filters to see the latest posts, or share what happened at your PPA.",
      actionLabel: "Share your experience",
    });
  });

  it("sorts every state alphabetically, including Federal Capital Territory", () => {
    const states = nigerianLocations.map(({ state }) => state);
    expect(states).toContain("Federal Capital Territory");
    expect(states).toEqual([...states].sort((left, right) => left.localeCompare(right, "en")));
  });

  it("includes site-wide Open Graph and Twitter metadata and the social image", () => {
    const metadata = createSiteMetadata();
    expect(metadata.openGraph).toMatchObject({
      title: expect.any(String),
      description: expect.any(String),
      images: [expect.objectContaining({ url: "/opengraph-image", width: 1200, height: 630 })],
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: expect.any(String),
      description: expect.any(String),
      images: [expect.objectContaining({ url: "/opengraph-image", width: 1200, height: 630 })],
    });
  });

  it("includes a PPA name, state and LGA in its social metadata", () => {
    const metadata = createPpaMetadata({ name: "Sample School", state: "Lagos", lga: "Ikeja" });
    expect(metadata.title).toBe("Sample School in Lagos, Ikeja | Corpscope");
    expect(metadata.openGraph).toMatchObject({ title: metadata.title, description: expect.stringContaining("Sample School") });
    expect(metadata.twitter).toMatchObject({ title: metadata.title, card: "summary_large_image" });
  });
});
