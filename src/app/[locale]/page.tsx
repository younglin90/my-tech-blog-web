import { notFound } from 'next/navigation'
import { PostList } from '@/components/PostList'
import { ContinueReading } from '@/components/ContinueReading'
import { StartHere } from '@/components/StartHere'
import { FeaturedCfd } from '@/components/FeaturedCfd'
import { LOCALES, isLocale, t, SITE_NAMES, OG_LOCALE, HREFLANG, hreflangAlternates, type Locale } from '@/lib/i18n'
import postIndex from '@/lib/post-index.json'
import { dedupePostsForLocale } from '@/lib/post-index'
import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/site'
import { jsonLdHtml, PERSON_ID, WEBSITE_ID, slash } from '@/lib/jsonld'
import { allPosts } from 'contentlayer/generated'
import { visibleCalculators } from '@/lib/calculators'

interface HomeProps {
  params: Promise<{ locale: string }>
}

export async function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: HomeProps): Promise<Metadata> {
  const { locale } = await params
  const loc: Locale = isLocale(locale) ? locale : 'en'
  // 제목용 부제는 화면 부제와 분리한다. en/es 화면 부제는 길어 제목이 80자를 넘는다.
  const subtitle = t(loc, 'home.metaSubtitle')
  const homeTitle = `${SITE_NAMES[loc]} — ${subtitle}`
  // 부제(ko 23자)는 제목에 이미 들어간다. 설명에는 다루는 주제와 색인 대상 글·계산기 수를 담아
  // SERP 스니펫과 AI 답변 엔진이 "이 사이트가 무엇을 얼마나 다루는지"를 한 문장으로 인용할 수 있게 한다.
  const indexablePosts = allPosts.filter(
    (p) => p.locale === loc && !p.draft && !(p.noindex || p.editorialOnly),
  ).length
  const description = t(loc, 'home.metaDescription', {
    posts: String(indexablePosts),
    tools: String(visibleCalculators().length),
  })
  const url = `${SITE_URL}/${loc}/`
  return {
    title: { absolute: homeTitle },
    description,
    alternates: {
      canonical: url,
      languages: hreflangAlternates(''),
    },
    openGraph: {
      type: 'website',
      url,
      siteName: SITE_NAMES[loc],
      locale: OG_LOCALE[loc],
      alternateLocale: LOCALES.filter((l) => l !== loc).map((l) => OG_LOCALE[l]),
      title: homeTitle,
      description,
      images: [{ url: `${SITE_URL}/${loc}/opengraph-image`, width: 1200, height: 630, type: 'image/png', alt: homeTitle }],
    },
    twitter: {
      card: 'summary_large_image',
      title: homeTitle,
      description,
      images: [`${SITE_URL}/${loc}/opengraph-image`],
    },
  }
}

// SSR로 보내는 첫 페이로드. 무한 스크롤 sentinel이 IntersectionObserver로
// PAGE_SIZE(10)씩 추가 로드하므로 첫 화면에 보이는 양만큼만 보내 LCP 개선.
const HOME_INITIAL_POSTS = 12

export default async function Home({ params }: HomeProps) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const loc = locale as Locale

  const posts = dedupePostsForLocale(postIndex.items as any, loc)
    .map((post) => ({
      id: post.slug,
      title: post.title,
      date: post.date,
      description: post.description,
      tags: post.tags ?? [],
      readingTime: post.readingTime,
      url: loc === post.locale ? post.url : `/${loc}/posts/${post.slug}`,
      series: (post as any).series as string | undefined,
      seriesOrder: (post as any).seriesOrder as number | undefined,
      isDynamic: false as const,
    }))
  const initialPosts = posts.slice(0, HOME_INITIAL_POSTS)

  // CollectionPage — locale별 홈은 "글 목록"이지 별개의 WebSite가 아니다.
  // WebSite 노드는 [locale]/layout.tsx에 하나만 있고 여기서 그 @id를 참조한다.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${SITE_URL}/${loc}/#webpage`,
    url: `${SITE_URL}/${loc}/`,
    name: `${SITE_NAMES[loc]} — ${t(loc, 'home.subtitle')}`,
    description: t(loc, 'home.subtitle'),
    inLanguage: HREFLANG[loc],
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': PERSON_ID },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: posts.length,
      itemListElement: initialPosts.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: slash(`${SITE_URL}${p.url}`),
        name: p.title,
      })),
    },
  }

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }} />

      <section className="mb-12">
        <h1 className="display" style={{ fontSize: 'clamp(1.6rem, 5vw, 2.1rem)', fontWeight: 700, lineHeight: 1.2, color: 'var(--text)', margin: 0 }}>
          {t(loc, 'home.subtitle')}
        </h1>
      </section>

      <FeaturedCfd locale={loc} />
      <StartHere locale={loc} />

      <ContinueReading
        posts={posts.map((p) => ({
          slug: p.id, title: p.title, url: p.url,
          series: p.series, seriesOrder: p.seriesOrder,
        }))}
      />

      <h2 className="mb-4 text-lg font-semibold" style={{ color: 'var(--text)' }}>{t(loc, 'home.latest')}</h2>
      <PostList
        staticPosts={initialPosts}
        indexPath="/post-index.json"
      />
    </div>
  )
}
