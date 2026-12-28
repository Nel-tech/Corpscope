export function getFeedEmptyState(hasActiveFilters: boolean) {
  return hasActiveFilters
    ? {
        title: "No experiences match these filters",
        description: "Clear the filters to see the latest posts, or share what happened at your PPA.",
        actionLabel: "Share your experience",
      }
    : {
        title: "No posts yet. Be the first to share your PPA experience.",
        description: "Share what happened at your place of primary assignment.",
        actionLabel: "Share your experience",
      };
}
