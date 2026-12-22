#!/usr/bin/env node
/**
 * scripts/generate-llms.mjs — GEO (Generative Engine Optimization) 정적 코퍼스 & Markdown 미러 생성기
 *
 * 생성 산출물 (모두 정적 out/ 아래에 배치되어 Cloudflare Pages Functions 호출 0건):
 *   1. out/llms.txt              — llmstxt.org 표준 루트 디스커버리 인덱스
 *   2. out/llms-{locale}.txt     — 5개 언어(ko/en/ja/zh/es)별 전 기술 아티클·계산기·시리즈 디렉토리
 *   3. out/llms-full.txt         — AI/RAG 수집기용 전체 검증 기술 아티클 클린 마크다운 통합 코퍼스
 *   4. out/{locale}/posts/{slug}/index.md & out/{locale}/posts/{slug}.md
 *                                — JSX/번들 노이즈를 제거하고 원본 LaTeX 수식·실행 검증 Python 코드·
 *                                  stdout 결과·절대 링크·학술 인용문을 보존한 클린 Markdown 미러
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { PUBLIC_LOCALES as LOCALES, dropHeldLinksFromMarkdown } from './lib/publication.mjs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { SERIES, resolveSeries } from '../src/lib/series-rules.mjs'

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? 'https://cfdblog.cc').replace(/\/$/, '')
const HREFLANG = {
  ko: 'ko-KR',
  en: 'en-US',
  ja: 'ja-JP',
  zh: 'zh-CN',
  es: 'es-ES',
}
const LOCALE_NAMES = {
  ko: '한국어 (Korean)',
  en: 'English',
  ja: '日本語 (Japanese)',
  zh: '中文 (Simplified Chinese)',
  es: 'Español (Spanish)',
}

const OUT_DIR = join(process.cwd(), 'out')

function loadIndexablePosts() {
  const raw = readFileSync(join(process.cwd(), '.contentlayer/generated/Post/_index.json'), 'utf-8')
  return JSON.parse(raw).filter((p) => !p.draft && !p.noindex && !p.editorialOnly)
}

function loadToolGuides() {
  const tsSource = readFileSync(join(process.cwd(), 'src/components/ToolGuide.tsx'), 'utf-8')
  const { outputText } = ts.transpileModule(tsSource, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
    },
  })
  const mod = { exports: {} }
  runInNewContext(outputText, {
    exports: mod.exports,
    module: mod,
    React: { createElement: () => null },
  })
  return mod.exports.getToolGuideCopy
}

function loadGlossary() {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), 'src/lib/glossary.json'), 'utf-8'))
  } catch {
    return {}
  }
}

/**
 * 공식 TypeScript transpileModule로 src/lib/calculators.ts의 메타데이터를 안전하게 로드한다.
 */
function loadCalculators() {
  const tsSource = readFileSync(join(process.cwd(), 'src/lib/calculators.ts'), 'utf-8')
  const { outputText } = ts.transpileModule(tsSource, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  })
  const mod = { exports: {} }
  runInNewContext(outputText, { exports: mod.exports, module: mod })
  const { CALCULATORS, CATEGORY_LABELS, CATEGORY_ORDER, FEATURED_CALCULATOR_SLUGS } = mod.exports
  return {
    calculators: CALCULATORS.filter((c) => !c.aliasOf),
    categoryLabels: CATEGORY_LABELS,
    categoryOrder: CATEGORY_ORDER,
    featuredSlugs: FEATURED_CALCULATOR_SLUGS,
  }
}

