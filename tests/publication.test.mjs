import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  ALL_LOCALES,
  HELD_POSTS,
  HIDDEN_LOCALES,
  PUBLIC_LOCALES,
  dropHeldLinksFromMarkdown,
  isHeldPostLink,
  remarkDropHeldLinks,
} from '../scripts/lib/publication.mjs'

const root = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, root), 'utf8')
const held = [...HELD_POSTS]
const heldUrl = `/en/posts/${held[0]}/`
const publicUrl = '/en/posts/fdm-fem-fvm/'

test('held posts keep their source files in all five languages', () => {
  assert.ok(PUBLIC_LOCALES.includes('en'), 'hidden languages redirect to en, so en must be public')
  for (const slug of held) {
    for (const l of ALL_LOCALES) {
      const file = `src/content/posts/${l}/${slug}.mdx`
      assert.ok(existsSync(new URL(file, root)), file)
    }
    assert.doesNotMatch(read(`src/content/posts/ko/${slug}.mdx`), /^draft:\s*true/m, `${slug}: draft 글은 heldPosts에 둘 필요가 없다`)
  }
  assert.ok(!HELD_POSTS.has('fdm-fem-fvm'))
})

test('curated entry points never point at a held post', () => {
  const sources = ['src/components/featured-cfd.json', 'src/components/StartHere.tsx', 'src/app/[locale]/posts/page.tsx', 'src/app/[locale]/verification/copy.json']
  for (const file of sources) {
    const text = read(file)
    for (const slug of held) assert.ok(!text.includes(slug), `${file} → ${slug}`)
  }
})

test('links to held posts become plain text and emptied sections disappear', () => {
  assert.ok(isHeldPostLink(heldUrl))
  assert.ok(!isHeldPostLink(publicUrl))
  const md = `See [old note](${heldUrl}) and [kept](${publicUrl}).\n\n## Related\n\n- [old note](${heldUrl})\n\n## Next\n\n- [kept](${publicUrl})\n- [old note](${heldUrl})\n`
  assert.equal(dropHeldLinksFromMarkdown(md), `See old note and [kept](${publicUrl}).\n\n## Next\n\n- [kept](${publicUrl})\n`)

  const link = (url) => ({ type: 'link', url, children: [{ type: 'text', value: 'x' }] })
  const item = (url) => ({ type: 'listItem', children: [{ type: 'paragraph', children: [link(url)] }] })
  const h = (value) => ({ type: 'heading', depth: 2, children: [{ type: 'text', value }] })
  const tree = {
    type: 'root',
    children: [
      { type: 'paragraph', children: [{ type: 'text', value: 'See ' }, link(heldUrl)] },
      h('Related'),
      { type: 'list', children: [item(heldUrl)] },
      h('Next'),
      { type: 'list', children: [item(publicUrl), item(heldUrl)] },
    ],
  }
  remarkDropHeldLinks()(tree)
  assert.deepEqual(tree.children.map((n) => n.type), ['paragraph', 'heading', 'list'])
  assert.deepEqual(tree.children[0].children.map((n) => n.type), ['text', 'text'])
  assert.equal(tree.children[1].children[0].value, 'Next')
  assert.equal(tree.children[2].children.length, 1)
})

if (process.env.CHECK_BUILD_OUTPUT === '1' || existsSync(new URL('out/', root))) {
  test('hidden languages are not exported and redirect to the English page', () => {
    const redirects = read('out/_redirects')
    for (const l of HIDDEN_LOCALES) {
      assert.ok(!existsSync(new URL(`out/${l}/`, root)), l)
      assert.ok(!existsSync(new URL(`out/sitemap/${l}.xml`, root)), l)
      assert.match(redirects, new RegExp(`^/${l}/\\*  /en/:splat  301$`, 'm'))
    }
    assert.equal((read('out/sitemap.xml').match(/<sitemap>/g) ?? []).length, PUBLIC_LOCALES.length)
  })

  test('held posts are gone from pages, menus, search data, feeds, sitemaps and llms files', () => {
    const outDir = fileURLToPath(new URL('out/', root))
    const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => relative(outDir, join(e.parentPath ?? e.path, e.name)).replaceAll('\\', '/'))
      .filter((f) => /\.(?:html|xml|txt|json|md)$/.test(f) || f === '_redirects')
    const slugs = new RegExp(`/posts/(?:${held.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?=[/"\\\\).]|$)`, 'm')
    for (const l of PUBLIC_LOCALES) {
      for (const slug of held) assert.ok(!existsSync(new URL(`out/${l}/posts/${slug}/`, root)), `${l}/${slug}`)
    }
    const leaks = files.filter((f) => {
      const hit = read(`out/${f}`).split('\n').find((line) => slugs.test(line) && !(f === '_redirects' && new RegExp(`^/[a-z]{2}${slugs.source}`).test(line)))
      return Boolean(hit)
    })
    assert.deepEqual(leaks.slice(0, 5), [])
    const other = new RegExp(`(?:href="|https://cfdblog\\.cc)/(?:${HIDDEN_LOCALES.join('|')})/`)
    if (HIDDEN_LOCALES.length) {
      assert.deepEqual(files.filter((f) => /\.(?:html|xml|txt|json)$/.test(f) && other.test(read(`out/${f}`))).slice(0, 5), [])
    }
  })
}
