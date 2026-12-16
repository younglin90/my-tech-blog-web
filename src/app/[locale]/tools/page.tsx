import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { LOCALES, isLocale, t, SITE_NAMES, OG_LOCALE, HREFLANG, hreflangAlternates, type Locale } from '@/lib/i18n'
import { visibleCalculators } from '@/lib/calculators'
import { ToolsCatalog } from '@/components/ToolsCatalog'
import { SITE_URL } from '@/lib/site'
import { ogFallbackImages } from '@/lib/og'
import { jsonLdHtml, slash, WEBSITE_ID } from '@/lib/jsonld'

interface Props { params: Promise<{ locale: string }> }

export async function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const loc = isLocale(locale) ? locale : 'en'
  const title = t(loc, 'tools.title')
  const description = t(loc, 'tools.subtitle')
  const url = slash(`${SITE_URL}/${locale}/tools`)
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: hreflangAlternates('/tools'),
    },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAMES[loc],
      locale: OG_LOCALE[loc],
      alternateLocale: LOCALES.filter((l) => l !== loc).map((l) => OG_LOCALE[l]),
      type: 'website',
      images: ogFallbackImages(SITE_URL, loc),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  }
}

export default async function ToolsIndex({ params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const loc = locale as Locale
  const tools = visibleCalculators()
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${SITE_URL}/${loc}/tools/#webpage`,
    name: t(loc, 'tools.title'),
    description: t(loc, 'tools.subtitle'),
    url: slash(`${SITE_URL}/${loc}/tools`),
    inLanguage: HREFLANG[loc],
    isPartOf: { '@id': WEBSITE_ID },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: tools.length,
      itemListElement: tools.map((tool, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: slash(`${SITE_URL}/${loc}/tools/${tool.slug}`),
        name: tool.title[loc] ?? tool.title.en,
        description: tool.desc[loc] ?? tool.desc.en,
      })),
    },
  }
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAMES[loc], item: `${SITE_URL}/${loc}/` },
      { '@type': 'ListItem', position: 2, name: t(loc, 'tools.title'), item: slash(`${SITE_URL}/${loc}/tools`) },
    ],
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(breadcrumbJsonLd) }} />
      <ToolsCatalog locale={loc} />
    </>
  )
}
