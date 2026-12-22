'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Github, BookOpen, ShieldCheck } from 'lucide-react'
import { localePathPrefix, t, type Locale } from '@/lib/i18n'
import { Subscribe } from '@/components/Subscribe'
import { SupportLinks } from '@/components/SupportLinks'

const AUTHOR_DISPLAY: Record<Locale, string> = {
  ko: '유영린 (Young-Lin Yoo)',
  en: 'Young-Lin Yoo (유영린)',
  ja: 'Young-Lin Yoo (유영린)',
  zh: 'Young-Lin Yoo (유영린)',
  es: 'Young-Lin Yoo (유영린)',
}

export function AuthorBio() {
  const pathname = usePathname() ?? '/'
  const { locale } = localePathPrefix(pathname)
  const authorName = AUTHOR_DISPLAY[locale] ?? AUTHOR_DISPLAY.en

  return (
    <aside
      className="mt-14 flex flex-col gap-5 border-t pt-8"
      style={{ borderColor: 'var(--border-soft)' }}
    >
      <div className="flex items-start gap-4">
        <Link
          href={`/${locale}/about/`}
          aria-label={authorName}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-semibold transition-opacity hover:opacity-85"
          style={{ background: 'var(--accent-glow)', color: 'var(--accent)', fontFamily: 'var(--font-display)', fontSize: 22 }}
        >
          Y
        </Link>
        <div className="min-w-0">
          <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>
            <Link href={`/${locale}/about/`} className="link-hover-accent">
              {authorName}
            </Link>
          </p>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>{t(locale, 'author.role')}</p>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {t(locale, 'author.bio')}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <a
              href="https://github.com/younglin90"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-75"
              style={{ color: 'var(--accent)' }}
            >
              <Github className="h-3.5 w-3.5" />
              GitHub
            </a>
            <a
              href="https://doi.org/10.6108/KSPE.2017.21.5.071"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-75"
              style={{ color: 'var(--text-muted)' }}
            >
              <BookOpen className="h-3.5 w-3.5" />
              KSPE Paper (DOI) ↗
            </a>
            <a
              href="https://scholar.google.com/citations?user=5nhG4gIAAAAJ"
              target="_blank"
              rel="noopener noreferrer me"
              className="inline-flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-75"
              style={{ color: 'var(--text-muted)' }}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Google Scholar ↗
            </a>
            <Link
              href={`/${locale}/about/#editorial-practice`}
              className="inline-flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-75"
              style={{ color: 'var(--text-muted)' }}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {t(locale, 'footer.editorial')}
            </Link>
          </div>
        </div>
      </div>
      <Subscribe />
      <SupportLinks source="author" />
    </aside>
  )
}
