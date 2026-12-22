import { allPosts } from 'contentlayer/generated'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { TagsClient } from './TagsClient'
import { LOCALES, isLocale, t, SITE_NAMES, OG_LOCALE, HREFLANG, hreflangAlternates, type Locale } from '@/lib/i18n'
import { SITE_URL } from '@/lib/site'
import { jsonLdHtml, slash, WEBSITE_ID } from '@/lib/jsonld'
import { hasTagPage } from '@/lib/tags'

interface TagsPageProps {
  params: Promise<{ locale: string }>
}

export async function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: TagsPageProps): Promise<Metadata> {
  const { locale } = await params
  const loc = isLocale(locale) ? (locale as Locale) : 'ko'
  const title = t(loc, 'tags.title')
  const description = t(loc, 'tags.metaHubDescription', { count: String(getAllTags().length) })
  const url = `${SITE_URL}/${locale}/tags/`
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: hreflangAlternates('/tags'),
    },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAMES[loc],
      locale: OG_LOCALE[loc],
      alternateLocale: LOCALES.filter((l) => l !== loc).map((l) => OG_LOCALE[l]),
      type: 'website',
    },
    twitter: { card: 'summary_large_image', title, description },
  }
}

function getAllTags() {
  const tagCount: Record<string, number> = {}
  // ko 베이스로만 집계 (tags는 모든 locale 공통)
  allPosts
    .filter((post) => !post.draft && post.locale === 'ko')
    .forEach((post) => {
      post.tags?.forEach((tag) => {
        tagCount[tag] = (tagCount[tag] || 0) + 1
      })
    })
  return Object.entries(tagCount).filter(([tag]) => hasTagPage(tag))
}

export default async function TagsPage({ params }: TagsPageProps) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const loc = locale as Locale
  const tags = getAllTags()
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${SITE_URL}/${loc}/tags/#webpage`,
    url: `${SITE_URL}/${loc}/tags/`,
    name: `${SITE_NAMES[loc]} — ${t(loc, 'tags.title')}`,
    inLanguage: HREFLANG[loc],
    isPartOf: { '@id': WEBSITE_ID },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: tags.length,
      itemListElement: tags
        .slice()
        .sort((a, b) => b[1] - a[1])
        .slice(0, 30)
        .map(([tag], i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: tag,
          url: slash(`${SITE_URL}/${loc}/tags/${encodeURIComponent(tag)}`),
        })),
    },
  }
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAMES[loc], item: `${SITE_URL}/${loc}/` },
      { '@type': 'ListItem', position: 2, name: t(loc, 'tags.title'), item: `${SITE_URL}/${loc}/tags/` },
    ],
  }
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(breadcrumbJsonLd) }} />
      <TagsClient tags={tags} locale={loc} />
    </>
  )
}
