import { allPosts } from 'contentlayer/generated'
import type { Locale } from '@/lib/i18n'
import { minPostsPerTagPage } from '@/lib/publication.json'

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

/**
 * 태그 페이지를 만들 태그. 글이 한두 편뿐인 태그 페이지는 목록 한 줄짜리 빈약한 화면이라
 * 만들지 않고, 글에서도 링크 없이 글자로만 보여 준다 (src/lib/publication.json의 minPostsPerTagPage).
 */
let tagPages: Set<string> | null = null
export function hasTagPage(tag: string): boolean {
  tagPages ??= new Set([...tagFrequency('ko')].filter(([, n]) => n >= minPostsPerTagPage).map(([tg]) => tg))
  return tagPages.has(tag)
}
