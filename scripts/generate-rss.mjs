import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { PUBLIC_LOCALES as LOCALES } from './lib/publication.mjs'
import { join } from 'path'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? 'https://cfdblog.cc').replace(/\/$/, '')
const HOST = new URL(SITE_URL).hostname
const NOREPLY_EMAIL = `noreply@${HOST}`
const SITE_TITLE = "Younglin's CFD Blog"

const LOCALE_META = {
  ko: { iso: 'ko-KR', desc: 'CFD 엔지니어를 위한 기술 저널 — 수식, 코드, 인터랙티브 시각화', editor: '유영린 (Young-Lin Yoo)' },
  en: { iso: 'en-US', desc: 'Field notes from a compressible multiphase CFD researcher — equations, code, interactive visualizations', editor: 'Young-Lin Yoo' },
  ja: { iso: 'ja-JP', desc: '圧縮性多相流CFD研究者の作業ノート — 数式、コード、インタラクティブ可視化', editor: 'Young-Lin Yoo' },
  zh: { iso: 'zh-CN', desc: '可压缩多相流CFD研究者的工作笔记 — 公式、代码、交互式可视化', editor: 'Young-Lin Yoo' },
  es: { iso: 'es-ES', desc: 'Notas de campo de un investigador en CFD multifase compresible — ecuaciones, código, visualizaciones interactivas', editor: 'Young-Lin Yoo' },
}

function loadAllPosts() {
  const raw = readFileSync(join(process.cwd(), '.contentlayer/generated/Post/_index.json'), 'utf-8')
  return JSON.parse(raw).filter((p) => !p.draft && !p.noindex && !p.editorialOnly)
}

