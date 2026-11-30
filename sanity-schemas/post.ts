import { LuPin } from 'react-icons/lu'
import { charCountInput } from './CharCountInput'
import {
  EXCERPT_MAX,
  META_DESCRIPTION_MAX,
  META_TITLE_MAX,
  postSubtitle,
  seoWarnings,
  utf16Length
} from './seo-length'

const post = {
  name: 'post',
  title: 'Post',
  type: 'document',
  groups: [
    { name: 'post', title: 'Post', default: true },
    { name: 'seo', title: 'SEO & Sharing' },
    { name: 'stats', title: 'Stats' }
  ],
  fields: [
    {
      name: 'title',
      title: 'Title',
      type: 'string',
      group: 'post',
      validation: (Rule: any) => Rule.required()
    },
    {
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      group: 'post',
      description: "The post's URL (/posts/<slug>/). Changing it after publishing breaks links and loses its view count.",
      options: {
        source: 'title',
        maxLength: 96
      },
      validation: (Rule: any) => Rule.required()
    },
    {
      name: 'publishedAt',
      title: 'Published At',
      type: 'datetime',
      group: 'post',
      description: 'Defaults to when the draft was created. Set it to the publish date.',
      initialValue: () => new Date().toISOString(),
      validation: (Rule: any) => Rule.required()
    },
    {
      name: 'featured',
      title: 'Pinned',
      type: 'boolean',
      group: 'post',
      description: 'Pinned posts sit above all others on the home page and tag pages.',
      initialValue: false
    },
    {
      name: 'mainImage',
      title: 'Main Image',
      type: 'image',
      group: 'post',
      description: 'Optional hero; also the share image when Share Image is empty. 1200×630 or larger.',
      options: {
        hotspot: true
      },
      fields: [
        {
          name: 'alt',
          title: 'Alternative Text',
          type: 'string',
          description: 'Not shown yet: the hero uses the post title.'
        },
        {
          name: 'caption',
          title: 'Caption',
          type: 'string',
          description: 'Not shown on the site yet.'
        }
      ]
    },
    {
      name: 'excerpt',
      title: 'Excerpt',
      type: 'text',
      group: ['post', 'seo'],
      description: 'Shown in post lists and the RSS feed; also the search description when Meta Description is empty.',
      rows: 3,
      // Count UTF-16 units, as the hard 300 limit below does.
      components: { input: charCountInput(EXCERPT_MAX, { count: utf16Length }) },
      validation: (Rule: any) => Rule.max(EXCERPT_MAX)
    },
    {
      name: 'tags',
      title: 'Tags',
      type: 'array',
      group: 'post',
      of: [{ type: 'reference', to: { type: 'tag' } }],
      validation: (Rule: any) =>
        Rule.custom((tags?: unknown[]) => (tags?.length ? true : 'Untagged posts appear on no tag page')).warning()
    },
    {
      name: 'content',
      title: 'Content',
      type: 'array',
      group: 'post',
      of: [
        {
          type: 'block',
          styles: [
            { title: 'Normal', value: 'normal' },
            { title: 'H1', value: 'h1' },
            { title: 'H2', value: 'h2' },
            { title: 'H3', value: 'h3' },
            { title: 'H4', value: 'h4' },
            { title: 'Quote', value: 'blockquote' },
            { title: 'Code Block', value: 'code' }
          ],
          marks: {
            decorators: [
              { title: 'Strong', value: 'strong' },
              { title: 'Emphasis', value: 'em' },
              { title: 'Code', value: 'code' },
              { title: 'Underline', value: 'underline' },
              { title: 'Strike', value: 'strike-through' }
            ],
            annotations: [
              {
                name: 'link',
                type: 'object',
                title: 'Link',
                fields: [
                  {
                    name: 'href',
                    type: 'url',
                    title: 'URL'
                  },
                  {
                    name: 'blank',
                    type: 'boolean',
                    title: 'Open in new tab',
                    initialValue: true
                  }
                ]
              }
            ]
          }
        },
        // Image
        {
          type: 'image',
          options: { hotspot: true },
          fields: [
            {
              name: 'alt',
              type: 'string',
              title: 'Alternative Text',
              description: 'Important for SEO and accessibility'
            },
            {
              name: 'caption',
              type: 'string',
              title: 'Caption'
            },
            {
              name: 'fullWidth',
              type: 'boolean',
              title: 'Full Width',
              description: 'Display image at full width',
              initialValue: false
            }
          ]
        },
        // YouTube Video
        {
          name: 'youtube',
          type: 'object',
          title: 'YouTube Video',
          fields: [
            {
              name: 'url',
              type: 'url',
              title: 'YouTube URL'
            },
            {
              name: 'caption',
              type: 'string',
              title: 'Caption'
            }
          ],
          preview: {
            select: {
              url: 'url'
            },
            prepare({ url }: { url: string }) {
              return {
                title: 'YouTube Video',
                subtitle: url
              }
            }
          }
        },
        // Code Snippet
        {
          name: 'codeSnippet',
          type: 'object',
          title: 'Code Snippet',
          fields: [
            {
              name: 'code',
              type: 'text',
              title: 'Code'
            },
            {
              name: 'language',
              type: 'string',
              title: 'Language',
              options: {
                list: [
                  { title: 'JavaScript', value: 'javascript' },
                  { title: 'TypeScript', value: 'typescript' },
                  { title: 'HTML', value: 'html' },
                  { title: 'CSS', value: 'css' },
                  { title: 'SCSS', value: 'scss' },
                  { title: 'JSON', value: 'json' },
                  { title: 'Bash', value: 'bash' },
                  { title: 'Python', value: 'python' },
                  { title: 'React/JSX', value: 'jsx' },
                  { title: 'PHP', value: 'php' }
                ]
              }
            },
            {
              name: 'filename',
              type: 'string',
              title: 'Filename (optional)'
            }
          ]
        },
        // Image Carousel
        {
          name: 'imageCarousel',
          type: 'object',
          title: 'Image Carousel',
          fields: [
            {
              name: 'images',
              type: 'array',
              title: 'Images',
              of: [
                {
                  type: 'image',
                  options: { hotspot: true },
                  fields: [
                    {
                      name: 'alt',
                      type: 'string',
                      title: 'Alternative Text'
                    },
                    {
                      name: 'caption',
                      type: 'string',
                      title: 'Caption'
                    }
                  ]
                }
              ],
              validation: (Rule: any) => Rule.min(2).error('A carousel needs at least 2 images')
            },
            {
              name: 'caption',
              type: 'string',
              title: 'Carousel Caption'
            }
          ]
        },
        // Call to Action
        {
          name: 'callToAction',
          type: 'object',
          title: 'Call to Action',
          fields: [
            {
              name: 'text',
              type: 'string',
              title: 'Button Text'
            },
            {
              name: 'url',
              type: 'url',
              title: 'URL'
            },
            {
              name: 'style',
              type: 'string',
              title: 'Style',
              options: {
                list: [
                  { title: 'Primary', value: 'primary' },
                  { title: 'Secondary', value: 'secondary' },
                  { title: 'Ghost', value: 'ghost' }
                ]
              },
              initialValue: 'primary'
            }
          ]
        },
        // Quote Block
        {
          name: 'quoteBlock',
          type: 'object',
          title: 'Quote Block',
          fields: [
            {
              name: 'quote',
              type: 'text',
              title: 'Quote'
            },
            {
              name: 'attribution',
              type: 'string',
              title: 'Attribution'
            }
          ]
        },
        // Interactive Component
        {
          name: 'interactiveComponent',
          type: 'object',
          title: 'Interactive Component',
          fields: [
            {
              name: 'componentName',
              title: 'Component',
              type: 'string',
              description: 'Select the interactive component to embed',
              options: {
                list: [
                  { title: 'Hero Compression Animation', value: 'HeroCompression' },
                  { title: 'Compression Pyramid', value: 'CompressionPyramid' },
                  { title: 'Scaling Table', value: 'ScalingTable' },
                  { title: 'Token Compression', value: 'TokenCompression' },
                  { title: 'Agent Hierarchy', value: 'AgentHierarchy' },
                  { title: 'Lossy Drift', value: 'LossyDrift' },
                  { title: 'Symphony Run Timeline', value: 'SymphonyTimeline' },
                  { title: 'Symphony Fan-Out Flow', value: 'SymphonyFlow' },
                  { title: 'Orchestrator Rule Ledger', value: 'RuleLedger' },
                  { title: 'Dispatch Flow', value: 'DispatchFlow' },
                ],
              },
              validation: (Rule: any) => Rule.required(),
            },
            {
              name: 'caption',
              title: 'Caption',
              type: 'string',
              description: 'Optional caption displayed below the component',
            },
          ],
          preview: {
            select: { title: 'componentName', caption: 'caption' },
            prepare({ title, caption }: { title?: string; caption?: string }) {
              return {
                title: `Interactive: ${title || 'Not selected'}`,
                subtitle: caption || '',
              }
            },
          },
        },
        // Divider
        {
          name: 'divider',
          type: 'object',
          title: 'Divider',
          fields: [
            {
              name: 'style',
              type: 'string',
              title: 'Style',
              options: {
                list: [
                  { title: 'Line', value: 'line' },
                  { title: 'Dots', value: 'dots' },
                  { title: 'Dashed', value: 'dashed' }
                ]
              },
              initialValue: 'line'
            }
          ]
        }
      ]
    },
    {
      name: 'externalLinks',
      title: 'External Links',
      type: 'array',
      group: 'post',
      description: 'Add links to external resources, GitHub repos, live demos, etc.',
      of: [
        {
          type: 'object',
          fields: [
            {
              name: 'title',
              type: 'string',
              title: 'Title'
            },
            {
              name: 'url',
              type: 'url',
              title: 'URL'
            },
            {
              name: 'icon',
              type: 'string',
              title: 'Icon',
              description: 'Icon name from react-icons (e.g., FaGithub, FaGlobe)',
              options: {
                list: [
                  { title: 'GitHub', value: 'FaGithub' },
                  { title: 'Globe/Website', value: 'FaGlobe' },
                  { title: 'LinkedIn', value: 'FaLinkedin' },
                  { title: 'Twitter', value: 'FaTwitter' },
                  { title: 'YouTube', value: 'FaYoutube' },
                  { title: 'CodePen', value: 'FaCodepen' },
                  { title: 'External Link', value: 'FaExternalLinkAlt' }
                ]
              }
            }
          ]
        }
      ]
    },
    {
      name: 'viewCount',
      title: 'View Count',
      type: 'number',
      group: 'stats',
      description: 'The count before the GA4 cutover, kept as a record.',
      initialValue: 0,
      readOnly: true
    },
    {
      name: 'viewCountBase',
      title: 'View Count Baseline',
      type: 'number',
      group: 'stats',
      description: 'Set once at the GA4 cutover; it starts the live view counter. Correct counts in /viewadmin.',
      readOnly: true,
      validation: (Rule: any) => Rule.integer().min(0)
    },
    {
      name: 'viewsCutoverAt',
      title: 'Views Cutover At',
      type: 'datetime',
      group: 'stats',
      description:
        "Set once at the GA4 cutover. Locked: /viewadmin uses it for every post's GA4 numbers.",
      readOnly: true
    },
    {
      name: 'seo',
      title: 'SEO',
      type: 'object',
      group: 'seo',
      // On the object, not the fields: Sanity skips field rules when the object is missing.
      validation: (Rule: any) =>
        Rule.custom((seo: any, context: any) => seoWarnings(seo, context.document)).warning(),
      fields: [
        {
          name: 'metaTitle',
          title: 'Meta Title',
          type: 'string',
          description: 'Empty: uses the post title. The site adds " | Jake Harris".',
          components: {
            input: charCountInput(META_TITLE_MAX, { fallback: { path: ['title'], label: 'Post title' } })
          }
        },
        {
          name: 'metaDescription',
          title: 'Meta Description',
          type: 'text',
          description: 'Empty: uses the excerpt.',
          rows: 3,
          components: {
            input: charCountInput(META_DESCRIPTION_MAX, { fallback: { path: ['excerpt'], label: 'Excerpt' } })
          }
        },
        {
          name: 'shareImage',
          title: 'Share Image',
          type: 'image',
          description: 'Link preview, 1200×630. Empty: the main image, then the generated card.'
        }
      ]
    }
  ],
  preview: {
    select: {
      title: 'title',
      media: 'mainImage',
      featured: 'featured',
      publishedAt: 'publishedAt',
      tags: 'tags',
      tag0: 'tags.0.title',
      tag1: 'tags.1.title',
      metaTitle: 'seo.metaTitle',
      metaDescription: 'seo.metaDescription',
      excerpt: 'excerpt'
    },
    prepare({ title, media, tags, ...row }: any) {
      return {
        title,
        subtitle: postSubtitle({ ...row, title, tagCount: tags?.length }),
        media: media ?? (row.featured ? LuPin : undefined)
      }
    }
  },
  orderings: [
    {
      title: 'Site Order (Pinned First)',
      name: 'siteOrder',
      by: [
        { field: 'featured', direction: 'desc' },
        { field: 'publishedAt', direction: 'desc' }
      ]
    },
    {
      title: 'Publication Date, New',
      name: 'publishedAtDesc',
      by: [
        { field: 'publishedAt', direction: 'desc' }
      ]
    },
    {
      title: 'Publication Date, Old',
      name: 'publishedAtAsc',
      by: [
        { field: 'publishedAt', direction: 'asc' }
      ]
    },
    {
      title: 'Title',
      name: 'titleAsc',
      by: [
        { field: 'title', direction: 'asc' }
      ]
    },
    {
      title: 'Stored View Count (before GA4)',
      name: 'viewCountDesc',
      by: [
        { field: 'viewCount', direction: 'desc' }
      ]
    }
  ]
}

export default post;
