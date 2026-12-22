import { postsForLocale } from '@/lib/tags'
import { compareDesc, parseISO, format } from 'date-fns'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import curation from '@/components/featured-cfd.json'
import { LOCALES, isLocale, t, SITE_NAMES, OG_LOCALE, HREFLANG, hreflangAlternates, type Locale } from '@/lib/i18n'
import { SITE_URL } from '@/lib/site'
import { jsonLdHtml, slash, PERSON_ID, WEBSITE_ID } from '@/lib/jsonld'

interface AboutProps {
  params: Promise<{ locale: string }>
}

export async function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: AboutProps): Promise<Metadata> {
  const { locale } = await params
  const loc = isLocale(locale) ? locale : 'en'
  const title = t(loc, 'about.title')
  const description = t(loc, 'about.intro')
  const url = slash(`${SITE_URL}/${locale}/about`)
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: hreflangAlternates('/about'),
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
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  }
}

export default async function AboutPage({ params }: AboutProps) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const loc = locale as Locale

  // 저자 정보는 [locale]/layout.tsx의 Person 노드 하나뿐이다. 여기서는 그것을 가리키는
  // ProfilePage만 선언한다 (예전에는 @id 없는 두 번째 Person이 url까지 다르게 들고 있었다).
  const profileJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    '@id': `${SITE_URL}/${loc}/about/#webpage`,
    url: `${SITE_URL}/${loc}/about/`,
    name: t(loc, 'about.title'),
    description: t(loc, 'about.intro'),
    inLanguage: HREFLANG[loc],
    isPartOf: { '@id': WEBSITE_ID },
    mainEntity: { '@id': PERSON_ID },
  }

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAMES[loc], item: `${SITE_URL}/${loc}/` },
      { '@type': 'ListItem', position: 2, name: t(loc, 'about.title'), item: `${SITE_URL}/${loc}/about/` },
    ],
  }

  // Prefer the current language for reader-visible recent articles.
  const published = postsForLocale(loc)
    .sort((a, b) => compareDesc(parseISO(a.date), parseISO(b.date)))
  const recentPosts = published.filter(p => !p.editorialOnly && !p.noindex).slice(0, 3)

  return (
    <div className="max-w-none">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(profileJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(breadcrumbJsonLd) }} />
      <h1
        className="display mb-4"
        style={{ fontSize: 36, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text)' }}
      >
        {t(loc, 'about.title')}
      </h1>
      <p className="mb-8 text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        {t(loc, 'about.intro')}
      </p>

      <section aria-labelledby="author-background" className="mb-10">
        <h2 id="author-background" className="display mb-2 text-xl font-semibold">{t(loc, 'about.authorBackground.title')}</h2>
        <p className="mb-3 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>{t(loc, 'about.authorBackground.body')}</p>
        <ul className="space-y-2 text-sm">
          <li><a href="https://doi.org/10.6108/KSPE.2017.21.5.071" target="_blank" rel="noopener noreferrer" className="underline">{t(loc, 'about.authorBackground.paper')}</a></li>
          <li><a href="https://github.com/younglin90" target="_blank" rel="noopener noreferrer" className="underline">GitHub · younglin90</a></li>
          <li><a href="https://scholar.google.com/citations?user=5nhG4gIAAAAJ" target="_blank" rel="noopener noreferrer me" className="underline">Google Scholar · Young-Lin Yoo</a></li>
        </ul>
      </section>

      <section id="editorial-practice" aria-labelledby="editorial-practice-title" className="mb-10">
        <h2 id="editorial-practice-title" className="display mb-2 text-xl font-semibold" style={{ color: 'var(--text)' }}>
          {curation.locales[loc].editor}
        </h2>
        <p className="mb-2 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {curation.locales[loc].principles}
        </p>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {curation.locales[loc].ads}
        </p>
      </section>

      <section id="reading-and-corrections" aria-labelledby="reading-and-corrections-title" className="mb-10 rounded-lg border p-5" style={{ borderColor: 'var(--border)' }}>
        <h2 id="reading-and-corrections-title" className="display mb-3 text-xl font-semibold">{t(loc, 'about.readerValue.title')}</h2>
        <p className="mb-3 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>{t(loc, 'about.readerValue.scope')}</p>
        <p className="mb-3 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>{t(loc, 'about.readerValue.corrections')}</p>
        <ul className="space-y-2 text-sm">
          <li><Link href={`/${loc}/posts/`} className="underline">{t(loc, 'archive.title')}</Link></li>
          <li><a href="https://github.com/younglin90/my-tech-blog-web" target="_blank" rel="noopener noreferrer" className="underline">{t(loc, 'about.readerValue.source')}</a></li>
          <li><Link href={`/${loc}/privacy/`} className="underline">{t(loc, 'footer.privacy')}</Link></li>
        </ul>
      </section>

      <section className="mb-10">
        <h2
          className="mb-4 text-xl font-semibold"
          style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
        >
          {t(loc, 'about.researchInterests')}
        </h2>
        <ul className="space-y-2">
          {[1, 2, 3, 4, 5].map((n) => {
            const item = t(loc, `about.interest${n}`)
            return (
            <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--accent)' }} />
              {item}
            </li>
            )
          })}
        </ul>
      </section>

      <section className="mb-10">
        <h2
          className="mb-4 text-xl font-semibold"
          style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
        >
          {t(loc, 'about.techStack')}
        </h2>
        <div className="flex flex-wrap gap-2">
          {[
            'Next.js 16',
            'Contentlayer',
            'Tailwind CSS 4',
            'KaTeX',
            'rehype-pretty-code',
            'Cloudflare Pages',
          ].map((tech) => (
            <span
              key={tech}
              className="rounded px-2.5 py-1 text-xs font-medium"
              style={{ background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
            >
              {tech}
            </span>
          ))}
        </div>
      </section>

      {recentPosts.length > 0 && (
        <section className="mb-10">
          <div className="mb-4 flex items-center justify-between">
            <h2
              className="text-xl font-semibold"
              style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
            >
              {t(loc, 'about.recentPosts')}
            </h2>
            <Link href={`/${loc}/posts/`} className="link-hover-text-accent text-xs">
              {t(loc, 'about.allPosts')} →
            </Link>
          </div>
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {recentPosts.map((post) => (
              <div key={post.slug} className="py-3">
                <Link href={`/${loc}/posts/${post.slug}`} className="link-hover-accent text-sm font-medium">
                  {post.title}
                </Link>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-faint)' }}>
                  {format(parseISO(post.date), 'MMM d, yyyy')}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section id="contact">
        <h2
          className="mb-4 text-xl font-semibold"
          style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
        >
          {t(loc, 'about.contact')}
        </h2>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {t(loc, 'about.contactBody')}{' '}
          <a
            href="https://github.com/younglin90"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium underline underline-offset-4 transition-opacity hover:opacity-75"
            style={{ color: 'var(--accent)' }}
          >
            GitHub
          </a>
          .
        </p>
      </section>
    </div>
  )
}
