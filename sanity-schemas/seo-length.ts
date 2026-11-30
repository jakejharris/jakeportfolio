// Search text limits for posts, shared by the form counters, the warnings, the list rows
// and the Needs Attention list, so they all flag the same posts.

export const META_TITLE_MAX = 60
export const META_DESCRIPTION_MAX = 160
export const EXCERPT_MAX = 300

type Text = string | null | undefined

const filled = (text: Text): text is string => typeof text === 'string' && text.length > 0

/** Characters as a reader counts them (an emoji is one), the same as GROQ's length(). */
export const charCount = (text: Text): number => (filled(text) ? Array.from(text).length : 0)

/** UTF-16 units, as Sanity's own Rule.max counts them (an emoji is two). */
export const utf16Length = (text: Text): number => (filled(text) ? text.length : 0)

const over = (count: number, max: number) => `${count} characters, ${count - max} over ${max}`

/** Warning for a field with a soft limit; true when it fits or is empty. */
export function overLimitMessage(text: Text, max: number): string | true {
  const count = charCount(text)
  return count > max ? `${over(count, max)}. Search engines may cut it off.` : true
}

/** An empty meta field falls back to other text, so a long fallback is the problem. */
function withFallback(text: Text, fallback: Text, max: number, label: string, field: string): string | true {
  if (filled(text)) return overLimitMessage(text, max)
  const count = charCount(fallback)
  return count > max ? `Empty, so search uses the ${label}: ${over(count, max)}. Write a shorter ${field} here.` : true
}

export const metaTitleMessage = (metaTitle: Text, title: Text) =>
  withFallback(metaTitle, title, META_TITLE_MAX, 'post title', 'meta title')

export const metaDescriptionMessage = (description: Text, excerpt: Text) =>
  withFallback(description, excerpt, META_DESCRIPTION_MAX, 'excerpt', 'description')

/**
 * Warnings for the SEO object, placed on its fields. They live on the object because
 * Sanity skips a field's rules when the object around it is missing, and the fallback
 * warnings matter most then.
 */
export function seoWarnings(
  seo: { metaTitle?: Text; metaDescription?: Text } | null | undefined,
  post: { title?: Text; excerpt?: Text } | null | undefined,
): true | { message: string; paths: string[][] }[] {
  const warnings: { message: string; paths: string[][] }[] = []
  const title = metaTitleMessage(seo?.metaTitle, post?.title)
  if (title !== true) warnings.push({ message: title, paths: [['metaTitle']] })
  const description = metaDescriptionMessage(seo?.metaDescription, post?.excerpt)
  if (description !== true) warnings.push({ message: description, paths: [['metaDescription']] })
  return warnings.length ? warnings : true
}

export interface CountNote {
  text: string
  over: boolean
}

/**
 * The line under a counted field: "143 / 160" or "388 / 160 · 228 over". An empty field
 * with a fallback counts the text search uses instead: "Excerpt: 155 / 160".
 */
export function countNote(
  text: Text,
  max: number,
  fallback?: { label: string; text: Text },
  count: (text: Text) => number = charCount,
): CountNote {
  const own = count(text)
  const useFallback = own === 0 && fallback !== undefined
  const n = useFallback ? count(fallback.text) : own
  const label = useFallback ? `${fallback.label}: ` : ''
  return n > max
    ? { text: `${label}${n} / ${max} · ${n - max} over`, over: true }
    : { text: `${label}${n} / ${max}`, over: false }
}

export interface PostSeoText {
  title?: Text
  metaTitle?: Text
  metaDescription?: Text
  excerpt?: Text
}

/** True when search would show a title or description past its limit. */
export function seoTooLong({ title, metaTitle, metaDescription, excerpt }: PostSeoText): boolean {
  return (
    metaTitleMessage(metaTitle, title) !== true || metaDescriptionMessage(metaDescription, excerpt) !== true
  )
}

/** GROQ twin of seoTooLong, plus untagged posts. */
export const NEEDS_ATTENTION_FILTER = `_type == "post" && (
  length(seo.metaTitle) > ${META_TITLE_MAX} ||
  ((!defined(seo.metaTitle) || seo.metaTitle == "") && length(title) > ${META_TITLE_MAX}) ||
  length(seo.metaDescription) > ${META_DESCRIPTION_MAX} ||
  ((!defined(seo.metaDescription) || seo.metaDescription == "") && length(excerpt) > ${META_DESCRIPTION_MAX}) ||
  !defined(tags) || count(tags) == 0
)`

export interface PostRow extends PostSeoText {
  featured?: boolean | null
  publishedAt?: Text
  tag0?: Text
  tag1?: Text
  tagCount?: number | null
}

/**
 * List row subtitle: "Pinned · Feb 20, 2026 · SEO too long · AI, Career".
 * Tags come last because a narrow pane cuts the end of the line.
 */
export function postSubtitle(row: PostRow, timeZone?: string): string {
  const parts: string[] = []
  if (row.featured) parts.push('Pinned')
  parts.push(
    filled(row.publishedAt)
      ? new Date(row.publishedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone })
      : 'No date',
  )
  if (seoTooLong(row)) parts.push('SEO too long')
  const tags = [row.tag0, row.tag1].filter(filled)
  const more = (row.tagCount ?? 0) - tags.length
  parts.push(tags.length ? tags.join(', ') + (more > 0 ? ` +${more}` : '') : 'No tags')
  return parts.join(' · ')
}
