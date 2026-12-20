import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { LOCALES, isLocale, t, SITE_NAMES, OG_LOCALE, HREFLANG, hreflangAlternates, type Locale } from '@/lib/i18n'
import { CALCULATORS, getCategoryLabel } from '@/lib/calculators'
import { CALCULATOR_COMPONENTS } from '@/components/calculators'
import { ToolFormula } from '@/components/ToolFormula'
import { ToolInsightPanel } from '@/components/ToolInsightPanel'
import { ToolGuide, getToolGuideCopy } from '@/components/ToolGuide'
import { ToolViewTracker } from '@/components/ToolViewTracker'
import { CfdReviewCallout } from '@/components/CfdReviewCallout'
import { SITE_URL } from '@/lib/site'
import { jsonLdHtml, slash, WEBSITE_ID, AUTHOR_REF, PUBLISHER_REF } from '@/lib/jsonld'
import { getRelatedPostsForTool } from '@/lib/tool-post-links'

const RELATED_ARTICLES_HEADING: Record<Locale, string> = {
  ko: '관련 검증 아티클',
  en: 'Related Verified Articles',
  ja: '関連する検証記事',
  zh: '相关验证文章',
  es: 'Artículos Verificados Relacionados',
}

const TOOL_INTENT_RE: Record<Locale, RegExp> = {
  ko: /(계산기|시각화|분석기|플래너|스위트|맵|추정)/i,
  en: /(calculator|visualizer|analyzer|planner|suite|estimator|map|solver)/i,
  ja: /(計算|可視化|解析|プランナー|スイート|マップ)/i,
  zh: /(计算|可视化|分析|规划|套件|图)/i,
  es: /(calculadora|visualizador|analizador|planificador|suite|mapa)/i,
}

function buildToolSerpTitle(rawTitle: string, loc: Locale): string {
  if (TOOL_INTENT_RE[loc].test(rawTitle)) return rawTitle
  switch (loc) {
    case 'ko':
      return `${rawTitle} 계산기`
    case 'en':
      return `${rawTitle} Calculator`
    case 'ja':
      return `${rawTitle} 計算ツール`
    case 'zh':
      return `${rawTitle}计算器`
    case 'es':
      return `Calculadora de ${rawTitle}`
  }
}

function buildToolSerpDescription(rawDesc: string, formula: string, loc: Locale): string {
  const budget = loc === 'en' || loc === 'es' ? 158 : 88
  const shortFormula = formula.split(/\s{2,}|,\s+/)[0]?.trim() ?? ''
  if (!shortFormula || rawDesc.length >= budget - 14) return rawDesc
  const candidate = `${rawDesc} (${shortFormula})`
  return candidate.length <= budget ? candidate : rawDesc
}

function buildToolFormulaQuestion(rawTitle: string, loc: Locale): string {
  switch (loc) {
    case 'ko':
      return `${rawTitle} 계산에 사용되는 지배 공식은 무엇인가요?`
    case 'en':
      return `What governing formula does the ${rawTitle} calculator use?`
    case 'ja':
      return `${rawTitle}の計算に使われる支配式は何ですか？`
    case 'zh':
      return `${rawTitle}计算器使用的控制公式是什么？`
    case 'es':
      return `¿Qué fórmula gobernante utiliza la calculadora de ${rawTitle}?`
  }
}

interface Props {
  params: Promise<{ locale: string; slug: string }>
}