function postSlug(p) {
  return p.slug || (p._raw?.flattenedPath ?? '').replace(/^[a-z]{2}\//, '')
}

function postLocale(p) {
  return p.locale || (p._raw?.flattenedPath ?? '').match(/^([a-z]{2})\//)?.[1] || 'ko'
}

function postSeriesSlug(p) {
  return p.series || resolveSeries({ tags: p.tags ?? [] }) || 'uncategorized'
}

/**
 * MDX 원문에서 React import와 JSX 시각화 태그를 깔끔한 마크다운 설명으로 치환하고,
 * LaTeX 수식($...$, $$...$$), 코드 블록, stdout 블록, 표는 100% 원형 보존한다.
 * 상대 내부 링크는 외부 LLM/RAG 컨텍스트에서도 깨지지 않도록 SITE_URL 절대 경로로 승격한다.
 */
function mdxToCleanMarkdownBody(raw, locale, slug) {
  const liveUrl = `${SITE_URL}/${locale}/posts/${slug}/`
  const withoutFrontmatter = (raw ?? '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')

  // 코드 펜스 내부는 건드리지 않도록 분할 처리한다.
  const segments = dropHeldLinksFromMarkdown(withoutFrontmatter).split(/(```[\s\S]*?```)/g)
  const processed = segments.map((seg, idx) => {
    if (idx % 2 === 1) return seg // fenced code block 그대로 보존
    return seg
      .replace(/^import\s+.*from\s+['"][^'"]+['"];?\s*$/gm, '')
      .replace(/^\s*<([A-Z][A-Za-z0-9_]*)\b[^>]*\/>\s*$/gm, (_, comp) =>
        `> **[Interactive Simulation: \`${comp}\`]** — Run and manipulate parameters live at ${liveUrl}`,
      )
      .replace(/\]\(\/(ko|en|ja|zh|es)(\/[^)\s]*)\)/g, `](${SITE_URL}/$1$2)`)
      .replace(/\]\(\/(verification\/[^)\s]+)\)/g, `](${SITE_URL}/$1)`)
  })

  return processed.join('').replace(/\n{3,}/g, '\n\n').trim()
}

function buildArticleMarkdown(post, localesAvailable) {
  const locale = postLocale(post)
  const slug = postSlug(post)
  const date = String(post.date).slice(0, 10)
  const updated = post.updated ? String(post.updated).slice(0, 10) : null
  const canonicalUrl = `${SITE_URL}/${locale}/posts/${slug}/`
  const seriesSlug = postSeriesSlug(post)
  const seriesObj = SERIES.find((s) => s.slug === seriesSlug)
  const seriesName = seriesObj ? (seriesObj.title[locale] ?? seriesObj.title.en) : null
  const tags = (post.tags ?? []).join(', ')
  const year = date.slice(0, 4)
  const month = date.slice(5, 7)
  const bibKey = `yoo${year}_${slug.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/-/g, '_').slice(0, 24)}`

  const altLinks = localesAvailable
    .filter((l) => l !== locale)
    .map((l) => `[${l.toUpperCase()}](${SITE_URL}/${l}/posts/${slug}/)`)
    .join(' · ')

  const headerLines = [
    `# ${post.title}`,
    '',
    `- **Author:** Young-Lin Yoo (유영린), ${SITE_URL}/${locale}/about/`,
    `- **Published:** ${date}${updated && updated !== date ? ` (Updated: ${updated})` : ''}`,
    `- **Canonical URL:** ${canonicalUrl}`,
    `- **Language:** ${HREFLANG[locale] ?? locale}${altLinks ? ` (Translations: ${altLinks})` : ''}`,
    ...(seriesName ? [`- **Series:** ${seriesName} (${SITE_URL}/${locale}/series/${seriesSlug}/)`] : []),
    ...(tags ? [`- **Tags:** ${tags}`] : []),
    ...(post.takeaway ? [`- **Key Finding:** ${post.takeaway}`] : []),
    `- **Summary:** ${post.seoDescription || post.description}`,
    '',
    '---',
    '',
  ]

  const cleanBody = mdxToCleanMarkdownBody(post.body?.raw ?? '', locale, slug)

  const footerLines = [
    '',
    '---',
    '',
    `### Citation`,
    '',
    `Yoo, Young-Lin (${year}). "${post.title}." *Younglin's CFD Blog*. ${canonicalUrl}`,
    '',
    '```bibtex',
    `@misc{${bibKey},`,
    `  author       = {Yoo, Young-Lin},`,
    `  title        = {{${post.title}}},`,
    `  year         = {${year}},`,
    `  month        = {${month}},`,
    `  howpublished = {Younglin's CFD Blog (cfdblog.cc)},`,
    `  url          = {${canonicalUrl}}`,
    `}`,
    '```',
    '',
  ]

  return headerLines.join('\n') + cleanBody + '\n' + footerLines.join('\n')
}

function loadFeaturedSlugs() {
  try {
    const raw = readFileSync(join(process.cwd(), 'src/components/featured-cfd.json'), 'utf-8')
    return JSON.parse(raw).slugs ?? []
  } catch {
    return []
  }
}

