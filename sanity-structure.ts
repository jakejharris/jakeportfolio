import { StructureBuilder } from 'sanity/structure'
import { FiFileText, FiTag } from 'react-icons/fi'
import { NEEDS_ATTENTION_FILTER } from './sanity-schemas/seo-length'

const API_VERSION = '2025-02-19'
type Ordering = { field: string; direction: 'asc' | 'desc' }[]
// The home page order: pinned posts first, then newest.
const SITE_ORDER: Ordering = [
  { field: 'featured', direction: 'desc' },
  { field: 'publishedAt', direction: 'desc' }
]
const NEWEST_FIRST: Ordering = [{ field: 'publishedAt', direction: 'desc' }]

export const structure = (S: StructureBuilder) => {
  return S.list()
    .title('Content')
    .items([
      // Posts with different views
      S.listItem()
        .title('Posts')
        .icon(FiFileText)
        .child(
          S.list()
            .title('Posts')
            .items([
              // All posts, in the order the home page shows them
              S.listItem()
                .title('All Posts')
                .child(
                  S.documentList()
                    .title('All Posts')
                    .apiVersion(API_VERSION)
                    .filter('_type == "post"')
                    .defaultOrdering(SITE_ORDER)
                ),

              // Pinned posts (the `featured` field); the id keeps old links working
              S.listItem()
                .id('featuredPosts')
                .title('Pinned Posts')
                .child(
                  S.documentList()
                    .title('Pinned Posts')
                    .apiVersion(API_VERSION)
                    .filter('_type == "post" && featured == true')
                    .defaultOrdering(NEWEST_FIRST)
                ),

              // Posts by tag (dynamic list based on existing tags)
              S.listItem()
                .title('Posts by Tag')
                .child(
                  S.documentTypeList('tag')
                    .title('Posts by Tag')
                    .child(tagId =>
                      S.documentList()
                        .title('Posts')
                        .apiVersion(API_VERSION)
                        .filter('_type == "post" && $tagId in tags[]._ref')
                        .params({ tagId })
                        .defaultOrdering(NEWEST_FIRST)
                    )
                ),

              // Worklist: search text over its limit, or no tags
              S.listItem()
                .id('needsAttention')
                .title('Needs Attention')
                .child(
                  S.documentList()
                    .title('Needs Attention')
                    .apiVersion(API_VERSION)
                    .filter(NEEDS_ATTENTION_FILTER)
                    .defaultOrdering(NEWEST_FIRST)
                    .initialValueTemplates([])
                )
            ])
        ),

      // Tags management
      S.listItem()
        .title('Tags')
        .icon(FiTag)
        .child(S.documentTypeList('tag').title('Tags')),

      // Divider
      S.divider(),

      // Regular document types
      ...S.documentTypeListItems().filter(
        (listItem) => !['post', 'tag'].includes(listItem.getId() as string)
      )
    ])
}
