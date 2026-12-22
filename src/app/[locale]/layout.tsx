import { LOCALES, isLocale, t, SITE_NAMES, OG_LOCALE, HREFLANG, hreflangAlternates, type Locale } from '@/lib/i18n'
import { jsonLdHtml, PERSON_ID, ORG_ID, WEBSITE_ID } from '@/lib/jsonld'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/site'

export async function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

interface LocaleLayoutProps {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: LocaleLayoutProps): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const loc = locale as Locale
  const siteName = SITE_NAMES[loc]
  const description = t(loc, 'home.subtitle')
  const url = `${SITE_URL}/${loc}/`

  return {
    title: { default: siteName, template: `%s | ${siteName}` },
    description,
    alternates: {
      canonical: url,
      languages: hreflangAlternates(''),
    },
    openGraph: {
      title: siteName,
      description,
      url,
      siteName,
      locale: OG_LOCALE[loc],
      alternateLocale: LOCALES.filter((l) => l !== loc).map((l) => OG_LOCALE[l]),
      type: 'website',
      // 자식 라우트가 자기 opengraph-image를 갖고 있지 않으면 이걸 물려받는다.
      // 태그 상세 약 1,970개마다 카드를 굽는 건 빌드 시간·파일 수 대비 이득이 없고,
      // 대부분 noindex 대상이다. 공유될 때 빈 카드로 나가지 않게만 보장한다.
      images: [{ url: `${SITE_URL}/${loc}/opengraph-image`, width: 1200, height: 630, type: 'image/png', alt: siteName }],
    },
    twitter: {
      card: 'summary_large_image',
      title: siteName,
      description,
      images: [`${SITE_URL}/${loc}/opengraph-image`],
    },
  }
}

export default async function LocaleLayout({ children, params }: LocaleLayoutProps) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const loc = locale as Locale

  // 사이트 전역 구조화 데이터. Person / Organization / WebSite를 고정 @id로 묶어
  // 하나의 엔티티 그래프로 만든다 (예전에는 서로를 참조하지 않는 섬이었다).
  // locale이 달라도 엔티티는 하나이므로 노드 내용은 locale-invariant로 둔다.
  const personJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': PERSON_ID,
    name: 'Young-Lin Yoo',
    alternateName: ['Younglin Yoo', 'Younglin', '유영린'],
    jobTitle: 'Computational Fluid Dynamics Researcher',
    description:
      'CFD researcher specializing in compressible multiphase flows, Riemann solvers, interface capturing, and reproducible numerical experiments.',
    url: `${SITE_URL}/en/about/`,
    // sameAs는 "같은 사람을 가리키는 다른 프로필"만 담는다. 논문 DOI는 사람이 아니라 저작물이므로
    // 아래 subjectOf(ScholarlyArticle, author = 이 Person)로만 연결한다.
    sameAs: [
      'https://github.com/younglin90',
      'https://scholar.google.com/citations?user=5nhG4gIAAAAJ',
    ],
    mainEntityOfPage: { '@id': `${SITE_URL}/en/about/#webpage` },
    knowsLanguage: LOCALES.map((l) => HREFLANG[l]),
    knowsAbout: [
      'Computational Fluid Dynamics',
      'Compressible Multiphase Flow',
      'Riemann Solvers',
      'Interface Capturing',
      'Lattice Boltzmann Method',
      'OpenFOAM',
      'Numerical Methods',
      'Finite Volume Method',
      'Discontinuous Galerkin Method',
      'Low-Mach Preconditioning',
    ],
    subjectOf: [
      {
        '@type': 'ScholarlyArticle',
        '@id': 'https://doi.org/10.6108/KSPE.2017.21.5.071',
        url: 'https://doi.org/10.6108/KSPE.2017.21.5.071',
        sameAs: 'https://doi.org/10.6108/KSPE.2017.21.5.071',
        author: { '@id': PERSON_ID },
      },
    ],
  }

  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': ORG_ID,
    name: "Younglin's CFD Blog",
    alternateName: ["영린's CFD Blog", 'CFD.Lab', 'cfdblog.cc'],
    url: `${SITE_URL}/`,
    sameAs: [
      'https://github.com/younglin90',
      'https://github.com/younglin90/my-tech-blog-web',
    ],
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_URL}/icon-512.png`,
      width: 512,
      height: 512,
    },
    founder: { '@id': PERSON_ID },
    publishingPrinciples: `${SITE_URL}/${loc}/about/#editorial-practice`,
    correctionsPolicy: `${SITE_URL}/${loc}/about/#reading-and-corrections`,
  }

  // WebSite 노드는 사이트에 하나뿐이다. 지원 5개 언어를 배열로 명시하고 도구 검색 엔드포인트를 연결한다.
  const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    url: `${SITE_URL}/`,
    name: "Younglin's CFD Blog",
    alternateName: ["영린's CFD Blog", 'CFD.Lab', 'cfdblog.cc'],
    inLanguage: LOCALES.map((l) => HREFLANG[l]),
    author: { '@id': PERSON_ID },
    publisher: { '@id': ORG_ID },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/${loc}/tools/?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  }

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(personJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(organizationJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(websiteJsonLd) }} />
      {children}
    </>
  )
}
