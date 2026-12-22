import { allPosts } from 'contentlayer/generated'
import { notFound } from 'next/navigation'
import { Mdx } from '@/components/MDX'
import { ReadingProgress } from '@/components/ReadingProgress'
import { ShareButton } from '@/components/ShareButton'
import { CiteButton } from '@/components/CiteButton'
import { TableOfContents } from '@/components/TableOfContents'
import { format, parseISO, compareDesc } from 'date-fns'
import Link from 'next/link'
import { PostNavShortcuts } from '@/components/PostNavShortcuts'
import { MarkAsRead } from '@/components/MarkAsRead'
import { MathCopyLatex } from '@/components/MathCopyLatex'
import { ReadingPosition } from '@/components/ReadingPosition'
import { QuoteShare } from '@/components/QuoteShare'
import { LinkPreview } from '@/components/LinkPreview'
import { PostFeedback } from '@/components/PostFeedback'
import { AdSlot } from '@/components/AdSlot'
import { PostSourceLinks } from '@/components/PostSourceLinks'
import { ReadingFontSize } from '@/components/ReadingFontSize'
import { ReadingFocusMode } from '@/components/ReadingFocusMode'
import { Comments } from '@/components/Comments'
import { AuthorBio } from '@/components/AuthorBio'
import { SeriesNav } from '@/components/SeriesNav'
import { JumpToSim } from '@/components/JumpToSim'
import { getSeriesContext } from '@/lib/series'
import { hasTagPage } from '@/lib/tags'
import { PrintButton } from '@/components/PrintButton'
import { BookmarkButton } from '@/components/BookmarkButton'
import { CfdReviewCallout } from '@/components/CfdReviewCallout'
import { dayMeta } from '@/lib/day-meta'
import { PostStatLine } from '@/components/StatLine'
import { LOCALES, isLocale, t, SITE_NAMES, OG_LOCALE, HREFLANG, hreflangAlternates, type Locale } from '@/lib/i18n'
import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/site'
import { jsonLdHtml, WEBSITE_ID, AUTHOR_REF, PUBLISHER_REF } from '@/lib/jsonld'
import { seriesTitle } from '@/lib/series-title'
import { getRelatedToolsForPost } from '@/lib/tool-post-links'

const TAKEAWAY_LABEL: Record<Locale, string> = {
  ko: '핵심 결론',
  en: 'Key Finding',
  ja: '要点',
  zh: '核心结论',
  es: 'Conclusión Clave',
}

const RELATED_TOOLS_HEADING: Record<Locale, string> = {
  ko: '관련 인터랙티브 계산기',
  en: 'Related Interactive Calculators',
  ja: '関連インタラクティブ計算機',
  zh: '相关交互式计算器',
  es: 'Calculadoras Interactivas Relacionadas',
}

interface PostProps {
  params: Promise<{ locale: string; slug: string }>
}

function uniqueSlugs(): string[] {
  return Array.from(new Set(allPosts.filter((p) => !p.draft).map((p) => p.slug)))
}

function findPost(locale: Locale, slug: string) {
  // 1순위: 해당 locale 파일
  const direct = allPosts.find((p) => !p.draft && p.locale === locale && p.slug === slug)
  if (direct) return { post: direct, isFallback: false as const }
  // 2순위: ko fallback
  const ko = allPosts.find((p) => !p.draft && p.locale === 'ko' && p.slug === slug)
  return ko ? { post: ko, isFallback: locale !== 'ko' } : null
}

function getPublishedPostsForLocale(locale: Locale) {
  // ko 베이스 + locale 덮어쓰기 → 같은 slug 한 항목만
  const bySlug = new Map<string, typeof allPosts[number]>()
  allPosts.filter((p) => !p.draft && p.locale === 'ko').forEach((p) => bySlug.set(p.slug, p))
  if (locale !== 'ko') {
    allPosts.filter((p) => !p.draft && p.locale === locale).forEach((p) => bySlug.set(p.slug, p))
  }
  return Array.from(bySlug.values()).sort((a, b) => compareDesc(parseISO(a.date), parseISO(b.date)))
}