export async function generateStaticParams() {
  return LOCALES.flatMap((locale) => CALCULATORS.filter(c => !c.aliasOf).map((c) => ({ locale, slug: c.slug })))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params
  const c = CALCULATORS.find((x) => x.slug === slug)
  if (!c) return {}
  const loc = isLocale(locale) ? locale : 'en'
  const canonicalSlug = c.aliasOf ?? slug
  const rawTitle = c.title[loc] ?? c.title.en
  const rawDesc = c.desc[loc] ?? c.desc.en
  const title = buildToolSerpTitle(rawTitle, loc)
  const description = buildToolSerpDescription(rawDesc, c.formula, loc)
  const url = slash(`${SITE_URL}/${locale}/tools/${canonicalSlug}`)
  const ogImgUrl = `${SITE_URL}/${locale}/tools/${canonicalSlug}/opengraph-image`
  return {
    title,
    description,
    keywords: c.tags,
    alternates: {
      canonical: url,
      languages: hreflangAlternates(`/tools/${canonicalSlug}`),
      types: {
        'text/markdown': `${url}index.md`,
      },
    },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAMES[loc],
      locale: OG_LOCALE[loc],
      alternateLocale: LOCALES.filter((l) => l !== loc).map((l) => OG_LOCALE[l]),
      type: 'website',
      images: [{ url: ogImgUrl, width: 1200, height: 630, type: 'image/png', alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImgUrl],
    },
  }
}