const allPosts = loadIndexablePosts()
const featuredSlugs = loadFeaturedSlugs()
const getToolGuideCopy = loadToolGuides()
const glossaryData = loadGlossary()
const { calculators, categoryLabels, categoryOrder, featuredSlugs: featuredCalcSlugs } = loadCalculators()

const localesBySlug = new Map()
for (const p of allPosts) {
  const s = postSlug(p)
  if (!localesBySlug.has(s)) localesBySlug.set(s, [])
  localesBySlug.get(s).push(postLocale(p))
}

// --- 1. 포스트별 클린 Markdown 미러 생성 -----------------------------------
let mdMirrorsWritten = 0
for (const post of allPosts) {
  const locale = postLocale(post)
  const slug = postSlug(post)
  const avail = LOCALES.filter((l) => (localesBySlug.get(slug) ?? []).includes(l))
  const md = buildArticleMarkdown(post, avail)

  const postDir = join(OUT_DIR, locale, 'posts', slug)
  mkdirSync(postDir, { recursive: true })
  writeFileSync(join(postDir, 'index.md'), md, 'utf-8')
  writeFileSync(join(OUT_DIR, locale, 'posts', `${slug}.md`), md, 'utf-8')
  mdMirrorsWritten++
}

// --- 1b. 계산기 도구별 & 용어집 클린 Markdown 스펙/사전 미러 생성 ------------
let toolMirrorsWritten = 0
for (const locale of LOCALES) {
  for (const tool of calculators) {
    const tTitle = tool.title[locale] ?? tool.title.en
    const tDesc = tool.desc[locale] ?? tool.desc.en
    const catName = categoryLabels[tool.category]?.[locale] ?? categoryLabels[tool.category]?.en ?? tool.category
    const { guide, headings } = getToolGuideCopy(tool.category, locale)
    const toolUrl = `${SITE_URL}/${locale}/tools/${tool.slug}/`
    const altLinks = LOCALES.filter((l) => l !== locale)
      .map((l) => `[${l.toUpperCase()}](${SITE_URL}/${l}/tools/${tool.slug}/)`)
      .join(' · ')

    const toolMd = [
      `# ${tTitle}`,
      '',
      `- **Category:** ${catName}`,
      `- **Interactive Calculator URL:** ${toolUrl}`,
      `- **Language:** ${HREFLANG[locale] ?? locale} (Translations: ${altLinks})`,
      `- **Keywords:** ${(tool.tags ?? []).join(', ')}`,
      '',
      `## Summary`,
      '',
      tDesc,
      '',
      `## Governing Formula`,
      '',
      '```text',
      tool.formula,
      '```',
      '',
      `## ${headings.read}`,
      '',
      guide.read,
      '',
      `## ${headings.limit}`,
      '',
      guide.limit,
      '',
      '---',
      '',
      `Run this interactive CFD engineering tool in your browser at ${toolUrl}`,
      '',
    ].join('\n')

    const toolDir = join(OUT_DIR, locale, 'tools', tool.slug)
    mkdirSync(toolDir, { recursive: true })
    writeFileSync(join(toolDir, 'index.md'), toolMd, 'utf-8')
    toolMirrorsWritten++
  }

  // 용어집 Markdown 사전 미러: out/{locale}/glossary/index.md
  const titleBySlug = new Map(
    allPosts.filter((p) => postLocale(p) === locale).map((p) => [postSlug(p), p.title]),
  )
  const glossaryEntries = Object.entries(glossaryData).sort(([a], [b]) => a.localeCompare(b))
  const glossaryLines = [
    `# CFD Technical Glossary — ${LOCALE_NAMES[locale]} (${SITE_URL}/${locale}/glossary/)`,
    '',
    `> Canonical definitions and article cross-references for ${glossaryEntries.length} computational fluid dynamics (CFD) terms by Young-Lin Yoo.`,
    '',
  ]
  for (const [term, entry] of glossaryEntries) {
    const defText = entry[locale] || entry.en || entry.ko || ''
    const anchor = encodeURIComponent(term.toLowerCase())
    glossaryLines.push(`## ${term}`)
    glossaryLines.push('')
    glossaryLines.push(defText)
    glossaryLines.push(`- **Permalink:** ${SITE_URL}/${locale}/glossary/#${anchor}`)
    if (entry.wiki) glossaryLines.push(`- **External Reference:** ${entry.wiki}`)
    const linkedPosts = (entry.posts ?? []).filter((p) => titleBySlug.has(p.slug)).slice(0, 5)
    if (linkedPosts.length > 0) {
      glossaryLines.push(
        `- **Related Articles:** ${linkedPosts
          .map((p) => `[${titleBySlug.get(p.slug)}](${SITE_URL}/${locale}/posts/${p.slug}/)`)
          .join(' · ')}`,
      )
    }
    glossaryLines.push('')
  }
  const glossaryDir = join(OUT_DIR, locale, 'glossary')
  mkdirSync(glossaryDir, { recursive: true })
  writeFileSync(join(glossaryDir, 'index.md'), glossaryLines.join('\n'), 'utf-8')
}

