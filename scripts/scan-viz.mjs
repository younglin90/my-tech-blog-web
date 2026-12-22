#!/usr/bin/env node
/**
 * scripts/scan-viz.mjs — viz 사용 매니페스트 생성.
 *
 * src/content/posts/ko/*.mdx 본문에서 <ComponentName .../> 패턴과
 * import { X } from '@/components/post-viz/...' 구문을 추출해
 * src/lib/viz-manifest.json 으로 저장한다.
 *
 * 빌드 prebuild에서 실행. 갤러리 페이지에서 manifest를 import해 노출.
 */

import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { isHeldPost } from './lib/publication.mjs'

const POSTS_DIR = 'src/content/posts/ko'
const OUT = 'src/lib/viz-manifest.json'
const REGISTRY_OUT = 'src/lib/viz-registry.tsx'

const PRE_BUILT = ['VelocityField', 'StreamLine', 'NumericalScheme', 'PressureContour', 'BoundaryCondition', 'NumericalDungeon', 'MachArchitect']
const PRE_BUILT_IMPORTS = {
  VelocityField: '@/components/viz/VelocityField',
  StreamLine: '@/components/viz/StreamLine',
  NumericalScheme: '@/components/viz/NumericalScheme',
  PressureContour: '@/components/viz/PressureContour',
  BoundaryCondition: '@/components/viz/BoundaryCondition',
  NumericalDungeon: '@/components/NumericalDungeon',
  MachArchitect: '@/components/MachArchitect',
}

function listMdx(dir) {
  return readdirSync(dir).filter((n) => n.endsWith('.mdx')).map((n) => join(dir, n))
}

let items = []  // { component, type: 'pre-built'|'custom', postSlug, postTitle, postUrl, file? }

for (const file of listMdx(POSTS_DIR)) {
  const content = readFileSync(file, 'utf-8')
  const slug = basename(file, '.mdx')
  const titleMatch = content.match(/^title:\s*"([^"]+)"/m)
  const title = titleMatch ? titleMatch[1] : slug
  const draftMatch = content.match(/^draft:\s*(true|false)/m)
  if (draftMatch && draftMatch[1] === 'true') continue
  if (/^editorialOnly:\s*true\s*$/m.test(content)) continue
  if (isHeldPost(slug)) continue

  // pre-built JSX: <Foo ...
  for (const name of PRE_BUILT) {
    const re = new RegExp(`<${name}[\\s/>]`)
    if (re.test(content)) {
      items.push({
        component: name,
        type: 'pre-built',
        postSlug: slug,
        postTitle: title,
        postUrl: `/posts/${slug}`,
      })
    }
  }

  // custom: import { X } from '@/components/post-viz/{folder}/X'
  const importRe = /import\s*\{\s*([^}]+?)\s*\}\s*from\s*['"]@\/components\/post-viz\/([^/'"]+)\/([^'"]+)['"]/g
  let m
  while ((m = importRe.exec(content)) !== null) {
    const [, names, folder, fileName] = m
    for (const n of names.split(',').map((s) => s.trim())) {
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(n) || !new RegExp(`<${n}[\\s/>]`).test(content)) continue
      items.push({
        component: n,
        type: 'custom',
        postSlug: slug,
        postTitle: title,
        postUrl: `/posts/${slug}`,
        folder,
        file: `src/components/post-viz/${folder}/${fileName}.tsx`,
      })
    }
  }
}

// Gallery only exposes visualizations actually used by published articles.
// A withdrawn or unused component is not an independently published demo.

// A gallery card renders a component with default props, so repeated shared
// components provide identical cards. Custom exports with the same name but
// distinct files cannot safely use the current component-name registry: omit
// these ambiguous cards until their identities can be resolved. Articles keep
// their original imports and visualizations.
const pathsByName = new Map()
for (const item of items) {
  const path = item.type === 'pre-built' ? PRE_BUILT_IMPORTS[item.component] : item.file
  if (!pathsByName.has(item.component)) pathsByName.set(item.component, new Set())
  pathsByName.get(item.component).add(path)
}
const gallerySeen = new Set()
items = items.filter(item => {
  if (pathsByName.get(item.component).size !== 1 || gallerySeen.has(item.component)) return false
  gallerySeen.add(item.component)
  return true
})

writeFileSync(OUT, JSON.stringify(items, null, 2))
console.log(`✅ viz manifest 생성: ${items.length}개 항목 → ${OUT}`)

const registryEntries = items.map(item => ({
  component: item.component,
  importPath: item.type === 'pre-built'
    ? PRE_BUILT_IMPORTS[item.component]
    : item.file.replace(/^src\//, '@/').replace(/\.tsx$/, ''),
}))

const seen = new Set()
const registry = registryEntries
  .filter((entry) => {
    if (seen.has(entry.component)) return false
    seen.add(entry.component)
    return true
  })
  .sort((a, b) => a.component.localeCompare(b.component))

const registrySource = `'use client'

import dynamic from 'next/dynamic'
import type { ComponentType } from 'react'
import { VizMount } from '@/components/VizMount'

function VizLoading() {
  return (
    <div className="rounded-lg p-4 text-xs" style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
      Loading visualization...
    </div>
  )
}

// 각 viz는 뷰포트 300px 앞에 올 때까지 마운트하지 않는다. post-viz는 전부
// 조건 없는 requestAnimationFrame 루프를 돌기 때문에, 그냥 두면 페이지 로드 즉시
// 캔버스 루프가 hydration·첫 입력과 메인 스레드를 놓고 경쟁한다. (src/components/VizMount.tsx)
function lazyViz(load: () => Promise<{ default: ComponentType }>): ComponentType {
  const Inner = dynamic(load, { ssr: false, loading: VizLoading })
  const Wrapped = () => <VizMount Component={Inner} />
  return Wrapped
}

export const VIZ_COMPONENTS: Record<string, ComponentType> = {
${registry.map(({ component, importPath }) => `  ${JSON.stringify(component)}: lazyViz(() => import(${JSON.stringify(importPath)}).then((m) => ({ default: m.${component} }))),`).join('\n')}
}
`

writeFileSync(REGISTRY_OUT, registrySource)
console.log(`✅ viz registry 생성: ${registry.length}개 컴포넌트 → ${REGISTRY_OUT}`)
