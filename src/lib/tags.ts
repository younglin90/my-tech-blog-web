import { allPosts } from 'contentlayer/generated'
import type { Locale } from '@/lib/i18n'

// Individual tag filters contain lists rather than independent articles.
// Keep them available to every reader, but omit them from the search sitemap.
/** locale별 유효 포스트 집합 (해당 locale 우선 + ko fallback, draft 제외). */
export function postsForLocale(locale: Locale) {
  const bySlug = new Map<string, (typeof allPosts)[number]>()
  allPosts.filter((p) => !p.draft && p.locale === 'ko').forEach((p) => bySlug.set(p.slug, p))
  if (locale !== 'ko') {
    allPosts.filter((p) => !p.draft && p.locale === locale).forEach((p) => bySlug.set(p.slug, p))
  }
  return Array.from(bySlug.values())
}

/** 태그 → 포스트 수. */
export function tagFrequency(locale: Locale): Map<string, number> {
  const df = new Map<string, number>()
  for (const tg of postsForLocale(locale).flatMap((p) => p.tags ?? [])) {
    df.set(tg, (df.get(tg) ?? 0) + 1)
  }
  return df
}
