import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { extractQaPairs, extractDoiCitations, hasExecutablePython, seoDescription } from '../scripts/lib/clean-body.mjs'

const root = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, root), 'utf8')
const locales = JSON.parse(read('src/lib/publication.json')).publicLocales

const rules = JSON.parse(read('public/_routes.json'))
const matches = (rule, path) =>
  rule.endsWith('*') ? path.startsWith(rule.slice(0, -1)) : path === rule
const invokes = (path) =>
  rules.include.some((rule) => matches(rule, path)) &&
  !rules.exclude.some((rule) => matches(rule, path))

test('GEO static assets and OpenSearch bypass Cloudflare Pages Functions (zero Worker invocations)', () => {
  for (const path of [
    '/llms.txt',
    '/llms-full.txt',
    '/llms-ko.txt',
    '/llms-en.txt',
    '/llms-ja.txt',
    '/llms-zh.txt',
    '/llms-es.txt',
    '/feed.json',
    '/feed-en.json',
    '/opensearch.xml',
    '/ko/posts/2026-12-16-preconditioned-smoothing-factor-grid-aligned-flow/index.md',
    '/en/posts/2026-12-16-preconditioned-smoothing-factor-grid-aligned-flow.md',
    '/en/tools/y-plus/index.md',
    '/en/glossary/index.md',
  ]) {
    assert.equal(invokes(path), false, `${path} should not invoke Pages Functions`)
  }
})

test('Cloudflare _headers declares image/png for every OG image route, noindex for .md mirrors, and XML for opensearch', () => {
  const headers = read('public/_headers').replace(/\r\n/g, '\n')
  for (const ogRoute of [
    '/*/posts/*/opengraph-image',
    '/*/tools/*/opengraph-image',
    '/*/series/*/opengraph-image',
    '/*/about/opengraph-image',
    '/*/glossary/opengraph-image',
    '/*/tags/opengraph-image',
    '/*/viz/opengraph-image',
    '/*/opengraph-image',
  ]) {
    assert.ok(headers.includes(`${ogRoute}\n  Content-Type: image/png`), `missing PNG header for ${ogRoute}`)
  }
  assert.ok(headers.includes('/llms.txt\n  Content-Type: text/plain; charset=utf-8'))
  assert.ok(headers.includes('/llms-*.txt\n  Content-Type: text/plain; charset=utf-8'))
  assert.ok(headers.includes('/*/posts/*/index.md\n  Content-Type: text/markdown; charset=utf-8\n  X-Robots-Tag: noindex, follow'))
  assert.ok(headers.includes('/*/posts/*.md\n  Content-Type: text/markdown; charset=utf-8\n  X-Robots-Tag: noindex, follow'))
  assert.ok(headers.includes('/*/tools/*/index.md\n  Content-Type: text/markdown; charset=utf-8\n  X-Robots-Tag: noindex, follow'))
  assert.ok(headers.includes('/*/glossary/index.md\n  Content-Type: text/markdown; charset=utf-8\n  X-Robots-Tag: noindex, follow'))
  assert.ok(headers.includes('/opensearch.xml\n  Content-Type: application/opensearchdescription+xml; charset=utf-8'))
})

test('AEO body extractors and SERP description engine enrich short descriptions without mid-sentence truncation', () => {
  const sampleMdx = `---
title: "Sample Q&A"
date: 2026-12-16
description: "Short intro sentence."
---

This first sentence in the body is deliberately written to be way too long to fit inside a one-hundred-fifty-eight-character SERP snippet budget on its own when combined with the intro sentence above. However, this second sentence fits cleanly within the SERP budget.

## 왜 저마하 유동에서 표준 리만 솔버가 감쇠되는가?

음속 $c$에 비례하는 수치 점성이 유속 $u$보다 훨씬 커져 압력 요동이 과도하게 소산되기 때문이다. 따라서 전처리 행렬로 유효 음속을 유속 스케일로 낮춰야 한다.

## 언제 차단값 ε를 켜야 하는가?

정체점 근처에서 국소 마하수가 0에 가까워지면 전처리 행렬이 특이해진다. 자유류 마하수 기반 하한을 두어 조건수 폭주를 막는다.

참고 문헌: https://doi.org/10.6108/KSPE.2017.21.5.071.

\`\`\`python
print("ok")
\`\`\`
`
  const qa = extractQaPairs(sampleMdx)
  assert.equal(qa.length, 2)
  assert.match(qa[0].question, /왜 저마하 유동에서/)
  assert.match(qa[0].answer, /수치 점성이/)
  assert.deepEqual(extractDoiCitations(sampleMdx), ['https://doi.org/10.6108/KSPE.2017.21.5.071'])
  assert.equal(hasExecutablePython(sampleMdx), true)

  // 예산을 넘는 설명에서 첫 문장만 남기면 너무 짧아질 때는 원문을 그대로 둔다 (Google이 픽셀 폭으로 자른다)
  const koLong = '압력·속도가 균일한 두 기체 계면을 HLLC로 한 주기 이류했다. ρφ 보존은 압력 오차 0.19, φ 이류는 1e-15, MUSCL은 U 재구성 3.7e-3, V 재구성 1e-15였다.'
  assert.equal(seoDescription(koLong, '', 'ko'), koLong)

  const enriched = seoDescription('Short intro sentence.', sampleMdx, 'en')
  assert.ok(enriched.includes('However, this second sentence fits cleanly'), `expected fallback to fitting sentence: ${enriched}`)
})

