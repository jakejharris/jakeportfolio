import { MetadataRoute } from "next";
import { sanityFetch } from "@/app/lib/sanity.client";
import { SHOW_POST_TAGS } from "@/app/lib/tag-display";
import { isRedirectedPostSlug } from "@/app/lib/related-posts";

const BASE_URL = "https://jakejh.com";

type Post = {
  slug: { current: string };
  publishedAt: string;
  _updatedAt: string;
};

type SitemapTag = {
  slug: string;
  _updatedAt: string;
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const allPosts = await sanityFetch<Post[]>({
    query: `*[_type == "post"] | order(publishedAt desc) { slug, publishedAt, _updatedAt }`,
    tags: ["post"],
  });

  const posts = allPosts.filter((post) => !isRedirectedPostSlug(post.slug?.current));

  const latestPostTimestamp = posts.reduce((latest, post) => {
    const candidate = Date.parse(post._updatedAt || post.publishedAt);
    return Number.isFinite(candidate) && candidate > latest ? candidate : latest;
  }, 0);
  const latestPostDate = latestPostTimestamp ? new Date(latestPostTimestamp) : new Date("2026-11-23T00:00:00Z");

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${BASE_URL}/`,
      lastModified: latestPostDate,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/posts/`,
      lastModified: latestPostDate,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/about/`,
      lastModified: new Date("2026-11-23T23:47:36-06:00"),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/contact/`,
      lastModified: new Date("2026-09-29T04:26:07-05:00"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/prompts/`,
      lastModified: new Date("2026-10-21T09:37:12-05:00"),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/jspark3/`,
      lastModified: new Date("2026-10-04T08:49:20-05:00"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/jspark3/deepseek/`,
      lastModified: new Date("2026-09-25T16:18:22-05:00"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/jspark3/glm/`,
      lastModified: new Date("2026-10-05T15:11:54-05:00"),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/jspark3/glm/v1.8.4/`,
      lastModified: new Date("2026-10-03T13:37:15-07:00"),
      changeFrequency: "yearly",
      priority: 0.4,
    },
  ];

  const postEntries: MetadataRoute.Sitemap = posts.map((post) => ({
    url: `${BASE_URL}/posts/${post.slug.current}/`,
    lastModified: new Date(post._updatedAt || post.publishedAt),
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  let tagEntries: MetadataRoute.Sitemap = [];
  if (SHOW_POST_TAGS) {
    const tags = await sanityFetch<SitemapTag[]>({
      query: `*[_type == "tag"]{ "slug": slug.current, _updatedAt }`,
      tags: ["post"],
    });
    tagEntries = tags.map((tag) => ({
      url: `${BASE_URL}/tags/${tag.slug}/`,
      lastModified: new Date(tag._updatedAt),
      changeFrequency: "weekly",
      priority: 0.5,
    }));
  }

  return [...staticEntries, ...postEntries, ...tagEntries];
}
