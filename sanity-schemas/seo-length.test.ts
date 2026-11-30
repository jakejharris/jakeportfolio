import assert from 'node:assert/strict';
import test from 'node:test';
import {
  charCount,
  countNote,
  metaDescriptionMessage,
  metaTitleMessage,
  overLimitMessage,
  postSubtitle,
  seoTooLong,
  seoWarnings,
  utf16Length,
} from './seo-length';

const text = (n: number) => 'x'.repeat(n);

test('counts what a reader sees, so an emoji is one character', () => {
  assert.equal(charCount('café 👋'), 6);
  assert.equal(charCount(undefined), 0);
});

test('the excerpt counter counts like its hard limit, so an emoji is two', () => {
  const emoji = '👋'.repeat(151);
  assert.equal(utf16Length(emoji), 302);
  assert.deepEqual(countNote(emoji, 300, undefined, utf16Length), { text: '302 / 300 · 2 over', over: true });
});

test('the counter states the count and how far over the limit it is', () => {
  assert.deepEqual(countNote(text(143), 160), { text: '143 / 160', over: false });
  assert.deepEqual(countNote(text(160), 160), { text: '160 / 160', over: false });
  assert.deepEqual(countNote(text(388), 160), { text: '388 / 160 · 228 over', over: true });
  assert.deepEqual(countNote('', 300), { text: '0 / 300', over: false });
});

test('an empty field counts the text search uses instead', () => {
  assert.deepEqual(countNote(undefined, 160, { label: 'Excerpt', text: text(155) }), {
    text: 'Excerpt: 155 / 160',
    over: false,
  });
  assert.deepEqual(countNote('', 160, { label: 'Excerpt', text: text(174) }), {
    text: 'Excerpt: 174 / 160 · 14 over',
    over: true,
  });
  assert.deepEqual(countNote(undefined, 60, { label: 'Post title', text: '' }), {
    text: 'Post title: 0 / 60',
    over: false,
  });
});

test('warnings give the count, and pass text that fits', () => {
  assert.equal(overLimitMessage(text(388), 160), '388 characters, 228 over 160. Search engines may cut it off.');
  assert.equal(overLimitMessage(text(60), 60), true);
  assert.equal(overLimitMessage(undefined, 60), true);
});

test('an empty meta field is flagged only when the text it falls back to is too long', () => {
  assert.equal(metaDescriptionMessage(undefined, text(137)), true);
  assert.match(String(metaDescriptionMessage('', text(180))), /^Empty, so search uses the excerpt: 180 characters, 20 over 160/);
  assert.equal(metaDescriptionMessage(text(150), text(400)), true);
  assert.equal(metaTitleMessage(undefined, text(60)), true);
  assert.match(String(metaTitleMessage('', text(65))), /^Empty, so search uses the post title: 65 characters, 5 over 60/);
  assert.equal(metaTitleMessage(text(40), text(90)), true);
});

test('SEO warnings land on the field, even when the SEO object is missing', () => {
  assert.deepEqual(seoWarnings(undefined, { title: text(20), excerpt: text(161) }), [
    {
      message: 'Empty, so search uses the excerpt: 161 characters, 1 over 160. Write a shorter description here.',
      paths: [['metaDescription']],
    },
  ]);
  const both = seoWarnings({ metaTitle: text(76), metaDescription: text(174) }, { title: 'x', excerpt: 'y' });
  assert.ok(Array.isArray(both));
  assert.deepEqual(both.map((warning) => warning.paths), [[['metaTitle']], [['metaDescription']]]);
  assert.equal(seoWarnings({}, { title: text(60), excerpt: text(160) }), true);
  assert.equal(seoWarnings(null, null), true);
});

test('SEO is too long when the title or the description search shows is over', () => {
  assert.equal(seoTooLong({ metaTitle: text(61) }), true);
  assert.equal(seoTooLong({ metaTitle: text(27), metaDescription: text(388) }), true);
  assert.equal(seoTooLong({ excerpt: text(180) }), true);
  assert.equal(seoTooLong({ title: text(65) }), true);
  assert.equal(seoTooLong({ title: text(65), metaTitle: text(40) }), false);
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