// --- 2. 언어별 전체 디렉토리 out/llms-{locale}.txt -------------------------
for (const locale of LOCALES) {
  const posts = allPosts
    .filter((p) => postLocale(p) === locale)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  const lines = [
    `# Younglin's CFD Blog — ${LOCALE_NAMES[locale]} Corpus (${SITE_URL}/${locale}/)`,
    '',
    `> Technical CFD journal by Young-Lin Yoo (${LOCALE_NAMES[locale]} edition). Covers compressible multiphase flows, Riemann solvers, low-Mach preconditioning, interface capturing (VOF/THINC/Allen–Cahn), lattice Boltzmann methods, FEM/DG, and reproducible Python numerical experiments.`,
    '',
    `- Author: Young-Lin Yoo (유영린). Profile: ${SITE_URL}/${locale}/about/ | Peer-reviewed publication: https://doi.org/10.6108/KSPE.2017.21.5.071`,
    `- Editorial & Verification Policy: ${SITE_URL}/${locale}/about/#editorial-practice`,
    `- Executed Grid-Convergence Dataset (CSV + Python): ${SITE_URL}/${locale}/verification/`,
    `- CFD Glossary: ${SITE_URL}/${locale}/glossary/ (Markdown: ${SITE_URL}/${locale}/glossary/index.md)`,
    `- Interactive CFD Calculators (${calculators.length} tools): ${SITE_URL}/${locale}/tools/`,
    `- Root LLM Index: ${SITE_URL}/llms.txt | Full Technical Corpus: ${SITE_URL}/llms-full.txt`,
    '',
    `## Verified Technical Articles by Topic Series (${posts.length} articles)`,
    '',
  ]

  const bySeries = new Map()
  for (const p of posts) {
    const s = postSeriesSlug(p)
    if (!bySeries.has(s)) bySeries.set(s, [])
    bySeries.get(s).push(p)
  }

  const orderedSeries = [
    ...SERIES.map((s) => s.slug).filter((slug) => bySeries.has(slug)),
    ...[...bySeries.keys()].filter((slug) => !SERIES.some((s) => s.slug === slug)),
  ]

  for (const sSlug of orderedSeries) {
    const sObj = SERIES.find((s) => s.slug === sSlug)
    const sTitle = sObj ? (sObj.title[locale] ?? sObj.title.en) : sSlug
    const group = bySeries.get(sSlug) ?? []
    lines.push(`### ${sTitle} (${SITE_URL}/${locale}/series/${sSlug}/)`)
    if (sObj?.description?.[locale]) {
      lines.push(`${sObj.description[locale]}`)
    }
    lines.push('')
    for (const p of group) {
      const slug = postSlug(p)
      const date = String(p.date).slice(0, 10)
      const summary = p.takeaway || p.seoDescription || p.description
      lines.push(
        `- [${p.title}](${SITE_URL}/${locale}/posts/${slug}/index.md) ([HTML](${SITE_URL}/${locale}/posts/${slug}/)) (${date}): ${summary}`,
      )
    }
    lines.push('')
  }

  lines.push(`## Interactive CFD Engineering Calculators (${calculators.length} tools)`)
  lines.push('')
  for (const cat of categoryOrder) {
    const catTools = calculators.filter((c) => c.category === cat)
    if (catTools.length === 0) continue
    const catName = categoryLabels[cat]?.[locale] ?? categoryLabels[cat]?.en ?? cat
    lines.push(`### ${catName}`)
    lines.push('')
    for (const tool of catTools) {
      const tTitle = tool.title[locale] ?? tool.title.en
      const tDesc = tool.desc[locale] ?? tool.desc.en
      lines.push(`- [${tTitle}](${SITE_URL}/${locale}/tools/${tool.slug}/index.md) ([Live Tool](${SITE_URL}/${locale}/tools/${tool.slug}/)): ${tDesc} — Formula: \`${tool.formula}\``)
    }
    lines.push('')
  }

  writeFileSync(join(OUT_DIR, `llms-${locale}.txt`), lines.join('\n'), 'utf-8')
}

