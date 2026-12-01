export const REDIRECTED_POST_SLUGS = ['jjh-digital'] as const;

const redirectedSlugSet = new Set<string>(REDIRECTED_POST_SLUGS);

export function isRedirectedPostSlug(slug: string | undefined | null): boolean {
  return Boolean(slug && redirectedSlugSet.has(slug));
}

export type RelatedPostCandidate = {
  _id: string;
  title: string;
  slug: { current: string };
  publishedAt?: string;
  tagIds?: Array<string | null> | null;
};

/**
 * Pick up to `limit` related posts for a post page.
 * Excludes the current post and any redirected slug, prioritizes posts that
 * share the most tags with the current post, and breaks ties by newest date.
 */
export function selectRelatedPosts<T extends RelatedPostCandidate>(
  currentSlug: string,
  currentTagIds: readonly string[],
  candidates: readonly T[],
  limit = 3,
): T[] {
  const activeTags = new Set(currentTagIds.filter(Boolean));

  return candidates
    .filter((post) => {
      const slug = post.slug?.current;
      return Boolean(slug) && slug !== currentSlug && !isRedirectedPostSlug(slug);
    })
    .map((post) => {
      let sharedTags = 0;
      if (activeTags.size > 0 && Array.isArray(post.tagIds)) {
        const seen = new Set<string>();
        for (const tagId of post.tagIds) {
          if (tagId && activeTags.has(tagId) && !seen.has(tagId)) {
            seen.add(tagId);
            sharedTags += 1;
          }
        }
      }
      const publishedMs = post.publishedAt ? Date.parse(post.publishedAt) || 0 : 0;
      return { post, sharedTags, publishedMs };
    })
    .sort((a, b) => {
      if (b.sharedTags !== a.sharedTags) return b.sharedTags - a.sharedTags;
      return b.publishedMs - a.publishedMs;
    })
    .slice(0, limit)
    .map((entry) => entry.post);
}