function postSlug(p) {
  return p.slug || (p._raw?.flattenedPath ?? '').replace(/^[a-z]{2}\//, '')
}

function postLocale(p) {
  return p.locale || (p._raw?.flattenedPath ?? '').match(/^([a-z]{2})\//)?.[1] || 'ko'
}

/** locale별 포스트 목록: 해당 locale 실제 번역본만 수록해 언어 혼입과 noindex fallback 노출을 막는다. */
function postsForLocale(allPosts, locale) {
  const bySlug = new Map()
  allPosts.filter((p) => postLocale(p) === locale).forEach((p) => bySlug.set(postSlug(p), p))
  return Array.from(bySlug.values()).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}

/** Strip MDX/JSX/frontmatter for a plain-text excerpt */
function extractExcerpt(raw, maxChars = 1500) {
  const text = raw
    .replace(/^---[\s\S]*?---/, '')
    .replace(/^import\s+.*$/gm, '')
    .replace(/<[^>]+>/g, '')
    .replace(/```[\s\S]*?```/g, '[code block]')
    .replace(/\$\$[\s\S]*?\$\$/g, '[equation]')
    .replace(/\$[^$]+\$/g, '[math]')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/#{1,6}\s+/g, '')
    .replace(/[*_`~]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text.length > maxChars ? text.slice(0, maxChars) + '…' : text
}

function latestDateUTC(posts) {
  if (!posts.length) return new Date().toUTCString()
  const maxMs = Math.max(...posts.map((p) => new Date(p.updated ?? p.date).getTime()))
  return new Date(maxMs).toUTCString()
}

function generateRss(posts, locale) {
  const meta = LOCALE_META[locale]
  const items = posts.map((post) => {
    const slug = postSlug(post)
    // trailingSlash: true canonical과 100% 일치
    const url = `${SITE_URL}/${locale}/posts/${slug}/`
    const categories = (post.tags ?? []).map((t) => `      <category>${t}</category>`).join('\n')
    const metaStr = [post.readingTime, post.wordCount ? `${post.wordCount.toLocaleString()} words` : null]
      .filter(Boolean).join(' · ')
    const summaryBase = post.takeaway ? `${post.takeaway}\n\n${post.seoDescription || post.description}` : (post.seoDescription || post.description)
    const excerpt = post.body?.raw ? extractExcerpt(post.body.raw) : summaryBase
    const desc = metaStr ? `${summaryBase}\n\n[${metaStr}]` : summaryBase
    return `
    <item>
      <title><![CDATA[${post.title}]]></title>
      <description><![CDATA[${desc}]]></description>
      <content:encoded><![CDATA[${post.takeaway ? `Key Takeaway: ${post.takeaway}\n\n` : ''}${excerpt}

---
Read more: ${url}
Markdown mirror: ${url}index.md]]></content:encoded>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${new Date(post.date).toUTCString()}</pubDate>
      <author>${NOREPLY_EMAIL} (${meta.editor})</author>${categories ? '\n' + categories : ''}
    </item>`
  }).join('')

  const feedPath = locale === 'ko' ? '/feed.xml' : `/feed-${locale}.xml`
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${SITE_TITLE} (${locale})</title>
    <description>${meta.desc}</description>
    <link>${SITE_URL}/${locale}/</link>
    <atom:link href="${SITE_URL}${feedPath}" rel="self" type="application/rss+xml"/>
    <language>${meta.iso}</language>
    <managingEditor>${NOREPLY_EMAIL} (${meta.editor})</managingEditor>
    <lastBuildDate>${latestDateUTC(posts)}</lastBuildDate>
    <ttl>1440</ttl>${items}
  </channel>
</rss>`
}

function generateJsonFeed(posts, locale) {
  const meta = LOCALE_META[locale]
  const feedPath = locale === 'ko' ? '/feed.json' : `/feed-${locale}.json`
  return JSON.stringify({
    version: 'https://jsonfeed.org/version/1.1',
    title: `${SITE_TITLE} (${locale})`,
    home_page_url: `${SITE_URL}/${locale}/`,
    feed_url: `${SITE_URL}${feedPath}`,
    description: meta.desc,
    language: meta.iso,
    authors: [{ name: meta.editor, url: `${SITE_URL}/${locale}/about/` }],
    items: posts.map((post) => {
      const slug = postSlug(post)
      const url = `${SITE_URL}/${locale}/posts/${slug}/`
      const bodyText = post.body?.raw ? extractExcerpt(post.body.raw, 2000) : (post.seoDescription || post.description)
      return {
        id: url,
        url,
        title: post.title,
        summary: post.takeaway || post.seoDescription || post.description,
        content_text: post.takeaway ? `${post.takeaway}\n\n${bodyText}` : bodyText,
        date_published: new Date(post.date).toISOString(),
        ...(post.updated ? { date_modified: new Date(post.updated).toISOString() } : {}),
        tags: post.tags ?? [],
        _markdown_url: `${url}index.md`,
        ...(post.readingTime ? { _reading_time: post.readingTime } : {}),
        ...(post.wordCount ? { _word_count: post.wordCount } : {}),
      }
    }),
  }, null, 2)
}

const allPosts = loadAllPosts()
const outDir = join(process.cwd(), 'out')
mkdirSync(outDir, { recursive: true })

for (const locale of LOCALES) {
  const posts = postsForLocale(allPosts, locale)
  const xmlName = locale === 'ko' ? 'feed.xml' : `feed-${locale}.xml`
  const jsonName = locale === 'ko' ? 'feed.json' : `feed-${locale}.json`
  writeFileSync(join(outDir, xmlName), generateRss(posts, locale))
  writeFileSync(join(outDir, jsonName), generateJsonFeed(posts, locale))
}

console.log(`Generated: out/feed.xml, out/feed.json + per-locale feeds (${LOCALES.join(', ')})`)

// sitemap index — Next.js generateSitemaps()는 /sitemap/{id}.xml만 생성하고
// 정적 export 환경에서는 root /sitemap.xml 인덱스를 만들지 않음. 수동 생성.
// 각 자식 sitemap에서 실제 최신 <lastmod>를 추출해 기록한다 (빌드 시각 하드코딩 금지).
function childSitemapLastmod(locale) {
  const childFile = join(outDir, 'sitemap', `${locale}.xml`)
  if (existsSync(childFile)) {
    const xml = readFileSync(childFile, 'utf-8')
    const dates = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)]
      .map((m) => m[1])
      .filter(Boolean)
      .sort()
    if (dates.length > 0) return dates[dates.length - 1]
  }
  const localePosts = postsForLocale(allPosts, locale)
  if (localePosts.length > 0) {
    const maxMs = Math.max(...localePosts.map((p) => new Date(p.updated ?? p.date).getTime()))
    return new Date(maxMs).toISOString()
  }
  return new Date().toISOString().split('T')[0]
}

const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${LOCALES.map((l) => `  <sitemap>
    <loc>${SITE_URL}/sitemap/${l}.xml</loc>
    <lastmod>${childSitemapLastmod(l)}</lastmod>
  </sitemap>`).join('\n')}
</sitemapindex>`
writeFileSync(join(outDir, 'sitemap.xml'), sitemapIndex)
console.log(`Generated: out/sitemap.xml (index of ${LOCALES.length} per-locale sitemaps with content-derived lastmod)`)
