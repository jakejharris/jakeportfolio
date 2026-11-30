// Search text limits for posts, shared by the form counters, the warnings, the list rows
// and the Needs Attention list, so they all flag the same posts.

export const META_TITLE_MAX = 60
export const META_DESCRIPTION_MAX = 160
export const EXCERPT_MAX = 300

type Text = string | null | undefined

const filled = (text: Text): text is string => typeof text === 'string' && text.length > 0

/** Characters as a reader counts them (an emoji is one). */
export const charCount = (text: Text): number => (filled(text) ? Array.from(text).length : 0)

const over = (count: number, max: number) => `${count} characters, ${count - max} over ${max}`

/** Warning for a field with a soft limit; true when it fits or is empty. */
export function overLimitMessage(text: Text, max: number): string | true {
  const count = charCount(text)
  return count > max ? `${over(count, max)}. Search engines may cut it off.` : true
}

/** An empty meta description falls back to the excerpt, so a long excerpt is the problem. */
export function metaDescriptionMessage(description: Text, excerpt: Text): string | true {
  if (filled(description)) return overLimitMessage(description, META_DESCRIPTION_MAX)
  const count = charCount(excerpt)
  return count > META_DESCRIPTION_MAX
    ? `Empty, so search uses the excerpt: ${over(count, META_DESCRIPTION_MAX)}. Write a shorter description here.`
    : true
}

export interface CountNote {
  text: string
  over: boolean
}

/** The line under a counted field: "143 / 160", "388 / 160 · 228 over", or what an empty field falls back to. */
export function countNote(text: Text, max: number, fallback?: { label: string; text: Text }): CountNote {
  const count = charCount(text)
  if (count > 0 || !fallback) {
    return count > max
      ? { text: `${count} / ${max} · ${count - max} over`, over: true }
      : { text: `${count} / ${max}`, over: false }
  }
  const fallbackCount = charCount(fallback.text)
  if (fallbackCount === 0) return { text: `Empty: search will use the ${fallback.label}`, over: false }
  const isOver = fallbackCount > max
  return {
    text: `Empty: search uses the ${fallback.label} (${fallbackCount} characters${isOver ? `, ${fallbackCount - max} over` : ''})`,
    over: isOver,
  }
}

export interface PostSeoText {
  metaTitle?: Text
  metaDescription?: Text
  excerpt?: Text
}

/** True when search would show a title or description past its limit. */
export function seoTooLong({ metaTitle, metaDescription, excerpt }: PostSeoText): boolean {
  if (charCount(metaTitle) > META_TITLE_MAX) return true
  const description = filled(metaDescription) ? metaDescription : excerpt
  return charCount(description) > META_DESCRIPTION_MAX
}

/** GROQ twin of seoTooLong, plus untagged posts. */
export const NEEDS_ATTENTION_FILTER = `_type == "post" && (
  length(seo.metaTitle) > ${META_TITLE_MAX} ||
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