if (process.env.CHECK_BUILD_OUTPUT === '1' || existsSync(new URL('out/', root))) {
  const parseJsonLdBlocks = (html, label) => {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    assert.ok(blocks.length >= 1, `expected JSON-LD in ${label}`)
    return blocks.map((m) => JSON.parse(m[1]))
  }

  test('robots.txt welcomes search + AI answer crawlers while shielding /admin and /api/', () => {
    const robots = read('out/robots.txt')
    for (const bot of [
      'GPTBot',
      'OAI-SearchBot',
      'ClaudeBot',
      'PerplexityBot',
      'Google-Extended',
      'Applebot-Extended',
      'Meta-ExternalAgent',
    ]) {
      assert.ok(robots.includes(`User-Agent: ${bot}`), `missing ${bot} in robots.txt`)
    }
    assert.ok(robots.includes('Disallow: /api/'))
    assert.ok(robots.includes('Sitemap: https://cfdblog.cc/sitemap.xml'))
  })

  test('all hub, series, verification, tool, glossary, and article pages emit valid JSON-LD, Unicode anchors, and trailing-slash canonicals', () => {
    const sampleSlug = '2026-12-16-preconditioned-smoothing-factor-grid-aligned-flow'
    for (const locale of locales) {
      for (const rel of [
        `${locale}/index.html`,
        `${locale}/posts/index.html`,
        `${locale}/series/index.html`,
        `${locale}/tools/index.html`,
        `${locale}/glossary/index.html`,
        `${locale}/viz/index.html`,
        `${locale}/tags/index.html`,
        `${locale}/about/index.html`,
        `${locale}/verification/index.html`,
        `${locale}/privacy/index.html`,
        `${locale}/tools/y-plus/index.html`,
        `${locale}/posts/${sampleSlug}/index.html`,
      ]) {
        const html = read(`out/${rel}`)
        const canon = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
        assert.ok(canon && canon.endsWith('/'), `canonical must end with slash in ${rel}: ${canon}`)
        assert.ok(html.includes('href="/opensearch.xml"'), `missing OpenSearch link in ${rel}`)
        const schemas = parseJsonLdBlocks(html, rel)
        assert.ok(schemas.some((s) => s['@type'] === 'Person' && s['@id'] === 'https://cfdblog.cc/#person'), rel)
        assert.ok(
          schemas.some(
            (s) =>
              s['@type'] === 'Organization' &&
              s.publishingPrinciples &&
              s.correctionsPolicy,
          ),
          rel,
        )
      }

      // Verification Dataset schema check
      const verSchemas = parseJsonLdBlocks(read(`out/${locale}/verification/index.html`), `${locale}/verification`)
      const dataset = verSchemas.find((s) => s['@type'] === 'Dataset')
      assert.ok(dataset, `missing Dataset JSON-LD in ${locale}/verification`)
      assert.equal(dataset.distribution.length, 2)

      // Tool WebApplication + 3-item FAQPage schema + internal article links + no zero-price Offer
      const toolHtml = read(`out/${locale}/tools/y-plus/index.html`)
      const toolSchemas = parseJsonLdBlocks(toolHtml, `${locale}/tools/y-plus`)
      const webApp = toolSchemas.find((s) => s['@type'] === 'WebApplication')
      const toolFaq = toolSchemas.find((s) => s['@type'] === 'FAQPage')
      assert.ok(webApp, `missing WebApplication JSON-LD in ${locale}/tools/y-plus`)
      assert.ok(toolFaq && toolFaq.mainEntity.length === 3, `missing 3-item FAQPage JSON-LD in ${locale}/tools/y-plus`)
      assert.equal(webApp.offers, undefined, 'zero-price Offer must not reappear on free tools')
      assert.match(toolHtml, new RegExp(`href="/${locale}/posts/2026-`), 'tool page should cross-link to verified articles')
      assert.ok(
        toolHtml.includes(`https://cfdblog.cc/${locale}/tools/y-plus/index.md`),
        'tool page must expose Markdown alternate link',
      )

      // Glossary DefinedTerm deep-link anchor matches lowercase DOM id + Markdown dictionary
      const glossaryHtml = read(`out/${locale}/glossary/index.html`)
      const glossarySchemas = parseJsonLdBlocks(glossaryHtml, `${locale}/glossary`)
      const termSet = glossarySchemas.find((s) => s['@type'] === 'DefinedTermSet')
      assert.ok(termSet && termSet.hasDefinedTerm.length > 100, `missing DefinedTermSet in ${locale}/glossary`)
      for (const term of termSet.hasDefinedTerm.slice(0, 15)) {
        const frag = decodeURIComponent(term['@id'].split('#')[1])
        assert.equal(frag, frag.toLowerCase(), `DefinedTerm fragment must be lowercase to match DOM id: ${term['@id']}`)
      }
      assert.ok(existsSync(new URL(`out/${locale}/glossary/index.md`, root)), `missing glossary index.md for ${locale}`)
      assert.ok(existsSync(new URL(`out/${locale}/tools/y-plus/index.md`, root)), `missing tool index.md for ${locale}`)

      // Article AEO + scholarly citation meta + Markdown alternate link + non-empty Unicode H2 IDs (ko/en/ja/zh/es)
      const artHtml = read(`out/${locale}/posts/${sampleSlug}/index.html`)
      const mdxStart = artHtml.indexOf('class="mdx ')
      assert.ok(mdxStart > 0, `expected .mdx container in ${locale}`)
      const h2Ids = [...artHtml.slice(mdxStart).matchAll(/<h2[^>]*\sid="([^"]*)"/g)].map((m) => m[1])
      assert.ok(
        h2Ids.length >= 3 && h2Ids.every((id) => id.length >= 1),
        `MDX H2 anchors must not be stripped in ${locale}: ${JSON.stringify(h2Ids)}`,
      )
      const artSchemas = parseJsonLdBlocks(artHtml, `${locale}/posts/${sampleSlug}`)
      const techArticle = artSchemas.find((s) => s['@type'] === 'TechArticle')
      assert.ok(techArticle?.abstract, 'TechArticle must include abstract')
      assert.ok(techArticle?.speakable, 'TechArticle must include SpeakableSpecification')
      assert.ok(Array.isArray(techArticle?.hasPart), 'Python-backed TechArticle must expose SoftwareSourceCode hasPart')
      assert.ok(artHtml.includes('data-speakable="summary"'), 'article must expose speakable summary block')
      assert.ok(artHtml.includes('name="citation_title"'), 'article must expose Highwire citation_title meta')
      assert.ok(artHtml.includes('name="citation_author" content="Yoo, Young-Lin"'), 'article must expose citation_author')
      assert.ok(
        artHtml.includes(`type="text/markdown"`) &&
          artHtml.includes(`https://cfdblog.cc/${locale}/posts/${sampleSlug}/index.md`),
        'article must expose <link rel="alternate" type="text/markdown">',
      )
    }
  })

  test('author entity is a named Person everywhere, every page has one <h1>, and the home description says what the site covers', () => {
    const sampleSlug = '2026-12-16-preconditioned-smoothing-factor-grid-aligned-flow'
    // 본문에 `# 제목`이 있어 예전에 <h1>이 두 개 나오던 글
    const bodyH1Slug = 'fdm-fem-fvm'
    for (const locale of locales) {
      for (const slug of [sampleSlug, bodyH1Slug]) {
        const html = read(`out/${locale}/posts/${slug}/index.html`)
        assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${locale}/posts/${slug} must have exactly one <h1>`)
      }
      const artHtml = read(`out/${locale}/posts/${sampleSlug}/index.html`)
      assert.ok(artHtml.includes('<meta name="author" content="Young-Lin Yoo"/>'), `${locale}: meta author must be the person`)
      assert.ok(artHtml.includes('<meta property="og:image:type" content="image/png"/>'), `${locale}: og:image:type`)
      const schemas = parseJsonLdBlocks(artHtml, `${locale}/posts/${sampleSlug}`)
      const article = schemas.find((s) => s['@type'] === 'TechArticle')
      assert.equal(article.author.name, 'Young-Lin Yoo')
      assert.equal(article.author['@id'], 'https://cfdblog.cc/#person')
      assert.equal(article.publisher.name, "Younglin's CFD Blog")
      assert.ok(article.publisher.logo?.url, 'publisher must carry a logo')
      const person = schemas.find((s) => s['@type'] === 'Person')
      assert.ok(person.sameAs.every((u) => !u.includes('doi.org')), 'a DOI identifies a paper, not the person')
      assert.ok(person.sameAs.includes('https://scholar.google.com/citations?user=5nhG4gIAAAAJ'), 'Person should link the author\'s Google Scholar profile')

      const home = read(`out/${locale}/index.html`)
      const desc = home.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? ''
      assert.match(desc, /\d{2,}/, `${locale} home description should state the article count`)
      assert.ok(desc.length >= 60, `${locale} home description too short: ${desc}`)
    }
  })

  test('indexable pages allow large image previews and unlimited snippets; noindex pages do not claim index', () => {
    const sampleSlug = '2026-12-16-preconditioned-smoothing-factor-grid-aligned-flow'
    for (const locale of locales) {
      const html = read(`out/${locale}/posts/${sampleSlug}/index.html`)
      const robots = [...html.matchAll(/<meta name="robots" content="([^"]+)"/g)].map((m) => m[1])
      assert.equal(robots.length, 1, `${locale}: exactly one robots meta`)
      for (const d of ['index', 'follow', 'max-image-preview:large', 'max-snippet:-1']) {
        assert.ok(robots[0].split(/,\s*/).includes(d), `${locale}: robots missing ${d}: ${robots[0]}`)
      }
    }
    const tagDir = readdirSync(new URL('out/en/tags/', root)).find((d) => !d.endsWith('.html') && d !== 'index.html')
    const tagHtml = read(`out/en/tags/${tagDir}/index.html`)
    const tagRobots = [...tagHtml.matchAll(/<meta name="robots" content="([^"]+)"/g)].map((m) => m[1])
    assert.ok(tagRobots.length >= 1 && tagRobots.every((r) => r.startsWith('noindex')), `tag page robots: ${tagRobots}`)
    const nf = [...read('out/404.html').matchAll(/<meta name="robots" content="([^"]+)"/g)].map((m) => m[1])
    assert.ok(nf.length >= 1 && nf.every((r) => r.startsWith('noindex')), `404 robots: ${nf}`)
  })

  test('article pages stay inside a first-load JavaScript budget and do not ship the glossary or framer-motion', () => {
    const sampleSlug = '2026-12-16-preconditioned-smoothing-factor-grid-aligned-flow'
    const html = read(`out/en/posts/${sampleSlug}/index.html`)
    const srcs = [...new Set([...html.matchAll(/<script src="(\/_next\/static\/chunks\/[^"]+\.js)"/g)].map((m) => m[1]))]
      .filter((s) => !s.includes('polyfills'))
    let gz = 0
    for (const s of srcs) {
      const body = readFileSync(new URL(`out${decodeURIComponent(s)}`, root))
      gz += gzipSync(body, { level: 9 }).length
      const text = body.toString('utf8')
      assert.ok(!text.includes('Adverse Pressure Gradient'), `${s} ships glossary.json on first load`)
      assert.ok(!text.includes('framerAppearId'), `${s} ships framer-motion on first load`)
    }
    // 2026-12-22 기준 326KB → 이 PR 이후 약 228KB. 다시 늘면 원인을 찾을 수 있게 여유를 둔 상한.
    assert.ok(gz <= 245 * 1024, `first-load JS ${Math.round(gz / 1024)}KB gz exceeds 245KB budget`)
  })

  // CI의 얕은 clone(depth 1)에는 비교할 과거 커밋이 없으므로 그때는 건너뛴다.
  const hasHistory = (() => {
    try {
      execFileSync('git', ['cat-file', '-e', '779fb0a^{commit}'], { cwd: new URL('.', root), stdio: 'ignore' })
      return true
    } catch {
      return false
    }
  })()
  test('IndexNow sends the canonical URL from the file name, not a stale frontmatter slug', { skip: !hasHistory && 'shallow clone' }, () => {
    const out = execFileSync('node', ['scripts/indexnow-changed.mjs', '779fb0a', '69f180a', '--dry-run'], {
      cwd: new URL('.', root),
      encoding: 'utf8',
    })
    const urls = out.split('\n').filter((l) => l.startsWith('https://'))
    for (const u of urls.filter((u) => u.includes('/posts/'))) {
      const rel = new URL(u).pathname
      assert.ok(existsSync(new URL(`out${rel}index.html`, root)), `IndexNow would send a 404: ${u}`)
    }
  })

  test('IndexNow key file is published at the site root and matches its file name', () => {
    const keyFile = readdirSync(new URL('public/', root)).find((f) => /^[0-9a-f]{32}\.txt$/.test(f))
    assert.ok(keyFile, 'missing public/<key>.txt')
    assert.equal(read(`public/${keyFile}`).trim(), keyFile.replace('.txt', ''))
    assert.ok(existsSync(new URL(`out/${keyFile}`, root)), 'key file must be in the static export')
  })

  test('every indexed technical article carries a non-empty AEO takeaway', () => {
    const generated = JSON.parse(read('.contentlayer/generated/Post/_index.json'))
    const indexed = generated.filter((p) => !p.draft && !p.noindex && !p.editorialOnly)
    assert.ok(indexed.length >= 90 * locales.length)
    const missing = indexed.filter((p) => !p.takeaway || !String(p.takeaway).trim())
    assert.deepEqual(
      missing.map((p) => `${p.locale}/${p.slug}`),
      [],
      'all indexed technical articles must carry a non-empty takeaway',
    )
  })

  test('GEO llms.txt suite and lossless Markdown mirrors for articles, calculators, and glossary are generated cleanly', () => {
    const llms = read('out/llms.txt')
    assert.match(llms, /^# Younglin's CFD Blog/m)
    assert.match(llms, /^> Computational fluid dynamics/m)
    assert.ok(llms.includes('https://cfdblog.cc/llms-full.txt'))
    assert.ok(llms.includes('https://cfdblog.cc/en/glossary/index.md'))

    const llmsFull = read('out/llms-full.txt')
    assert.ok(llmsFull.length > 200_000, 'llms-full.txt should contain the full verified corpus')

    const sampleSlug = '2026-12-16-preconditioned-smoothing-factor-grid-aligned-flow'
    for (const locale of locales) {
      const locIndex = read(`out/llms-${locale}.txt`)
      assert.ok(locIndex.includes(`/${locale}/posts/${sampleSlug}/index.md`), `llms-${locale}.txt missing article`)
      assert.ok(locIndex.includes(`/${locale}/tools/y-plus/index.md`), `llms-${locale}.txt missing tool spec`)
      const mdMirror = read(`out/${locale}/posts/${sampleSlug}/index.md`)
      assert.doesNotMatch(mdMirror, /^import\s+.*from\s+/m, 'JSX imports must be stripped from .md mirror')
      assert.ok(mdMirror.includes('```python'), 'Python code block must be preserved in .md mirror')
      assert.ok(mdMirror.includes('$$'), 'LaTeX display equations must be preserved in .md mirror')
      assert.ok(mdMirror.includes('```bibtex'), 'BibTeX citation block must be present in .md mirror')
      assert.ok(existsSync(new URL(`out/${locale}/posts/${sampleSlug}.md`, root)), 'sibling .md mirror should exist')
    }
  })

  test('RSS and JSON feeds use canonical trailing-slash URLs and exclude editorialOnly notes', () => {
    const rss = read('out/feed.xml')
    const jsonFeed = JSON.parse(read('out/feed-en.json'))
    assert.doesNotMatch(rss, /<link>https:\/\/cfdblog\.cc\/ko\/posts\/[^<]+(?<!\/)<\/link>/)
    assert.ok(jsonFeed.items.length > 90)
    for (const item of jsonFeed.items.slice(0, 20)) {
      assert.ok(item.url.endsWith('/'), `JSON feed URL must end with slash: ${item.url}`)
      assert.ok(item._markdown_url.endsWith('/index.md'), 'JSON feed should expose _markdown_url')
    }
  })
}
