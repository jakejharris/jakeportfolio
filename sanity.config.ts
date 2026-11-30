import { defineConfig } from 'sanity'
import { structureTool } from 'sanity/structure'
import { visionTool } from '@sanity/vision'
import { schemaTypes } from './sanity-schemas'
import { structure } from './sanity-structure'

export default defineConfig({
  name: 'default',
  title: 'jakejh.com',
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID!,
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || 'production',
  basePath: '/studio',
  plugins: [
    structureTool({ structure }),
    visionTool(),
  ],
  schema: {
    types: schemaTypes,
  },
  // Paid-plan features this one-editor site doesn't use: hide their menus and buttons.
  releases: { enabled: false },
  scheduledDrafts: { enabled: false },
  scheduledPublishing: { enabled: false },
  tasks: { enabled: false },
  document: {
    comments: { enabled: false },
    // "Open preview" in a document's menu: the page on this site, or the
    // passcode drafts page for unpublished changes (no URL opens a draft).
    productionUrl: async (prev, { document }) => {
      const slug = (document.slug as { current?: string } | undefined)?.current
      if (!slug) return prev
      const origin = typeof window === 'undefined' ? 'https://jakejh.com' : window.location.origin
      if (document._type === 'post') {
        return document._id.startsWith('drafts.') ? `${origin}/drafts/` : `${origin}/posts/${slug}/`
      }
      if (document._type === 'tag') return `${origin}/tags/${slug}/`
      return prev
    },
  },
})