/**
 * 관련 글 추천.
 *
 * 예전 구현은 공유 태그 "개수"만 셌다. 그러면 CFD·Multiphase 같은 흔한 태그가 희귀 태그와
 * 같은 무게를 갖고, 동점이면 JS의 안정 정렬이 항상 최신 글에 몰아준다. 그 결과 최근 40편은
 * 평균 5.67개의 인바운드를 받고 오래된 40편은 1.32개, 28편은 0개였다.
 *
 * IDF 가중 코사인 유사도로 바꾸고, 동점은 (같은 시리즈 → 발행일 근접 → slug) 순으로
 * 결정론적으로 깬다. 이미 많이 참조된 글에는 작은 페널티를 준다. 그리고 유사한 글이
 * 부족하면 시리즈 → 시간적 이웃 → 인바운드가 가장 적은 글 순으로 반드시 3개를 채운다.
 */
function getRelatedPosts(locale: Locale, slug: string, tags: string[], limit = 3) {
  const all = getPublishedPostsForLocale(locale)
  const N = all.length

  const df = new Map<string, number>()
  for (const p of all) for (const tg of p.tags ?? []) df.set(tg, (df.get(tg) ?? 0) + 1)
  const idf = (tg: string) => Math.log(1 + N / (df.get(tg) ?? 1))

  // 각 글이 현재 몇 번이나 남의 추천 목록에 뽑히는지를 근사 — 흔한 태그를 많이 단 글일수록 높다
  const pull = (p: (typeof all)[number]) => (p.tags ?? []).reduce((a, tg) => a + (df.get(tg) ?? 1), 0)
  const maxPull = Math.max(1, ...all.map(pull))

  const self = new Set(tags)
  const selfNorm = Math.sqrt([...self].reduce((a, tg) => a + idf(tg) ** 2, 0)) || 1
  const here = all.find((p) => p.slug === slug)
  const hereTime = here ? parseISO(here.date).getTime() : 0
  const hereSeries = (here as unknown as { series?: string } | undefined)?.series

  const scored = all
    .filter((p) => p.slug !== slug)
    .map((p) => {
      const pt = p.tags ?? []
      const norm = Math.sqrt(pt.reduce((a, tg) => a + idf(tg) ** 2, 0)) || 1
      const dot = pt.filter((tg) => self.has(tg)).reduce((a, tg) => a + idf(tg) ** 2, 0)
      const sim = dot / (selfNorm * norm)
      const sameSeries = hereSeries && (p as unknown as { series?: string }).series === hereSeries
      return {
        post: p,
        score: sim + (sameSeries ? 0.35 : 0) - 0.08 * (pull(p) / maxPull),
        dt: Math.abs(parseISO(p.date).getTime() - hereTime),
      }
    })
    .sort((a, b) => b.score - a.score || a.dt - b.dt || a.post.slug.localeCompare(b.post.slug))

  const out = scored.filter((x) => x.score > 0).slice(0, limit).map((x) => x.post)

  // 항상 3개를 채운다 — 태그가 겹치지 않는 글도 발행일이 가까운 이웃은 읽을 만하다
  if (out.length < limit) {
    for (const x of scored) {
      if (out.length >= limit) break
      if (!out.includes(x.post)) out.push(x.post)
    }
  }
  return out
}

export async function generateStaticParams() {
  const slugs = uniqueSlugs()
  return LOCALES.flatMap((locale) => slugs.map((slug) => ({ locale, slug })))
}

