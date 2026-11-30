import assert from 'node:assert/strict';
import test from 'node:test';
import {
  charCount,
  countNote,
  metaDescriptionMessage,
  overLimitMessage,
  postSubtitle,
  seoTooLong,
} from './seo-length';

const text = (n: number) => 'x'.repeat(n);

test('counts what a reader sees, so an emoji is one character', () => {
  assert.equal(charCount('café 👋'), 6);
  assert.equal(charCount(undefined), 0);
});

test('the counter states the count and how far over the limit it is', () => {
  assert.deepEqual(countNote(text(143), 160), { text: '143 / 160', over: false });
  assert.deepEqual(countNote(text(160), 160), { text: '160 / 160', over: false });
  assert.deepEqual(countNote(text(388), 160), { text: '388 / 160 · 228 over', over: true });
  assert.deepEqual(countNote('', 300), { text: '0 / 300', over: false });
});

test('an empty field says what search falls back to', () => {
  assert.deepEqual(countNote(undefined, 160, { label: 'excerpt', text: text(137) }), {
    text: 'Empty: search uses the excerpt (137 characters)',
    over: false,
  });
  assert.deepEqual(countNote('', 160, { label: 'excerpt', text: text(180) }), {
    text: 'Empty: search uses the excerpt (180 characters, 20 over)',
    over: true,
  });
  assert.deepEqual(countNote(undefined, 60, { label: 'post title', text: '' }), {
    text: 'Empty: search will use the post title',
    over: false,
  });
});

test('warnings give the count, and pass text that fits', () => {
  assert.equal(overLimitMessage(text(388), 160), '388 characters, 228 over 160. Search engines may cut it off.');
  assert.equal(overLimitMessage(text(60), 60), true);
  assert.equal(overLimitMessage(undefined, 60), true);
});

test('an empty meta description is flagged only when the excerpt it falls back to is too long', () => {
  assert.equal(metaDescriptionMessage(undefined, text(137)), true);
  assert.match(String(metaDescriptionMessage('', text(180))), /^Empty, so search uses the excerpt: 180 characters, 20 over 160/);
  assert.equal(metaDescriptionMessage(text(150), text(400)), true);
});

test('SEO is too long when the title or the description search shows is over', () => {
  assert.equal(seoTooLong({ metaTitle: text(61) }), true);
  assert.equal(seoTooLong({ metaTitle: text(27), metaDescription: text(388) }), true);
  assert.equal(seoTooLong({ excerpt: text(180) }), true);
  assert.equal(seoTooLong({ metaDescription: text(88), excerpt: text(180) }), false);
  assert.equal(seoTooLong({ metaTitle: text(60), metaDescription: text(160) }), false);
});

test('the row subtitle reads pinned, date, SEO state and tags, tags last', () => {
  assert.equal(
    postSubtitle(
      { featured: true, publishedAt: '2025-09-15T03:03:35Z', tag0: 'AI', tag1: 'Career', tagCount: 3, metaTitle: text(40) },
      'America/Chicago',
    ),
    'Pinned · Sep 14, 2025 · AI, Career +1',
  );
  assert.equal(
    postSubtitle({ publishedAt: '2026-02-20T06:39:09Z', tag0: 'AI', tagCount: 1, metaDescription: text(388) }, 'UTC'),
    'Feb 20, 2026 · SEO too long · AI',
  );
  assert.equal(postSubtitle({}), 'No date · No tags');
});
