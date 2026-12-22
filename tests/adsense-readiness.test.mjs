import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const curation = JSON.parse(read('src/components/featured-cfd.json'))
const locales = ['ko', 'en', 'ja', 'zh', 'es']
// 빌드 산출물 검사는 공개 언어·공개 글만 본다 (src/lib/publication.json).
const publication = JSON.parse(read('src/lib/publication.json'))
const publicLocales = publication.publicLocales
const held = new Set(Object.keys(publication.heldPosts))
const retiredContent = JSON.parse(read('src/lib/retired-content.json'))
const retiredPosts = new Set([...Object.keys(retiredContent.posts), ...retiredContent.retiredWithoutReplacement])

test('curated CFD cases are published and paired with evidence in every locale', () => {
  assert.deepEqual(Object.keys(curation.locales).sort(), [...locales].sort())
  assert.equal(curation.slugs.length, 4)
  assert.equal(new Set(curation.slugs).size, curation.slugs.length)
  for (const locale of locales) {
    const copy = curation.locales[locale]
    assert.equal(copy.entries.length, curation.slugs.length)
    for (const [i, slug] of curation.slugs.entries()) {
      assert.equal(copy.entries[i].length, 2)
      assert.ok(copy.entries[i].every(text => text.trim()))
      const mdx = read(`src/content/posts/${locale}/${slug}.mdx`)
      assert.match(mdx, /^draft: false\s*$/m)
      assert.match(mdx, /^\x60{3}python\s*$/m)
    }
  }
})

test('ownership remains available without a site-wide ad loader', () => {
  const layout = read('src/app/layout.tsx')
  assert.match(layout, /google-adsense-account/)
  assert.doesNotMatch(layout, /adsbygoogle\.js|adsense-loader/)
})

if (process.env.CHECK_BUILD_OUTPUT === '1' || existsSync(new URL('out/', root))) {
  test('static pages expose curated links and match ads.txt without loading ads', () => {
    const ads = read('out/ads.txt')
    const publisher = ads.match(/^google\.com, (pub-\d{16}), DIRECT, f08c47fec0942fa0\s*$/)?.[1]
    assert.ok(publisher, 'missing authorized ads.txt record')
    const ownership = `<meta name="google-adsense-account" content="ca-${publisher}"`
    for (const locale of publicLocales) {
      const home = read(`out/${locale}/index.html`)
      assert.ok(home.includes('id="featured-cfd-title"'), locale)
      assert.ok(home.includes(`href="/${locale}/about/#editorial-practice"`), locale)
      assert.ok(home.includes(ownership), locale)
      assert.doesNotMatch(home, /adsbygoogle\.js/)
      const about = read(`out/${locale}/about/index.html`)
      assert.ok(about.includes('id="editorial-practice"'), locale)
      assert.doesNotMatch(about, /adsbygoogle\.js/)
      for (const slug of curation.slugs) {
        assert.ok(home.includes(`href="/${locale}/posts/${slug}/"`), slug)
        const article = read(`out/${locale}/posts/${slug}/index.html`)
        assert.ok(article.includes(ownership), slug)
        assert.doesNotMatch(article, /adsbygoogle\.js/)
      }
    }
  })
}