export async function generateMetadata({ params }: PostProps): Promise<Metadata> {
  const { locale, slug } = await params
  if (!isLocale(locale)) return {}
  const found = findPost(locale as Locale, slug)
  if (!found) return {}
  const { post } = found
  const loc = locale as Locale
  // 빌드 시 계산된 SERP 설명. frontmatter description은 ko 중앙값 41자로 스니펫 예산의
  // 절반밖에 못 쓴다 (contentlayer.config.ts의 seoDescription 참고).
  const seo = post.seoDescription || post.description
  const postUrl = `${SITE_URL}/${locale}/posts/${slug}/`
  const ogImgUrl = `${SITE_URL}/${locale}/posts/${slug}/opengraph-image`
  const isIndexable = !(post.noindex || post.editorialOnly || found.isFallback)
  const pubDateSlash = String(post.date).slice(0, 10).replaceAll('-', '/')
  const citationMeta: Record<string, string> = isIndexable
    ? {
        citation_title: post.title,
        citation_author: 'Yoo, Young-Lin',
        citation_publication_date: pubDateSlash,
        citation_online_date: pubDateSlash,
        citation_journal_title: SITE_NAMES[loc],
        citation_language: loc,
        citation_public_url: postUrl,
        citation_fulltext_html_url: postUrl,
        ...(post.tags && post.tags.length > 0 ? { citation_keywords: post.tags.join('; ') } : {}),
      }
    : {}

  return {
    // absolute — " | Younglin's CFD Blog" 접미사(16~21자)를 붙이지 않는다.
    // ko 제목 중앙값이 42자라 접미사까지 붙으면 100%가 SERP에서 잘린다.
    title: { absolute: post.title },
    description: seo,
    // 개념 노트(editorialOnly, 짧은 편집 노트)와 ko 원문 fallback 페이지는 색인에서 뺀다.
    // 페이지는 그대로 공개하되, 색인 대상은 실행 증거가 있는 기술 글로 좁힌다.
    ...(!isIndexable ? { robots: { index: false, follow: true } } : {}),
    keywords: post.tags ?? [],
    alternates: {
      canonical: postUrl,
      languages: hreflangAlternates(`/posts/${slug}`),
      ...(isIndexable
        ? {
            types: {
              'text/markdown': `${postUrl}index.md`,
            },
          }
        : {}),
    },
    openGraph: {
      title: post.title,
      description: seo,
      type: 'article',
      publishedTime: post.date,
      modifiedTime: (post as unknown as { updated?: string }).updated ?? post.date,
      url: postUrl,
      siteName: SITE_NAMES[loc],
      authors: [`${SITE_URL}/${locale}/about/`],
      tags: post.tags,
      locale: OG_LOCALE[loc],
      alternateLocale: LOCALES.filter((l) => l !== loc).map((l) => OG_LOCALE[l]),
      images: [{ url: ogImgUrl, width: 1200, height: 630, type: 'image/png', alt: post.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: seo,
      images: [{ url: ogImgUrl, alt: post.title }],
    },
    ...(Object.keys(citationMeta).length > 0 ? { other: citationMeta } : {}),
  }
}

export default async function PostPage({ params }: PostProps) {
  const { locale, slug } = await params
  if (!isLocale(locale)) notFound()
  const loc = locale as Locale
  const found = findPost(loc, slug)
  if (!found) notFound()
  const { post, isFallback } = found

  const posts = getPublishedPostsForLocale(loc)
  const currentIndex = posts.findIndex((p) => p.slug === slug)
  const prevPost = currentIndex < posts.length - 1 ? posts[currentIndex + 1] : null
  const nextPost = currentIndex > 0 ? posts[currentIndex - 1] : null
  const related = getRelatedPosts(loc, slug, post.tags ?? [])

  const updatedRaw = (post as unknown as { updated?: string }).updated
  const takeawayRaw = (post as unknown as { takeaway?: string }).takeaway
  const hasPython = Boolean((post as unknown as { hasPython?: boolean }).hasPython)
  const doiCitations = ((post as unknown as { doiCitations?: string[] }).doiCitations) ?? []
  const qaPairs = ((post as unknown as { qaPairs?: Array<{ question: string; answer: string }> }).qaPairs) ?? []
  const isIndexable = !(post.noindex || post.editorialOnly || isFallback)
  const relatedTools = isIndexable ? getRelatedToolsForPost(post.tags ?? [], post.slug, 2) : []
  const seriesCtx = getSeriesContext(loc, post.slug)
  const postUrl = `${SITE_URL}/${loc}/posts/${slug}/`
  const readMinutes = parseInt(post.readingTime ?? '0', 10)

  // 브레드크럼 중간 단계: 시리즈가 있으면 시리즈, 없으면 가장 희귀한(=가장 구체적인) 태그.
  // Google은 마크업이 화면에 보이는 것과 일치할 것을 요구하므로 아래 시각 브레드크럼도 같이 바꾼다.
  const rarestTag = (() => {
    const all = posts
    const df = new Map<string, number>()
    for (const p of all) for (const tg of p.tags ?? []) df.set(tg, (df.get(tg) ?? 0) + 1)
    return (post.tags ?? []).filter(hasTagPage).sort((a, b) => (df.get(a) ?? 0) - (df.get(b) ?? 0))[0]
  })()
  const mid = seriesCtx
    ? {
        name: seriesTitle(seriesCtx.series.slug, loc),
        url: `${SITE_URL}/${loc}/series/${seriesCtx.series.slug}/`,
        href: `/${loc}/series/${seriesCtx.series.slug}/`,
      }
    : rarestTag
      ? {
          name: `#${rarestTag}`,
          url: `${SITE_URL}/${loc}/tags/${encodeURIComponent(rarestTag)}/`,
          href: `/${loc}/tags/${encodeURIComponent(rarestTag)}/`,
        }
      : null

  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    '@id': `${postUrl}#article`,
    headline: post.title,
    description: post.seoDescription || post.description,
    abstract: takeawayRaw || post.seoDescription || post.description,
    proficiencyLevel: 'Expert',
    datePublished: post.date,
    dateModified: updatedRaw ?? post.date,
    inLanguage: HREFLANG[loc],
    isAccessibleForFree: true,
    // 번역본은 ko 원문의 번역임을 명시한다 — 같은 글의 5개 사본이 아니라 한 저작물의 번역본들.
    ...(loc !== 'ko' && !isFallback
      ? { translationOfWork: { '@id': `${SITE_URL}/ko/posts/${slug}/#article` } }
      : {}),
    keywords: (post.tags ?? []).join(', '),
    about: (post.tags ?? []).map((tg) => ({ '@type': 'Thing', name: tg })),
    articleSection: seriesCtx ? seriesTitle(seriesCtx.series.slug, loc) : dayMeta(post.date).label,
    ...(seriesCtx ? { position: seriesCtx.index + 1 } : {}),
    wordCount: post.wordCount,
    ...(readMinutes > 0 ? { timeRequired: `PT${readMinutes}M` } : {}),
    author: AUTHOR_REF,
    publisher: PUBLISHER_REF,
    isPartOf: seriesCtx
      ? [
          { '@id': WEBSITE_ID },
          {
            '@type': 'CreativeWorkSeries',
            '@id': `${SITE_URL}/${loc}/series/${seriesCtx.series.slug}/#series`,
            name: seriesTitle(seriesCtx.series.slug, loc),
            url: `${SITE_URL}/${loc}/series/${seriesCtx.series.slug}/`,
          },
        ]
      : { '@id': WEBSITE_ID },
    url: postUrl,
    mainEntityOfPage: { '@type': 'WebPage', '@id': postUrl },
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['article h1', '[data-speakable="summary"]'],
    },
    ...(hasPython && isIndexable
      ? {
          hasPart: [
            {
              '@type': 'SoftwareSourceCode',
              name: `${post.title} — Python verification script`,
              programmingLanguage: 'Python',
              runtimePlatform: 'Python 3 / NumPy',
              codeSampleType: 'full solution',
              author: AUTHOR_REF,
            },
          ],
        }
      : {}),
    ...(doiCitations.length > 0 ? { citation: doiCitations } : {}),
    image: [
      {
        '@type': 'ImageObject',
        url: `${SITE_URL}/${loc}/posts/${slug}/opengraph-image`,
        width: 1200,
        height: 630,
      },
    ],
  }

  // 본문 내 실제로 화면에 렌더링되는 질문형 섹션(## ...?)이 2개 이상 있을 때만 FAQPage를 선언한다.
  const faqJsonLd =
    isIndexable && qaPairs.length >= 2
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          '@id': `${postUrl}#faq`,
          inLanguage: HREFLANG[loc],
          isPartOf: { '@id': `${postUrl}#article` },
          mainEntity: qaPairs.map((qa) => ({
            '@type': 'Question',
            name: qa.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: qa.answer,
            },
          })),
        }
      : null

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAMES[loc], item: `${SITE_URL}/${loc}/` },
      ...(mid ? [{ '@type': 'ListItem', position: 2, name: mid.name, item: mid.url }] : []),
      { '@type': 'ListItem', position: mid ? 3 : 2, name: post.title, item: postUrl },
    ],
  }

  const localeLabel = ({ ko: '한국어', en: 'English', ja: '日本語', zh: '中文', es: 'Español' } as const)[loc]

  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(articleJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(breadcrumbJsonLd) }} />
      {faqJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(faqJsonLd) }} />
      )}
      <ReadingProgress />
      <PostNavShortcuts prevUrl={prevPost ? `/${loc}/posts/${prevPost.slug}` : undefined} nextUrl={nextPost ? `/${loc}/posts/${nextPost.slug}` : undefined} />
      <MarkAsRead id={post.slug} />

      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-x-2">
        <Link
          href={`/${loc}`}
          className="link-hover-text inline-flex min-h-9 items-center"
          style={{ fontSize: 13, color: 'var(--text-faint)' }}
        >
          {SITE_NAMES[loc]}
        </Link>
        {mid && (
          <>
            <span aria-hidden="true" style={{ color: 'var(--text-faint)', fontSize: 13 }}>/</span>
            <Link
              href={mid.href}
              className="link-hover-text-accent inline-flex min-h-9 items-center"
              style={{ fontSize: 13, color: 'var(--text-faint)' }}
            >
              {mid.name}
            </Link>
          </>
        )}
      </nav>

      {isFallback && (
        <div
          className="mb-6 rounded-md px-4 py-2.5 text-xs"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderLeft: '3px solid var(--accent)',
            color: 'var(--text-muted)',
          }}
        >
          {t(loc, 'post.translationFallback', { locale: localeLabel })}
        </div>
      )}

      {loc !== 'ko' && !isFallback && (
        <p className="mb-6 text-xs" style={{ color: 'var(--text-muted)' }}>
          {t(loc, 'post.translatedFrom')}{' '}
          <Link href={`/ko/posts/${slug}/`} hrefLang="ko" lang="ko" style={{ color: 'var(--accent)' }}>
            {t(loc, 'post.translatedFromLink')}
          </Link>
        </p>
      )}

      <h1
        className="display"
        style={{
          fontSize: 'clamp(1.75rem, 7vw, 36px)',
          fontWeight: 700,
          letterSpacing: '-0.025em',
          lineHeight: 1.2,
          margin: '0 0 14px',
          color: 'var(--text)',
        }}
      >
        {post.title}
      </h1>

      {(() => {
        // 데크는 독자가 처음 읽는 한 문장이다. description은 SERP 스니펫이라
        // 검색으로 들어온 사람에게는 방금 본 문장을 그대로 반복하는 셈이 된다.
        // takeaway가 있으면 시맨틱 핵심 결론 블록(data-speakable="summary")으로 노출해
        // 독자 스캐닝과 AEO(Featured Snippet · AI Overview · Perplexity 즉답 추출)를 동시에 강화한다.
        const dek = takeawayRaw || post.description
        if (!dek) return null
        if (takeawayRaw && isIndexable) {
          return (
            <aside
              aria-label={TAKEAWAY_LABEL[loc]}
              data-speakable="summary"
              style={{
                borderLeft: '2px solid var(--accent)',
                paddingLeft: 14,
                margin: '0 0 20px',
                maxWidth: 680,
              }}
            >
              <div
                className="mono mb-1 text-[10px] font-semibold uppercase tracking-[0.16em]"
                style={{ color: 'var(--accent)' }}
              >
                {TAKEAWAY_LABEL[loc]}
              </div>
              <p
                style={{
                  fontSize: 'clamp(1rem, 4.2vw, 17px)',
                  color: 'var(--text)',
                  lineHeight: 1.65,
                  margin: 0,
                }}
              >
                {takeawayRaw}
              </p>
            </aside>
          )
        }
        return (
          <p
            data-speakable="summary"
            style={{ fontSize: 'clamp(1rem, 4.2vw, 17.5px)', color: 'var(--text-muted)', lineHeight: 1.65, margin: '0 0 18px', maxWidth: 680 }}
          >
            {dek}
          </p>
        )
      })()}

      <div className="mb-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-b pb-5 text-xs" style={{ color: 'var(--text-faint)', borderColor: 'var(--border-soft)' }}>
        {/* 화면의 저자 표기는 JSON-LD author.name(Young-Lin Yoo)과 같은 철자여야 검색엔진이 둘을 같은 사람으로 묶는다.
            ko 독자에게는 한글 이름을 먼저 보여 준다. rel="author"는 저자 프로필 링크임을 기계가 읽게 한다. */}
        <Link href={`/${loc}/about/`} rel="author" className="link-hover-text-accent" style={{ color: 'var(--text-muted)' }}>
          {loc === 'ko' ? '유영린 (Young-Lin Yoo)' : 'Young-Lin Yoo (유영린)'}
        </Link>
        <span aria-hidden="true">·</span>
        <span>{t(loc, 'post.publishedOn')} <time className="tabular" dateTime={post.date}>{format(parseISO(post.date), 'yyyy.MM.dd')}</time></span>
        {updatedRaw && updatedRaw !== post.date && (
          <span title={t(loc, 'post.updated')}>
            ({t(loc, 'post.updated')} <time className="tabular" dateTime={updatedRaw}>{format(parseISO(updatedRaw), 'yyyy.MM.dd')}</time>)
          </span>
        )}
        {post.editorialOnly && <span className="font-medium" style={{ color: 'var(--text-muted)' }}>{t(loc, 'post.editorialOnly')}</span>}
        {post.readingTime && <><span aria-hidden="true">·</span><span>{post.readingTime}</span></>}
        <span aria-hidden="true">·</span>
        <PostStatLine slug={post.slug} locale={loc} />
        {post.tags && post.tags.length > 0 && (
          <span className="flex w-full min-w-0 flex-wrap gap-x-3 gap-y-1">
            {post.tags.map((tg) => hasTagPage(tg) ? (
              <Link
                key={tg}
                href={`/${loc}/tags/${encodeURIComponent(tg)}`}
                className="break-all link-hover-text-accent"
                style={{ color: 'var(--text-muted)' }}
              >
                #{tg}
              </Link>
            ) : (
              <span key={tg} className="break-all" style={{ color: 'var(--text-muted)' }}>#{tg}</span>
            ))}
          </span>
        )}
      </div>

      {!post.editorialOnly && <JumpToSim label={t(loc, 'post.jumpToSim')} />}
      <SeriesNav locale={loc} ctx={seriesCtx} />

      <TableOfContents />

      <Mdx code={post.body.code} />
      {!post.editorialOnly && <AdSlot />}
      <MathCopyLatex />
      <ReadingPosition postId={post.slug} />
      <QuoteShare />
      <LinkPreview />

      <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-y py-5" style={{ borderColor: 'var(--border-soft)' }}>
        <PostFeedback postId={post.slug} />
        <div className="post-tools flex flex-wrap items-center gap-1">
          <ReadingFontSize />
          <ReadingFocusMode />
          <CiteButton title={post.title} date={post.date} slug={post.slug} />
          <BookmarkButton postId={post.slug} />
          <PrintButton />
          <ShareButton title={post.title} />
        </div>
      </div>

      <PostSourceLinks locale={loc} slug={post.slug} showMarkdown={isIndexable} />

      <Comments slug={post.slug} />

      {relatedTools.length > 0 && (
        <section className="mt-12" aria-label={RELATED_TOOLS_HEADING[loc]}>
          <h2 className="mb-3 text-base font-semibold" style={{ color: 'var(--text)' }}>
            {RELATED_TOOLS_HEADING[loc]}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {relatedTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/${loc}/tools/${tool.slug}/`}
                className="prev-next-card group flex flex-col gap-1 rounded-xl p-4"
                style={{ border: '1px solid var(--border-soft)', background: 'var(--surface)' }}
              >
                <span className="text-sm font-medium leading-snug link-hover-accent group-hover:text-[var(--accent)]" style={{ color: 'var(--text)' }}>
                  {tool.title[loc] ?? tool.title.en} →
                </span>
                <span className="line-clamp-2 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {tool.desc[loc] ?? tool.desc.en}
                </span>
                <span className="mono mt-1 line-clamp-1 text-[10px]" style={{ color: 'var(--text-faint)' }}>
                  {tool.formula}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {related.length > 0 && (
        <div className="mt-14">
          <h2 className="mb-4 text-lg font-semibold" style={{ color: 'var(--text)' }}>
            {t(loc, 'post.related')}
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {related.map((r) => (
              <Link
                key={r.slug}
                href={`/${loc}/posts/${r.slug}`}
                className="prev-next-card group flex flex-col gap-1.5 rounded-xl p-4"
                style={{ border: '1px solid var(--border-soft)' }}
              >
                <span className="text-sm font-medium leading-snug link-hover-accent group-hover:text-[var(--accent)]" style={{ color: 'var(--text)' }}>
                  {r.title}
                </span>
                {r.description && (
                  <span className="line-clamp-2 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {r.description}
                  </span>
                )}
                <div className="mt-auto flex items-center gap-1.5 pt-1 text-[10px] tabular-nums" style={{ color: 'var(--text-faint)' }}>
                  <span>{format(parseISO(r.date), 'yyyy.MM.dd')}</span>
                  {r.readingTime && (
                    <>
                      <span>·</span>
                      <span>{r.readingTime}</span>
                    </>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <nav className="mt-10 grid grid-cols-2 gap-3">
        {prevPost ? (
          <Link
            href={`/${loc}/posts/${prevPost.slug}`}
            className="prev-next-card group rounded-xl p-4 text-left"
            style={{ border: '1px solid var(--border-soft)' }}
          >
            <div className="text-xs" style={{ color: 'var(--text-faint)' }}>← {t(loc, 'post.previous')}</div>
            <div className="mt-1.5 text-[15px] font-medium leading-snug" style={{ color: 'var(--text)' }}>{prevPost.title}</div>
          </Link>
        ) : <div />}
        {nextPost ? (
          <Link
            href={`/${loc}/posts/${nextPost.slug}`}
            className="prev-next-card group rounded-xl p-4 text-right"
            style={{ border: '1px solid var(--border-soft)' }}
          >
            <div className="text-xs" style={{ color: 'var(--text-faint)' }}>{t(loc, 'post.next')} →</div>
            <div className="mt-1.5 text-[15px] font-medium leading-snug" style={{ color: 'var(--text)' }}>{nextPost.title}</div>
          </Link>
        ) : <div />}
      </nav>

      <CfdReviewCallout source="post" />

      <AuthorBio />
    </article>
  )
}
