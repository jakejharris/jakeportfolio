import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isRedirectedPostSlug,
  selectRelatedPosts,
  type RelatedPostCandidate,
} from './related-posts';

const makePost = (
  slug: string,
  publishedAt: string,
  tagIds: string[] = [],
): RelatedPostCandidate => ({
  _id: `id-${slug}`,
  title: slug,
  slug: { current: slug },
  publishedAt,
  tagIds,
});

test('isRedirectedPostSlug identifies redirected slugs', () => {
  assert.equal(isRedirectedPostSlug('jjh-digital'), true);
  assert.equal(isRedirectedPostSlug('evolution-of-web-presence-jakejh-and-jjhdigital'), false);
  assert.equal(isRedirectedPostSlug(undefined), false);
});

test('selectRelatedPosts prioritizes shared tags, falls back to recency, and excludes current and redirected slugs', () => {
  const candidates: RelatedPostCandidate[] = [
    makePost('current-post', '2026-10-01T00:00:00Z', ['ai', 'systems']),
    makePost('jjh-digital', '2026-11-01T00:00:00Z', ['ai', 'systems']),
    makePost('newest-unrelated', '2026-09-20T00:00:00Z', ['other']),
    makePost('one-shared-older', '2026-01-01T00:00:00Z', ['ai']),
    makePost('two-shared-oldest', '2025-05-01T00:00:00Z', ['ai', 'systems']),
    makePost('older-unrelated', '2025-01-01T00:00:00Z', []),
  ];

  const related = selectRelatedPosts('current-post', ['ai', 'systems'], candidates, 3);
  assert.deepEqual(
    related.map((p) => p.slug.current),
    ['two-shared-oldest', 'one-shared-older', 'newest-unrelated'],
  );
});

test('selectRelatedPosts falls back to recent posts when current post has no tags', () => {
  const candidates: RelatedPostCandidate[] = [
    makePost('a', '2025-01-01T00:00:00Z'),
    makePost('b', '2026-03-01T00:00:00Z'),
    makePost('c', '2026-02-01T00:00:00Z'),
    makePost('d', '2026-04-01T00:00:00Z'),
  ];

  const related = selectRelatedPosts('d', [], candidates, 3);
  assert.deepEqual(
    related.map((p) => p.slug.current),
    ['b', 'c', 'a'],
  );
});