export default async function CalculatorPage({ params }: Props) {
  const { locale, slug } = await params
  if (!isLocale(locale)) notFound()
  const meta = CALCULATORS.find((c) => c.slug === slug)
  if (!meta) notFound()
  const Component = CALCULATOR_COMPONENTS[slug]
  if (!Component) notFound()
  const loc = locale as Locale
  const canonicalSlug = meta.aliasOf ?? meta.slug
  const canonicalMeta = CALCULATORS.find((tool) => tool.slug === canonicalSlug) ?? meta
  const listed = CALCULATORS.filter((tool) => !tool.aliasOf)
  const categoryTools = listed.filter((tool) => tool.category === meta.category)
  const categoryLabel = getCategoryLabel(meta.category, loc)
  const categoryIndex = categoryTools.findIndex((tool) => tool.slug === canonicalSlug)
  const previousInCategory = categoryIndex > 0 ? categoryTools[categoryIndex - 1] : null
  const nextInCategory = categoryIndex >= 0 && categoryIndex < categoryTools.length - 1 ? categoryTools[categoryIndex + 1] : null
  // 사이드바에는 현재 도구 주변 6개만. 나머지는 카탈로그의 카테고리 필터로 보낸다.
  const windowStart = Math.max(0, Math.min(categoryIndex - 2, categoryTools.length - 6))
  const categoryWindow = categoryTools.slice(windowStart, windowStart + 6)
  const related = listed
    .filter((tool) => tool.slug !== canonicalSlug)
    .map((tool) => {
      const sameCategory = tool.category === meta.category ? 3 : 0
      const sharedTags = tool.tags.filter((tag) => meta.tags.includes(tag)).length
      return { tool, score: sameCategory + sharedTags }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
  const relatedArticles = getRelatedPostsForTool(loc, canonicalMeta, 3)
  const toolUrl = `${SITE_URL}/${loc}/tools/${canonicalSlug}/`
  const rawTitle = canonicalMeta.title[loc] ?? canonicalMeta.title.en
  const rawDesc = canonicalMeta.desc[loc] ?? canonicalMeta.desc.en
  const { guide, headings } = getToolGuideCopy(canonicalMeta.category, loc)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    '@id': `${toolUrl}#app`,
    name: buildToolSerpTitle(rawTitle, loc),
    alternateName: rawTitle,
    description: rawDesc,
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: getCategoryLabel(meta.category, loc),
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    url: toolUrl,
    inLanguage: HREFLANG[loc],
    keywords: meta.tags.join(', '),
    featureList: [
      `Formula: ${canonicalMeta.formula}`,
      getCategoryLabel(meta.category, loc),
      ...canonicalMeta.tags,
    ],
    image: `${SITE_URL}/${loc}/tools/${canonicalSlug}/opengraph-image`,
    isPartOf: { '@id': WEBSITE_ID },
    publisher: PUBLISHER_REF,
    author: AUTHOR_REF,
  }

  // 화면에 실제로 렌더링되는 ToolFormula + ToolGuide(결과 읽는 법 · 적용 한계)와 1:1 일치하는 FAQ 스키마
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${toolUrl}#faq`,
    inLanguage: HREFLANG[loc],
    isPartOf: { '@id': `${toolUrl}#app` },
    mainEntity: [
      {
        '@type': 'Question',
        name: buildToolFormulaQuestion(rawTitle, loc),
        acceptedAnswer: {
          '@type': 'Answer',
          text: `${rawDesc} (${canonicalMeta.formula})`,
        },
      },
      {
        '@type': 'Question',
        name: `${headings.read} — ${rawTitle}`,
        acceptedAnswer: {
          '@type': 'Answer',
          text: guide.read,
        },
      },
      {
        '@type': 'Question',
        name: `${headings.limit} — ${rawTitle}`,
        acceptedAnswer: {
          '@type': 'Answer',
          text: guide.limit,
        },
      },
    ],
  }

  // BreadcrumbList는 최상위 노드여야 Google이 브레드크럼 리치 결과로 인식한다.
  // 예전에는 WebApplication의 breadcrumb 속성 안에 중첩돼 있었고 사이트 루트도 빠져 있었다.
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAMES[loc], item: `${SITE_URL}/${loc}/` },
      { '@type': 'ListItem', position: 2, name: t(loc, 'nav.tools'), item: `${SITE_URL}/${loc}/tools/` },
      { '@type': 'ListItem', position: 3, name: rawTitle, item: toolUrl },
    ],
  }

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(faqJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(breadcrumbJsonLd) }} />
      <ToolViewTracker slug={meta.slug} />
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--text-faint)' }}>
        <Link href={`/${loc}/`} className="link-hover-text inline-flex min-h-9 items-center">
          {SITE_NAMES[loc]}
        </Link>
        <span aria-hidden="true">/</span>
        <Link href={`/${loc}/tools/`} className="link-hover-text-accent inline-flex min-h-9 items-center">
          {t(loc, 'nav.tools')}
        </Link>
      </nav>
      <div className="grid gap-6 xl:grid-cols-[1fr,280px]">
        <div>
          <h1 className="display mb-2" style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text)' }}>
            {meta.title[loc] ?? meta.title.en}
          </h1>
          <p className="mb-5 text-sm" style={{ color: 'var(--text-muted)', lineHeight: 1.7 }}>
            {meta.desc[loc] ?? meta.desc.en}
          </p>
          {meta.aliasOf && (
            <p className="mb-4 text-sm" style={{ color: 'var(--text-muted)' }}>
              <Link href={`/${loc}/tools/${canonicalMeta.slug}`} className="link-hover-accent" style={{ color: 'var(--accent)' }}>
                {t(loc, 'tools.mergedInto', { title: canonicalMeta.title[loc] ?? canonicalMeta.title.en })}
              </Link>
            </p>
          )}
          <ToolInsightPanel meta={meta} locale={loc} categoryLabel={categoryLabel} />
          <ToolFormula formula={meta.formula} label={t(loc, 'tools.formula')} renderedLabel={t(loc, 'tools.rendered')} asciiLabel={t(loc, 'tools.ascii')} />

          <Component />
          <ToolGuide meta={meta} locale={loc} />

          <div className="mt-8 flex flex-wrap gap-2">
            {meta.tags.map((tag) => (
              <Link key={tag} href={`/${loc}/tools?q=${encodeURIComponent(tag)}`} className="tag-pill-sm">
                {tag}
              </Link>
            ))}
          </div>
        </div>

        <aside className="space-y-4">
          {(previousInCategory || nextInCategory) && (
            <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div className="mb-3 text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>
                {t(loc, 'tools.continueCategory')}
              </div>
              <div className="space-y-2">
                {previousInCategory && (
                  <Link
                    href={`/${loc}/tools/${previousInCategory.slug}`}
                    className="block rounded-lg px-3 py-2 transition-colors"
                    style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}
                  >
                    <div className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>
                      {t(loc, 'post.previous')}
                    </div>
                    <div className="mt-1 text-sm font-medium" style={{ color: 'var(--text)' }}>
                      {previousInCategory.title[loc] ?? previousInCategory.title.en}
                    </div>
                  </Link>
                )}
                {nextInCategory && (
                  <Link
                    href={`/${loc}/tools/${nextInCategory.slug}`}
                    className="block rounded-lg px-3 py-2 transition-colors"
                    style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}
                  >
                    <div className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>
                      {t(loc, 'post.next')}
                    </div>
                    <div className="mt-1 text-sm font-medium" style={{ color: 'var(--text)' }}>
                      {nextInCategory.title[loc] ?? nextInCategory.title.en}
                    </div>
                  </Link>
                )}
              </div>
            </div>
          )}

          {categoryTools.length > 1 && (
            <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <span className="text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>
                  {t(loc, 'tools.moreInCategory')}
                </span>
                <span className="mono text-[10px] tabular-nums" style={{ color: 'var(--text-faint)' }}>{categoryLabel}</span>
              </div>
              <ul className="space-y-0.5">
                {categoryWindow.map((tool) => {
                  const active = tool.slug === canonicalSlug
                  return (
                    <li key={tool.slug}>
                      <Link
                        href={`/${loc}/tools/${tool.slug}`}
                        className="flex min-h-9 items-center rounded-md px-2 text-sm transition-colors"
                        style={{
                          background: active ? 'var(--accent-glow)' : 'transparent',
                          color: active ? 'var(--accent)' : 'var(--text-muted)',
                          fontWeight: active ? 600 : 400,
                        }}
                        aria-current={active ? 'page' : undefined}
                      >
                        <span className="line-clamp-1">{tool.title[loc] ?? tool.title.en}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
              {categoryTools.length > categoryWindow.length && (
                <Link
                  href={`/${loc}/tools?cat=${meta.category}`}
                  className="mt-2 inline-flex min-h-11 items-center text-xs font-medium"
                  style={{ color: 'var(--accent)' }}
                >
                  {t(loc, 'tools.categoryAll', { count: String(categoryTools.length) })} →
                </Link>
              )}
            </div>
          )}

          {related.length > 0 && (
            <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div className="mb-2 text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>
                {t(loc, 'tools.related')}
              </div>
              <ul className="space-y-0.5">
                {related.slice(0, 4).map(({ tool }) => (
                  <li key={tool.slug}>
                    <Link
                      href={`/${loc}/tools/${tool.slug}`}
                      className="flex min-h-9 items-center rounded-md px-2 text-sm link-hover-accent"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span className="line-clamp-1">{tool.title[loc] ?? tool.title.en}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {relatedArticles.length > 0 && (
            <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
              <div className="mb-2 text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>
                {RELATED_ARTICLES_HEADING[loc]}
              </div>
              <ul className="space-y-2">
                {relatedArticles.map((article) => (
                  <li key={article.slug}>
                    <Link
                      href={`/${loc}/posts/${article.slug}/`}
                      className="block rounded-md px-2 py-1.5 text-sm leading-snug link-hover-accent"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span className="line-clamp-2">{article.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <details className="rounded-xl p-4 text-sm" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <summary className="min-h-9 cursor-pointer py-1 text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>
              {t(loc, 'tools.aboutTool')}
            </summary>
            <div className="mt-2 text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>{t(loc, 'tools.runtime')}</div>
            <div className="mt-1" style={{ color: 'var(--text-muted)' }}>{t(loc, 'tools.runtimeBody')}</div>
            <div className="mt-3 text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-faint)' }}>{t(loc, 'tools.bestFor')}</div>
            <div className="mt-1" style={{ color: 'var(--text-muted)' }}>{t(loc, 'tools.bestForBody')}</div>
          </details>
        </aside>
      </div>
      <CfdReviewCallout source="tool" />
    </div>
  )
}