test('legacy editorial notes may omit misleading visuals, but not executable evidence or new posts', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { spawnSync } = await import('node:child_process')
  const { fileURLToPath } = await import('node:url')
  const tmp = mkdtempSync(join(tmpdir(), 'editorial-note-'))
  try {
    const dir = join(tmp, 'posts', 'en')
    mkdirSync(dir, { recursive: true })
    const validator = fileURLToPath(new URL('scripts/validate-post.mjs', root))
    const run = (slug, marker, body) => {
      const file = join(dir, `${slug}.mdx`)
      writeFileSync(file, `---\ntitle: "Conceptual verification note"\ndate: 2026-03-27\ndescription: "Scope of a conceptual example."\ndraft: false\n${marker ? 'editorialOnly: true\n' : ''}---\n\n## Scope\n\n${body}\n`)
      return spawnSync(process.execPath, [validator, file], { cwd: fileURLToPath(root), encoding: 'utf8' }).status
    }
    assert.equal(run('2026-03-27-simpleFoam-pressure-divergence', true, 'No solver run is claimed.'), 0)
    assert.equal(run('2026-03-27-simpleFoam-pressure-divergence', false, 'No solver run is claimed.'), 1)
    assert.equal(run('not-in-legacy-inventory', true, 'No solver run is claimed.'), 1)
    assert.equal(run('2026-03-27-simpleFoam-pressure-divergence', true, '```python\nprint(1)\n```'), 1)
    assert.equal(run('2026-03-27-simpleFoam-pressure-divergence', true, '<VelocityField />'), 1)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('editorial remediation keeps the original public topic inventory and locale parity', () => {
  const inventory = JSON.parse(read('docs/editorial-audit-baseline.json'))
  assert.equal(inventory.length, 237)
  assert.equal(new Set(inventory.map(row => row.slug)).size, inventory.length)
  for (const row of inventory) {
    const states = []
    for (const locale of locales) {
      const file = `src/content/posts/${locale}/${row.slug}.mdx`
      assert.ok(existsSync(new URL(file, root)), file)
      const mdx = read(file)
      const front = mdx.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? ''
      if (retiredPosts.has(row.slug)) assert.match(front, /^draft:\s*true\s*$/m, file)
      else if (row.published) assert.doesNotMatch(front, /^draft:\s*true\s*$/m, file)
      states.push(/^editorialOnly:\s*true\s*$/m.test(front))
    }
    assert.ok(states.every(value => value === states[0]), `editorial scope differs across locales: ${row.slug}`)
  }
})

test('visualization gallery exposes only registered references in published non-editorial articles', () => {
  const manifest = JSON.parse(read('src/lib/viz-manifest.json'))
  assert.equal(new Set(manifest.map(item => item.component)).size, manifest.length)
  for (const item of manifest) {
    assert.ok(item.postSlug, `unpublished gallery entry: ${item.component}`)
    const mdx = read(`src/content/posts/ko/${item.postSlug}.mdx`)
    assert.doesNotMatch(mdx, /^draft:\s*true\s*$/m)
    assert.doesNotMatch(mdx, /^editorialOnly:\s*true\s*$/m)
    assert.match(mdx, new RegExp(`<${item.component}[\\s/>]`))
  }
  const registry = read('src/lib/viz-registry.tsx')
  const registered = [...registry.matchAll(/^\s*"([A-Za-z0-9_]+)": lazyViz\(/gm)].map(m => m[1])
  assert.deepEqual(new Set(registered), new Set(manifest.map(item => item.component)))
})

test('depth audit covers each baseline topic once without pretending locale versions are unique topics', () => {
  const baseline = JSON.parse(read('docs/editorial-audit-baseline.json'))
  const audit = JSON.parse(read('docs/depth-quality-inventory.json'))
  assert.equal(audit.stats.topics, baseline.length)
  assert.equal(audit.stats.localeFiles, baseline.length * locales.length)
  assert.deepEqual(new Set(audit.topics.map(row => row.slug)), new Set(baseline.map(row => row.slug)))
  assert.equal(audit.topics.length, baseline.length)
  assert.equal(Object.values(audit.stats.evidenceClasses).reduce((a, b) => a + b, 0), baseline.length)
})

if (process.env.CHECK_BUILD_OUTPUT === '1' || existsSync(new URL('out/', root))) {
  test('archive lists every published article and none that is retired or held', () => {
    const baseline = JSON.parse(read('docs/editorial-audit-baseline.json'))
    for (const locale of publicLocales) {
      const page = read(`out/${locale}/posts/index.html`)
      assert.ok(page.includes('id="articles"'), locale)
      const translations = JSON.parse(read(`src/i18n/${locale}.json`))
      assert.ok(page.includes(translations['archive.technicalArticles']), locale)
      for (const post of baseline) {
        if (!post.published) continue
        if (retiredPosts.has(post.slug) || held.has(post.slug)) {
          assert.ok(!page.includes(`href="/${locale}/posts/${post.slug}/"`), post.slug)
          continue
        }
        assert.ok(page.includes(`href="/${locale}/posts/${post.slug}/"`), post.slug)
      }
    }
  })
}

test('consolidated reference pages link to their retained resource and no longer claim independent evidence', () => {
  const pairs = [
    ['2026-08-05-positivity-preserving-flux-limiter', '2026-05-20-positivity-preserving-flux-limiter'],
    ['2026-08-04-nscbc-nonreflecting-outlet-sigma', '2026-05-29-nscbc-nonreflecting-outflow-boundary'],
    ['2026-08-30-implicit-surface-tension-timestep-window', '2026-06-28-implicit-surface-tension-capillary-timestep'],
    ['2026-10-14-rhie-chow-under-relaxation-memory', '2026-10-21-jacobi-stopping-rule-finer-grid-error'],
    ['2026-10-28-guo-forcing-missing-half-force-kolmogorov', '2026-07-27-lbm-forcing-term-guo-shan-chen-edm'],
    ['2026-10-09-conservative-allen-cahn-curvature-term', '2026-09-18-conservative-allen-cahn-lbm-interface'],
  ]
  for (const locale of locales) {
    for (const [reference, retained] of pairs) {
      const old = read(`src/content/posts/${locale}/${reference}.mdx`)
      assert.match(old, /^draft: true$/m)
      assert.match(old, /^noindex: true$/m)
      assert.match(old, /^editorialOnly: true$/m)
      assert.ok(old.includes(`/${locale}/posts/${retained}/`))
      assert.doesNotMatch(old, /^import\s|^\s*\x60{3}/m)
      assert.ok(existsSync(new URL(`src/content/posts/${locale}/${retained}.mdx`, root)))
    }
  }
})

test('ownership is separate from ad serving and ads.txt remains a public static asset', () => {
  const monetization = read('src/lib/monetization.ts')
  assert.match(monetization, /export const hasArticleAd = false/)
  assert.match(monetization, /export const hasAutoAds = false/)
  assert.match(read('src/components/AdSlot.tsx'), /hasArticleAd && Boolean/)
  assert.match(read('public/_headers'), /^\/ads\.txt\n\s+Content-Type: text\/plain/m)
  const routes = JSON.parse(read('public/_routes.json'))
  assert.ok(!routes.include.some(route => route === '/ads.txt' || route === '/*'))
})

test('tag filters do not compete with substantive reader resources in search indexing', () => {
  assert.match(read('src/app/[locale]/tags/[tag]/page.tsx'), /robots: \{ index: false, follow: true \}/)
  assert.doesNotMatch(read('src/app/sitemap.ts'), /for \(const tag of tags\)/)
  assert.match(read('src/app/sitemap.ts'), /url: u\('\/tags'\)/)
})

if (process.env.CHECK_BUILD_OUTPUT === '1' || existsSync(new URL('out/', root))) {
  test('reader-visible editorial and correction links, privacy and ownership are present in every locale', () => {
    for (const locale of publicLocales) {
      const home = read(`out/${locale}/index.html`)
      const about = read(`out/${locale}/about/index.html`)
      const privacy = read(`out/${locale}/privacy/index.html`)
      const archive = read(`out/${locale}/posts/index.html`)
      assert.ok(home.includes(`href="/${locale}/about/#contact"`), locale)
      assert.ok(home.includes(`href="/${locale}/privacy/"`), locale)
      assert.ok(home.includes(`href="/${locale}/posts/"`), locale)
      assert.ok(about.includes('id="reading-and-corrections"'), locale)
      assert.ok(about.includes('id="contact"'), locale)
      assert.ok(about.includes('10.6108/KSPE.2017.21.5.071'), locale)
      assert.ok(privacy.includes('Cloudflare D1'), locale)
      assert.ok(archive.includes('id="articles"'), locale)
      assert.doesNotMatch(home, /adsbygoogle\.js/)
      const sitemap = read(`out/sitemap/${locale}.xml`)
      assert.doesNotMatch(sitemap, /<loc>https:\/\/[^<]+\/tags\/[^<]+<\/loc>/)
    }
  })
}

test('verification lab publishes one executed dataset, localized explanations, and downloadable source', () => {
  const copy = JSON.parse(read('src/app/[locale]/verification/copy.json'))
  const results = JSON.parse(read('src/app/[locale]/verification/results.json'))
  const csv = read('public/verification/convergence_results.csv').trim().split('\n')
  assert.equal(csv.length, 9)
  assert.equal(results.length, 8)
  assert.equal(csv[0], 'case,intervals,h,absolute_error,observed_order')
  assert.deepEqual(csv.slice(1).map(line => line.split(',')), results.map(r => [r.case, r.intervals, r.h, r.absolute_error, r.observed_order]))
  for (const caseName of ['second_derivative_rms', 'trapezoid_absolute']) {
    const rows = results.filter(r => r.case === caseName)
    assert.deepEqual(rows.map(r => +r.intervals), [16, 32, 64, 128])
    assert.equal(rows[0].observed_order, '')
    for (let i = 1; i < rows.length; i++) {
      assert.ok(+rows[i].absolute_error < +rows[i-1].absolute_error)
      const expected = Math.log2(+rows[i-1].absolute_error / +rows[i].absolute_error)
      assert.ok(Math.abs(expected - +rows[i].observed_order) < 2e-6)
      assert.ok(Math.abs(+rows[i].observed_order - 2) < 0.03)
    }
  }
  for (const locale of locales) {
    assert.ok(copy[locale].summary && copy[locale].scope && copy[locale].exerciseBody)
    assert.equal(copy[locale].relatedLinks.length, 3)
  }
  assert.match(read('src/app/[locale]/verification/page.tsx'), /href="\/verification\/convergence_lab.py" download/)
  assert.match(read('src/app/sitemap.ts'), /url: u\('\/verification'\)/)
  assert.match(read('src/components/FeaturedCfd.tsx'), /\/verification\//)
  assert.match(read('src/app/[locale]/posts/page.tsx'), /\/verification\//)
  assert.ok(existsSync(new URL('public/verification/convergence_lab.py', root)))
})

if (process.env.CHECK_BUILD_OUTPUT === '1' || existsSync(new URL('out/', root))) {
  test('verification lab is statically reachable and cross-linked in every locale', () => {
    for (const locale of publicLocales) {
      const page = read(`out/${locale}/verification/index.html`)
      const sitemap = read(`out/sitemap/${locale}.xml`)
      const home = read(`out/${locale}/index.html`)
      assert.ok(page.includes('href="/verification/convergence_lab.py"'), locale)
      assert.ok(page.includes('href="/verification/convergence_results.csv"'), locale)
      assert.ok(page.includes('2.005615'), locale)
      assert.ok(home.includes(`href="/${locale}/verification/"`), locale)
      assert.ok(sitemap.includes(`<loc>https://cfdblog.cc/${locale}/verification/</loc>`), locale)
    }
    assert.ok(existsSync(new URL('out/verification/convergence_lab.py', root)))
    assert.ok(existsSync(new URL('out/verification/convergence_results.csv', root)))
  })
}

test('only audited retired pages are withdrawn and redirects retain the matching resources', () => {
  const redirects = read('public/_redirects')
  for (const locale of locales) {
    for (const [old, target] of Object.entries(retiredContent.posts)) {
      assert.match(read(`src/content/posts/${locale}/${old}.mdx`), /^draft: true$/m)
      assert.doesNotMatch(read(`src/content/posts/${locale}/${target}.mdx`), /^draft: true$/m)
      assert.ok(redirects.includes(`/${locale}/posts/${old}/  /${locale}/posts/${target}/  301`))
    }
    for (const [old, target] of Object.entries(retiredContent.tools)) {
      assert.ok(redirects.includes(`/${locale}/tools/${old}/  /${locale}/tools/${target}/  301`))
    }
    for (const old of retiredContent.retiredWithoutReplacement) {
      assert.match(read(`src/content/posts/${locale}/${old}.mdx`), /^draft: true$/m)
    }
  }
  assert.match(read('src/app/[locale]/tools/[slug]/page.tsx'), /CALCULATORS.filter\(c => !c.aliasOf\)/)
  assert.match(read('src/app/[locale]/tools/[slug]/opengraph-image.tsx'), /CALCULATORS.filter\(c => !c.aliasOf\)/)
})

if (process.env.CHECK_BUILD_OUTPUT === '1' || existsSync(new URL('out/', root))) {
  test('retired posts and tool aliases are absent from static output and sitemap', () => {
    for (const locale of publicLocales) {
      const sitemap = read(`out/sitemap/${locale}.xml`)
      const index = JSON.parse(read('out/post-index.json'))
      for (const slug of retiredPosts) {
        assert.ok(!existsSync(new URL(`out/${locale}/posts/${slug}/index.html`, root)), slug)
        assert.ok(!sitemap.includes(`/posts/${slug}/</loc>`), slug)
        assert.ok(!index.items.some(post => post.slug === slug), slug)
      }
      for (const slug of Object.keys(retiredContent.tools)) {
        assert.ok(!existsSync(new URL(`out/${locale}/tools/${slug}/index.html`, root)), slug)
        assert.ok(!sitemap.includes(`/tools/${slug}/</loc>`), slug)
      }
    }
  })
}

test('ads.txt is a committed static asset, not only a build artifact', () => {
  assert.match(read('public/ads.txt'), /^google\.com, pub-\d{16}, DIRECT, f08c47fec0942fa0\s*$/)
  assert.match(read('scripts/write-ads-txt.mjs'), /public\/ads\.txt/)
})

test('a concept note, if published again, still stays out of the index', () => {
  assert.match(read('src/app/[locale]/posts/[slug]/page.tsx'), /post\.noindex \|\| post\.editorialOnly/)
  assert.match(read('src/app/sitemap.ts'), /post\?\.noindex \|\| post\?\.editorialOnly/)
})

test('tool pages carry interpretation guidance, not only a calculator', () => {
  assert.match(read('src/app/[locale]/tools/[slug]/page.tsx'), /<ToolGuide meta=\{meta\} locale=\{loc\} \/>/)
  const guide = read('src/components/ToolGuide.tsx')
  for (const category of ['compressible','internal-flow','aerodynamics','turbomachinery','porous-rheology','dimensionless','turbulence','heat-transfer','reacting-flow','multiphase','numerics']) {
    assert.ok(guide.includes(category), category)
  }
})