// --- 3. 루트 표준 인덱스 out/llms.txt (llmstxt.org 규격) --------------------
const enPosts = allPosts
  .filter((p) => postLocale(p) === 'en')
  .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

const enBySlug = new Map(enPosts.map((p) => [postSlug(p), p]))
const featuredPosts = featuredSlugs.map((s) => enBySlug.get(s)).filter(Boolean)
const recentPosts = enPosts.filter((p) => !featuredSlugs.includes(postSlug(p))).slice(0, 30)
const featuredCalcs = calculators.filter((c) => featuredCalcSlugs.includes(c.slug))

const LANGUAGE_IN_ENGLISH = { ko: 'Korean', en: 'English', ja: 'Japanese', zh: 'Simplified Chinese', es: 'Spanish' }

const rootLlms = [
  `# Younglin's CFD Blog (cfdblog.cc)`,
  '',
  `> Computational fluid dynamics (CFD) research and engineering journal by Young-Lin Yoo. Publishes derivations, stability/accuracy analyses, executed Python verification scripts with stdout benchmarks, and interactive browser simulations in ${LOCALES.map((l) => LANGUAGE_IN_ENGLISH[l]).join(', ')}.`,
  '',
  `Every indexed technical article is available both as an interactive HTML page (\`/{locale}/posts/{slug}/\`) and as a lossless Markdown mirror preserving raw LaTeX equations and verified Python code (\`/{locale}/posts/{slug}/index.md\`).`,
  '',
  `- Author: Young-Lin Yoo (유영린), CFD researcher. Profile: ${SITE_URL}/en/about/ | Peer-reviewed publication: https://doi.org/10.6108/KSPE.2017.21.5.071`,
  `- Preferred citation format: \`Yoo, Young-Lin (YYYY). "<Article Title>." Younglin's CFD Blog. https://cfdblog.cc/en/posts/<slug>/\``,
  '',
  `## Corpus & Language Indexes`,
  '',
  `- [Full Technical Corpus (llms-full.txt)](${SITE_URL}/llms-full.txt): Complete clean Markdown text, LaTeX equations, Python verification scripts, and stdout benchmarks for all ${enPosts.length} verified CFD articles.`,
  `- [English Directory (llms-en.txt)](${SITE_URL}/llms-en.txt): Complete catalog of all ${enPosts.length} articles by series and ${calculators.length} CFD calculators in English.`,
  `- [한국어 디렉토리 (llms-ko.txt)](${SITE_URL}/llms-ko.txt): 한국어 원문 기술 아티클 ${enPosts.length}편 및 계산기 도구 전체 카탈로그.`,
  ...(LOCALES.includes('ja') ? [`- [日本語ディレクトリ (llms-ja.txt)](${SITE_URL}/llms-ja.txt): 日本語版の全技術記事・CFD計算ツール一覧。`] : []),
  ...(LOCALES.includes('zh') ? [`- [中文目录 (llms-zh.txt)](${SITE_URL}/llms-zh.txt): 简体中文版全部 CFD 技术文章与计算器目录。`] : []),
  ...(LOCALES.includes('es') ? [`- [Directorio en Español (llms-es.txt)](${SITE_URL}/llms-es.txt): Catálogo completo de artículos técnicos y calculadoras CFD en español.`] : []),
  '',
  `## Verification Datasets & Core Hubs`,
  '',
  `- [Numerical Verification Lab](${SITE_URL}/en/verification/): Executed grid-convergence benchmark dataset demonstrating observed second-order accuracy with downloadable [CSV results](${SITE_URL}/verification/convergence_results.csv) and [Python script](${SITE_URL}/verification/convergence_lab.py).`,
  `- [Interactive CFD Calculators (${calculators.length} tools)](${SITE_URL}/en/tools/): Browser-based engineering calculators for compressible flow, shock waves, y+ wall resolution, CFL stability, internal pipe losses, heat transfer, and multiphase regimes.`,
  `- [Topic Series (${SERIES.length} series)](${SITE_URL}/en/series/): Structured multi-part tracks covering Riemann solvers, low-Mach preconditioning, compressible multiphase flow, lattice Boltzmann methods, FEM/DG, and FSI.`,
  `- [CFD Technical Glossary](${SITE_URL}/en/glossary/) ([Markdown Dictionary](${SITE_URL}/en/glossary/index.md)): Definitions and cross-references for ${Object.keys(glossaryData).length} core computational fluid dynamics terms.`,
  `- [Editorial Practice & Author Profile](${SITE_URL}/en/about/): Reproducibility standards, primary source citation rules, and correction policy.`,
  '',
  `## Featured CFD Case Studies`,
  '',
  ...featuredPosts.map((p) => {
    const slug = postSlug(p)
    return `- [${p.title}](${SITE_URL}/en/posts/${slug}/index.md): ${p.takeaway || p.seoDescription || p.description}`
  }),
  '',
  `## Recent Verified Technical Articles`,
  '',
  ...recentPosts.map((p) => {
    const slug = postSlug(p)
    return `- [${p.title}](${SITE_URL}/en/posts/${slug}/index.md): ${p.takeaway || p.seoDescription || p.description}`
  }),
  '',
  `## Featured CFD Engineering Calculators`,
  '',
  ...featuredCalcs.map(
    (c) => `- [${c.title.en}](${SITE_URL}/en/tools/${c.slug}/): ${c.desc.en} (Formula: \`${c.formula}\`)`,
  ),
  '',
  `## Optional`,
  '',
  `- [Sitemap Index](${SITE_URL}/sitemap.xml): Per-locale XML sitemaps with hreflang clusters and OG image locs.`,
  `- [English RSS Feed](${SITE_URL}/feed-en.xml) | [English JSON Feed](${SITE_URL}/feed-en.json)`,
  `- [Korean RSS Feed](${SITE_URL}/feed.xml) | [Korean JSON Feed](${SITE_URL}/feed.json)`,
  '',
]
writeFileSync(join(OUT_DIR, 'llms.txt'), rootLlms.join('\n'), 'utf-8')

