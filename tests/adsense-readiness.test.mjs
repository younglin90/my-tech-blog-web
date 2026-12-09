import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const curation = JSON.parse(read('src/components/featured-cfd.json'))
const locales = ['ko', 'en', 'ja', 'zh', 'es']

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
    for (const locale of locales) {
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
      if (row.published) assert.doesNotMatch(front, /^draft:\s*true\s*$/m, file)
      states.push(/^editorialOnly:\s*true\s*$/m.test(front))
    }
    assert.ok(states.every(value => value === states[0]), `editorial scope differs across locales: ${row.slug}`)
  }
})

test('visualization gallery exposes only registered references in published non-editorial articles', () => {
  const manifest = JSON.parse(read('src/lib/viz-manifest.json'))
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
