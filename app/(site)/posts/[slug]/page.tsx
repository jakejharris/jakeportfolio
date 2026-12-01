import '@/app/css/animations.css';
import PageLayout from '@/app/components/PageLayout';
import Image from 'next/image';
import { sanityFetch, urlFor } from '@/app/lib/sanity.client';
import { getLivePostViewCounts } from '@/app/lib/live-post-views';
import { draftRenderPerspective, draftSanityFetch } from '@/app/lib/sanity.draft-client';
import { SITE_URL, WEBSITE_ID, jsonLd, personRef } from '@/app/lib/entity';
import { getPostModifiedAt } from '@/app/lib/post-dates';
import Link from 'next/link';
import { getDraftsConfigStatus, isDraftsAuthed } from '@/app/lib/drafts-auth';
import { PortableText, PortableTextReactComponents } from '@portabletext/react';
import { notFound, redirect } from 'next/navigation';
import { cookies, draftMode } from 'next/headers';
import { FaGithub, FaGlobe, FaLinkedin, FaTwitter, FaYoutube, FaCodepen, FaExternalLinkAlt } from 'react-icons/fa';
import ViewCounter from './ViewCounter';
import { Post, InteractiveComponentValue } from '@/app/types/sanity';
import InteractiveBlock from '@/app/components/blog-components/InteractiveBlock';
import PostCallToAction from '@/app/components/blog-components/PostCallToAction';
import TransitionLink from '@/app/components/TransitionLink';
import { sitePath } from '@/app/lib/site-path';
import { Button } from '@/app/components/ui/button';
import React from 'react';
import nextDynamic from 'next/dynamic';
import TableOfContents from '@/app/components/TableOfContents';
import { getPostHeadings } from '@/app/lib/post-headings';
import TagPill from '@/app/components/TagPill';
import { SHOW_POST_TAGS } from '@/app/lib/tag-display';
import {
  isRedirectedPostSlug,
  selectRelatedPosts,
  type RelatedPostCandidate,
} from '@/app/lib/related-posts';
import type { Metadata } from 'next';

// Published pages refresh in the background; the webhook also expires content.
export const revalidate = 60;

export async function generateStaticParams() {
  const posts = await sanityFetch<Array<{ slug: string }>>({
    query: '*[_type == "post" && defined(slug.current)]{ "slug": slug.current }',
    tags: ['post'],
  });
  return posts.filter((post) => !isRedirectedPostSlug(post.slug));
}

// Generate dynamic metadata for each post
export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await sanityFetch<Post | null>({
    query: `*[_type == "post" && slug.current == $slug][0] {
      title,
      excerpt,
      mainImage,
      publishedAt,
      seo { metaTitle, metaDescription, shareImage },
      "tags": tags[]->{ title }
    }`,
    params: { slug },
    tags: ['post'],
  });

  if (!post) {
    return {
      title: 'Post Not Found',
    };
  }

  // The layout's title template adds the name, so a CMS title that already ends with it would say it twice.
  const title = (post.seo?.metaTitle || post.title).replace(/\s*[|-]\s*Jake Harris\s*$/, '');
  const description = post.seo?.metaDescription || post.excerpt || `Read ${post.title} by Jake Harris`;

  // Check SEO share image first, fall back to mainImage
  let imageUrl: string | null = null;
  if (post.seo?.shareImage?.asset) {
    imageUrl = urlFor(post.seo.shareImage).width(1200).height(630).url();
  } else if (post.mainImage?.asset) {
    imageUrl = urlFor(post.mainImage).width(1200).height(630).url();
  }

  return {
    title,
    description,
    alternates: {
      canonical: `https://jakejh.com/posts/${slug}/`,
    },
    openGraph: {
      title,
      description,
      type: 'article',
      publishedTime: post.publishedAt,
      authors: ['Jake Harris'],
      ...(post.tags?.length && { tags: post.tags.map(t => t.title) }),
      ...(imageUrl && { images: [{ url: imageUrl, width: 1200, height: 630 }] }),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      site: '@jakeharrisdev',
      creator: '@jakeharrisdev',
      ...(imageUrl && { images: [imageUrl] }),
    },
  };
}