// --- 4. 통합 전문 코퍼스 out/llms-full.txt ----------------------------------
const koBySlug = new Map(
  allPosts.filter((p) => postLocale(p) === 'ko').map((p) => [postSlug(p), p]),
)

const fullBlocks = [
  `# Younglin's CFD Blog — Full Verified Technical Corpus (${SITE_URL})`,
  '',
  `> Complete lossless Markdown corpus of ${enPosts.length} verified CFD technical articles and ${calculators.length} engineering calculator specifications by Young-Lin Yoo.`,
  '',
  `## Part 1: Engineering Calculators Formula Reference (${calculators.length} tools)`,
  '',
  ...calculators.map(
    (c) =>
      `- **${c.title.en}** (${c.title.ko}) — ${SITE_URL}/en/tools/${c.slug}/\n  - Category: ${categoryLabels[c.category]?.en ?? c.category}\n  - Summary: ${c.desc.en}\n  - Formula: \`${c.formula}\``,
  ),
  '',
  `---`,
  '',
  `## Part 2: Verified Technical Articles (${enPosts.length} full articles)`,
  '',
]

for (const p of enPosts) {
  const slug = postSlug(p)
  const koPost = koBySlug.get(slug)
  const avail = LOCALES.filter((l) => (localesBySlug.get(slug) ?? []).includes(l))
  const articleMd = buildArticleMarkdown(p, avail)
  fullBlocks.push(
    koPost ? `<!-- Korean Original Title: ${koPost.title} -->\n${articleMd}` : articleMd,
  )
}

writeFileSync(join(OUT_DIR, 'llms-full.txt'), fullBlocks.join('\n'), 'utf-8')

console.log(
  `✅ GEO corpus: out/llms.txt, out/llms-{${LOCALES.join(',')}}.txt, out/llms-full.txt, ` +
    `${mdMirrorsWritten * 2} article mirrors, ${toolMirrorsWritten} calculator specs, and ${LOCALES.length} glossary dictionaries (.md)`,
)
