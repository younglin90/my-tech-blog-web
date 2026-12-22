import '@/styles/globals.css'
import { Fraunces, Geist, JetBrains_Mono } from 'next/font/google'
import { ThemeProvider } from '@/components/ThemeProvider'
import { BackToTop } from '@/components/BackToTop'
import { MobileNav } from '@/components/MobileNav'
import { KeyboardShortcuts } from '@/components/KeyboardShortcuts'
import { SiteHeader } from '@/components/SiteHeader'
import { SiteFooter } from '@/components/SiteFooter'
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister'
import type { Metadata, Viewport } from 'next'
import { SITE_URL } from '@/lib/site'
import { ADSENSE } from '@/lib/monetization'
import { PageviewBeacon } from '@/components/PageviewBeacon'

// Display / hero — editorial authority (see DESIGN.md)
const fraunces = Fraunces({
  subsets: ['latin'],
  axes: ['opsz'],
  variable: '--font-display',
  display: 'swap',
})

// Body / UI — clean, tabular-nums friendly
const geist = Geist({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
})

// Code / mono — ligatures, code blocks
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
})

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#08111f' },
    { media: '(prefers-color-scheme: light)', color: '#fafaf9' },
  ],
}

// Root metadata는 locale-neutral 영어 기본. 페이지별 metadata는
// src/app/[locale]/layout.tsx의 generateMetadata가 locale-specific 값으로 덮어쓴다.
export const metadata: Metadata = {
  title: {
    default: "Younglin's CFD Blog",
    template: "%s | Younglin's CFD Blog",
  },
  description: 'Field notes from a compressible multiphase CFD researcher — Riemann solvers, interface capturing, paper reviews.',
  metadataBase: new URL(SITE_URL),
  // <meta name="author">는 사이트 이름이 아니라 글쓴이(사람)여야 한다. E-E-A-T 신호이자
  // AI 답변 엔진이 인용할 때 저자로 표기하는 값이다. JSON-LD의 Person.name과 같은 철자로 맞춘다.
  authors: [{ name: 'Young-Lin Yoo', url: `${SITE_URL}/en/about/` }],
  creator: 'Young-Lin Yoo',
  publisher: "Younglin's CFD Blog",
  category: 'technology',
  // 색인 대상 페이지의 기본 robots 지시문. Google은 max-image-preview:large가 없으면 Discover와 검색
  // 결과에 큰 썸네일을 쓰지 않는다(developers.google.com/search/docs/appearance/google-discover).
  // max-snippet:-1은 스니펫 길이 상한을 두지 않는다는 뜻이다. noindex 페이지는 자기 robots로 이 값을 통째로 덮는다.
  robots: {
    index: true,
    follow: true,
    'max-image-preview': 'large',
    'max-snippet': -1,
    'max-video-preview': -1,
  },
  openGraph: {
    title: "Younglin's CFD Blog",
    description: 'Field notes from a compressible multiphase CFD researcher',
    url: SITE_URL,
    siteName: "Younglin's CFD Blog",
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: "Younglin's CFD Blog",
    description: 'Field notes from a compressible multiphase CFD researcher',
  },
  // Search Console 인증: 환경변수 NEXT_PUBLIC_GOOGLE_VERIFICATION 등에 등록하면 자동 inject
  ...(process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION ||
   process.env.NEXT_PUBLIC_BING_VERIFICATION ||
   process.env.NEXT_PUBLIC_NAVER_VERIFICATION
    ? {
        verification: {
          ...(process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION
            ? { google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION }
            : {}),
          // Bing과 Naver를 둘 다 등록하면 예전 코드는 두 번째 spread가 `other`를 통째로 덮어써
          // Bing 인증 메타가 사라졌다. 한 객체로 합친다.
          ...(process.env.NEXT_PUBLIC_BING_VERIFICATION || process.env.NEXT_PUBLIC_NAVER_VERIFICATION
            ? {
                other: {
                  ...(process.env.NEXT_PUBLIC_BING_VERIFICATION
                    ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_VERIFICATION }
                    : {}),
                  ...(process.env.NEXT_PUBLIC_NAVER_VERIFICATION
                    ? { 'naver-site-verification': process.env.NEXT_PUBLIC_NAVER_VERIFICATION }
                    : {}),
                },
              }
            : {}),
        },
      }
    : {}),
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-touch-icon.png',
  },
  ...(ADSENSE.client ? { other: { 'google-adsense-account': ADSENSE.client } } : {}),
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="alternate" type="application/rss+xml" hrefLang="ko" title="영린's CFD Blog RSS (KO)" href="/feed.xml" />
        <link rel="alternate" type="application/feed+json" hrefLang="ko" title="영린's CFD Blog JSON Feed (KO)" href="/feed.json" />
        <link rel="alternate" type="application/rss+xml" hrefLang="en" title="Younglin's CFD Blog RSS (EN)" href="/feed-en.xml" />
        <link rel="alternate" type="application/feed+json" hrefLang="en" title="Younglin's CFD Blog JSON Feed (EN)" href="/feed-en.json" />
        <link rel="alternate" type="application/rss+xml" hrefLang="ja" title="Younglin's CFD Blog RSS (JA)" href="/feed-ja.xml" />
        <link rel="alternate" type="application/feed+json" hrefLang="ja" title="Younglin's CFD Blog JSON Feed (JA)" href="/feed-ja.json" />
        <link rel="alternate" type="application/rss+xml" hrefLang="zh" title="Younglin's CFD Blog RSS (ZH)" href="/feed-zh.xml" />
        <link rel="alternate" type="application/feed+json" hrefLang="zh" title="Younglin's CFD Blog JSON Feed (ZH)" href="/feed-zh.json" />
        <link rel="alternate" type="application/rss+xml" hrefLang="es" title="Younglin's CFD Blog RSS (ES)" href="/feed-es.xml" />
        <link rel="alternate" type="application/feed+json" hrefLang="es" title="Younglin's CFD Blog JSON Feed (ES)" href="/feed-es.json" />
        <link rel="alternate" type="text/plain" title="LLMs.txt — AI & RAG Corpus Index" href="/llms.txt" />
        <link rel="search" type="application/opensearchdescription+xml" title="Younglin's CFD Blog" href="/opensearch.xml" />
      </head>
      <body
        className={`${fraunces.variable} ${geist.variable} ${jetbrainsMono.variable} min-h-screen antialiased`}
        style={{ fontFamily: 'var(--font-body, system-ui, sans-serif)' }}
      >
        <PageviewBeacon />
        {/* 글자 크기 선호를 첫 페인트 전에 적용한다. hydration 후에 적용하면
            'large'를 고른 재방문자는 본문 전체가 1.0 → 1.2로 리플로우되는 걸 보게 된다. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var s=localStorage.getItem('cfd-lab-reading-scale');" +
              "var f={sm:'1',md:'1.1',lg:'1.2'}[s];" +
              "if(f)document.documentElement.style.setProperty('--reading-scale',f)}catch(e){}",
          }}
        />
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <ServiceWorkerRegister />
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:px-4 focus:py-2 focus:text-sm focus:font-medium"
            style={{ background: 'var(--accent)', color: 'var(--bg)' }}
          >
            Skip to content
          </a>
          <SiteHeader />
          <div className="mx-auto max-w-3xl px-4 pt-10 pb-24 sm:px-7 sm:pt-14 sm:pb-12">
            <main id="main-content" className="animate-fade-up">{children}</main>
            <KeyboardShortcuts />
            <MobileNav />
            <BackToTop />
            <SiteFooter />
          </div>
        </ThemeProvider>
      </body>
    </html>
  )
}