// Create a separate client component for the syntax highlighter
const CodeHighlighter = nextDynamic(() => import('@/app/components/CodeHighlighter'), { ssr: true });

// Query to fetch a single post by slug
const query = `*[_type == "post" && slug.current == $slug][0] {
  _id,
  _updatedAt,
  title,
  slug,
  publishedAt,
  mainImage,
  content,
  excerpt,
  viewCount,
  viewCountBase,
  externalLinks,
  seo { metaTitle, metaDescription, shareImage },
  "tags": tags[]->{ _id, title, slug }
}`;

// Directly overwrite the entire components object to fix the type issues
const components: Partial<PortableTextReactComponents> = {
  block: {
    h1: ({ children, value }: any) => (
      <h1 id={`section-${value._key}`} className="scroll-mt-20">{children}</h1>
    ),
    h2: ({ children, value }: any) => (
      <h2 id={`section-${value._key}`} className="scroll-mt-20">{children}</h2>
    ),
    h3: ({ children, value }: any) => (
      <h3 id={`section-${value._key}`} className="scroll-mt-20">{children}</h3>
    ),
    h4: ({ children, value }: any) => (
      <h4 id={`section-${value._key}`} className="scroll-mt-20">{children}</h4>
    ),
    normal: ({ children, value }: any) => {
      // Check if children contain any strong elements
      const hasStrongChild = value.children?.some((child: any) =>
        child.marks?.includes('strong') && child.text && child.text.trim().length > 0
      );

      // If there's a strong child, add an ID based on the block's index
      if (hasStrongChild) {
        const blockId = `section-${value._key}`;

        return (
          <p id={blockId} className="relative scroll-mt-20">
            {children}
          </p>
        );
      }

      // Handle empty paragraphs (blank lines from Sanity editor)
      const isEmpty = !value.children?.some((child: any) => child.text?.trim().length > 0);
      if (isEmpty) {
        return <p className="portable-text-empty">&nbsp;</p>;
      }

      return <p>{children}</p>;
    }
  },
  types: {
    image: ({ value }: { value: ImageValue }) => {
      return (
        <div className={`my-8 ${value.fullWidth ? 'w-full' : 'max-w-2xl mx-auto'}`}>
          <Image
            src={urlFor(value).width(800).url()}
            alt={value.alt || ''}
            width={800}
            height={value.fullWidth ? 400 : 500}
            className="rounded-sm"
          />
          {value.caption && (
            <p className="text-sm text-center text-muted-foreground mt-2">{value.caption}</p>
          )}
        </div>
      );
    },
    youtube: ({ value }: { value: YoutubeValue }) => {
      const getYouTubeId = (url: string) => {
        const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
        const match = url.match(regExp);
        return match && match[2].length === 11 ? match[2] : null;
      };

      const videoId = getYouTubeId(value.url);

      if (!videoId) return <div>Invalid YouTube URL</div>;

      return (
        <div className="my-8">
          <div className="relative pb-[56.25%] h-0 overflow-hidden max-w-full">
            <iframe
              src={`https://www.youtube.com/embed/${videoId}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="absolute top-0 left-0 w-full h-full rounded-sm"
            />
          </div>
          {value.caption && (
            <p className="text-sm text-center text-muted-foreground mt-2">{value.caption}</p>
          )}
        </div>
      );
    },
    codeSnippet: ({ value }: { value: CodeSnippetValue }) => {
      return (
        <div className="my-8">
          {value.filename && (
            <div className="bg-muted px-4 py-2 text-sm rounded-t-lg border-b border-border">
              {value.filename}
            </div>
          )}
          <pre className={`p-4 text-sm md:text-base rounded-sm ${value.filename ? 'rounded-t-none' : ''} bg-muted overflow-x-auto`}>
            <code className={`language-${value.language || 'javascript'}`}>
              <CodeHighlighter 
                code={value.code} 
                language={value.language || 'javascript'} 
              />
            </code>
          </pre>
        </div>
      );
    },
    imageCarousel: ({ value }: { value: ImageCarouselValue }) => {
      return (
        <div className="my-8">
          <div className="flex overflow-x-auto gap-4 pb-4 snap-x">
            {value.images.map((image: ImageValue, index: number) => (
              <div key={index} className="snap-center flex-shrink-0 w-full md:w-2/3">
                <Image
                  src={urlFor(image).width(800).url()}
                  alt={image.alt || ''}
                  width={800}
                  height={500}
                  className="rounded-sm"
                />
                {image.caption && (
                  <p className="text-sm text-center text-muted-foreground mt-2">{image.caption}</p>
                )}
              </div>
            ))}
          </div>
          {value.caption && (
            <p className="text-sm text-center text-muted-foreground mt-2">{value.caption}</p>
          )}
        </div>
      );
    },
    callToAction: ({ value }: { value: CallToActionValue }) => (
      <PostCallToAction text={value.text} url={value.url} style={value.style} />
    ),
    quoteBlock: ({ value }: { value: QuoteBlockValue }) => {
      return (
        <blockquote className="my-8 border-l-4 border-primary pl-4 italic">
          <p className="text-lg">{value.quote}</p>
          {value.attribution && (
            <footer className="text-sm text-muted-foreground mt-2">— {value.attribution}</footer>
          )}
        </blockquote>
      );
    },
    interactiveComponent: ({ value }: { value: InteractiveComponentValue }) => {
      return (
        <InteractiveBlock
          componentName={value.componentName}
          caption={value.caption}
        />
      );
    },
    divider: ({ value }: { value: DividerValue }) => {
      const styles = {
        line: 'border-t',
        dots: 'flex justify-center space-x-2',
        dashed: 'border-t border-dashed'
      };

      if (value.style === 'dots') {
        return (
          <div className="flex justify-center space-x-2" style={{ margin: '2.5em 0' }}>
            <span className="w-2 h-2 rounded-full bg-muted-foreground"></span>
            <span className="w-2 h-2 rounded-full bg-muted-foreground"></span>
            <span className="w-2 h-2 rounded-full bg-muted-foreground"></span>
          </div>
        );
      }

      return (
        <hr className={`${styles[value.style as keyof typeof styles]}`} />
      );
    }
  },
  // Add marks configuration for links
  marks: {
    link: ({value, children}) => {
      const href = value?.href || '';
      // A page on this site opens in place, unless the link asks for a new tab.
      const path = sitePath(href);
      if (path && !value?.blank) {
        return <TransitionLink href={path} scroll={true} className="portable-text-link">{children}</TransitionLink>;
      }
      const isExternal = value?.blank || href.startsWith('http');
      return (
        <a
          href={href}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="portable-text-link"
        >
          {children}
        </a>
      );
    }
  }
};

// Map icon strings to React components
const iconMap: Record<string, React.ComponentType> = {
  FaGithub,
  FaGlobe,
  FaLinkedin,
  FaTwitter,
  FaYoutube,
  FaCodepen,
  FaExternalLinkAlt
};

// Define params type for Next.js page
type PageParams = {
  params: Promise<{
    slug: string;
  }>;
};

async function exitDraftPreview() {
  'use server';

  (await draftMode()).disable();
  redirect('/');
}

function DraftPreviewBanner({ title }: { title: string }) {
  return (
    <div className="draft-preview-banner border-b border-border bg-background/95 px-3 py-2 backdrop-blur">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 text-sm">
        <p className="min-w-0 truncate font-medium">
          Draft preview: {title}
        </p>
        <form action={exitDraftPreview} className="flex-none">
          <Button type="submit" variant="outline" size="sm">
            Exit
          </Button>
        </form>
      </div>
    </div>
  );
}

// Define component value types
interface ImageValue {
  _type: 'image';
  alt?: string;
  caption?: string;
  fullWidth?: boolean;
  asset: {
    _ref: string;
    _type: 'reference';
  };
  [key: string]: unknown; // Add index signature to match SanityImageSource
}

interface YoutubeValue {
  _type: 'youtube';
  url: string;
  caption?: string;
}

interface CodeSnippetValue {
  _type: 'codeSnippet';
  language?: string;
  filename?: string;
  code: string;
}

interface ImageCarouselValue {
  _type: 'imageCarousel';
  images: ImageValue[];
  caption?: string;
}

interface CallToActionValue {
  _type: 'callToAction';
  text: string;
  url: string;
  style: 'primary' | 'secondary' | 'ghost';
}

interface QuoteBlockValue {
  _type: 'quoteBlock';
  quote: string;
  attribution?: string;
}

interface DividerValue {
  _type: 'divider';
  style: 'line' | 'dots' | 'dashed';
}

// Define interface for link mark value
// interface LinkMarkValue {
//   _type: 'link';
//   href: string;
//   blank?: boolean;
// }

export default async function PostPage({ params }: PageParams) {
  // Get the slug from params - await it properly
  const { slug } = await params;
  const { isEnabled } = await draftMode();
  const canRenderDraft =
    isEnabled &&
    getDraftsConfigStatus().ready &&
    isDraftsAuthed(await cookies());

  // Fetch the post data from Sanity
  const post = canRenderDraft
    ? await draftSanityFetch<Post | null>({
      query,
      params: { slug },
      perspective: draftRenderPerspective,
    })
    : await sanityFetch<Post | null>({
      query,
      params: { slug },
      tags: [`post:${slug}`],
    });

  // If post not found, return 404
  if (!post) {
    notFound();
  }

  const displayDate = post.publishedAt || post._updatedAt;
  const [liveViewCounts, relatedCandidates] = await Promise.all([
    getLivePostViewCounts([slug], { revalidate: 60 }),
    sanityFetch<RelatedPostCandidate[]>({
      query: `*[_type == "post" && defined(slug.current)] | order(publishedAt desc) {
        _id,
        title,
        slug,
        publishedAt,
        "tagIds": tags[]->_id
      }`,
      tags: ['post'],
    }),
  ]);
  const displayedViewCount =
    liveViewCounts === null ? null : liveViewCounts[slug] ?? post.viewCountBase ?? post.viewCount ?? 0;

  const relatedPosts = selectRelatedPosts(
    post.slug.current,
    (post.tags ?? []).map((t) => t._id),
    relatedCandidates,
    3,
  );

  // Build image URL for JSON-LD, falling back to SEO share image or generated OpenGraph image
  const imageUrl = post.mainImage?.asset
    ? urlFor(post.mainImage).width(1200).height(630).url()
    : post.seo?.shareImage?.asset
      ? urlFor(post.seo.shareImage).width(1200).height(630).url()
      : `${SITE_URL}/posts/${post.slug.current}/opengraph-image`;

  const dateModified = getPostModifiedAt(post.publishedAt, post._updatedAt);
  const postUrl = `${SITE_URL}/posts/${post.slug.current}/`;
  const blogPosting = {
    '@type': 'BlogPosting',
    '@id': `${postUrl}#article`,
    headline: post.title,
    description: post.excerpt || '',
    datePublished: post.publishedAt,
    dateModified,
    author: personRef,
    publisher: personRef,
    isPartOf: { '@id': WEBSITE_ID },
    url: postUrl,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': postUrl,
    },
    image: imageUrl,
    ...(post.tags?.length && { keywords: post.tags.map(t => t.title) }),
  };

  const breadcrumbList = {
    '@type': 'BreadcrumbList',
    '@id': `${postUrl}#breadcrumb`,
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: `${SITE_URL}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Posts',
        item: `${SITE_URL}/posts/`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: post.title,
        item: postUrl,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(blogPosting, breadcrumbList) }}
      />
      {canRenderDraft && <DraftPreviewBanner title={post.title} />}
      <PageLayout className="post-page">
        <div className="max-w-none">
          {/* <Link 
          href="/" 
          className="group animated-underline !flex w-fit items-center gap-0 mb-6"
          aria-label="Return to home page"
        >
 
          <span className="font-medium">&larr; Back to Home</span>
        </Link> */}

          {post.mainImage && (
            <div className="page-enter mb-6 relative h-[300px] md:h-[400px] rounded-sm overflow-hidden">
              <Image
                src={urlFor(post.mainImage).width(1200).height(600).url()}
                alt={post.title}
                fill
                className="object-cover"
                priority
              />
            </div>
          )}

          <h1 className="page-enter text-3xl md:text-4xl font-extrabold mb-2">
            {post.title}
          </h1>

          <div className="page-enter flex flex-wrap items-center gap-x-4 gap-y-2 mb-6 text-sm text-muted-foreground">
            <span className="w-full md:w-auto">
              By{' '}
              <Link href="/about/" rel="author" className="animated-underline text-foreground">Jake Harris</Link>
            </span>
            {displayDate && (
              <time dateTime={displayDate}>
                {new Date(displayDate).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </time>
            )}
            <ViewCounter slug={slug} initialCount={displayedViewCount} />

            {SHOW_POST_TAGS && post.tags && post.tags.length > 0 && (
              <div className="hidden md:flex gap-2" data-post-tags>
                <TagPill linked={true} tag={post.tags[0]} key={post.tags[0].slug.current} />
                {post.tags.slice(1).map(tag => (
                  <span key={tag.slug.current} className="hidden md:inline-flex">
                    <TagPill linked={true} tag={tag} />
                  </span>
                ))}
              </div>
            )}
          </div>

          {post.excerpt && (
            <div className="page-enter mb-8 text-lg font-medium text-muted-foreground">
              {post.excerpt}
            </div>
          )}

          {/* Table of Contents */}
          {post.content && (
            <div className="page-enter">
              <TableOfContents headings={getPostHeadings(post.content, post.externalLinks)} />
            </div>
          )}

          <div className="page-enter-2 max-w-none portable-text">
            {post.content && (
              <PortableText value={post.content} components={components} />
            )}
          </div>

          {post.externalLinks && post.externalLinks.length > 0 && (
            <div id="external-links" className="page-enter-3 mt-12 pt-6 border-t scroll-mt-20">
              <h2 className="text-xl font-bold mb-4">External Links</h2>
              <div className="flex flex-wrap gap-4">
                {post.externalLinks.map((link, index) => {
                  const Icon = iconMap[link.icon] || FaExternalLinkAlt;
                  return (
                    // The outline button's look on a plain anchor. Button is a client component: as its asChild
                    // child, an anchor can reach the client as a lazy reference, which the Slot drops.
                    <a
                      key={index}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-md border border-input px-3 py-2 text-left text-sm font-medium ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&>svg]:shrink-0"
                    >
                      <Icon />
                      <span>{link.title}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {relatedPosts.length > 0 && (
            <section aria-labelledby="related-posts-heading" className="page-enter-3 mt-12 pt-6 border-t">
              <h2 id="related-posts-heading" className="text-xl font-bold mb-4">Related Posts</h2>
              <ul className="space-y-2">
                {relatedPosts.map((related) => (
                  <li key={related._id}>
                    <TransitionLink
                      href={`/posts/${related.slug.current}/`}
                      scroll={true}
                      prefetch={false}
                      className="flex items-baseline justify-between gap-4 rounded-md border border-input px-4 py-3 text-left ring-offset-background transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      <span className="text-sm md:text-base font-medium leading-tight">
                        {related.title}
                      </span>
                      {related.publishedAt && (
                        <time
                          dateTime={related.publishedAt}
                          className="text-sm text-muted-foreground whitespace-nowrap shrink-0"
                        >
                          {new Date(related.publishedAt).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'short',
                          })}
                        </time>
                      )}
                    </TransitionLink>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </PageLayout>
    </>
  );
}
