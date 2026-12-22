#!/usr/bin/env node
/**
 * scripts/indexnow-changed.mjs — main에 바뀐 글만 IndexNow로 알린다.
 *
 * Bing(그리고 Bing 색인을 쓰는 Copilot·ChatGPT 검색), Naver, Yandex, Seznam이 IndexNow를 받는다.
 * Google은 IndexNow를 쓰지 않는다(Google은 sitemap lastmod로 충분).
 *
 * 사용 (GitHub Actions .github/workflows/indexnow.yml이 호출):
 *   node scripts/indexnow-changed.mjs <before-sha> <after-sha> [--dry-run]
 *
 * - 바뀐 src/content/posts/{locale}/{slug}.mdx 중 공개·색인 대상 글의 정본 URL과 그 locale 홈만 보낸다.
 *   IndexNow는 "바뀐 URL만" 보내라고 요구한다(www.indexnow.org/documentation). 매번 전체 sitemap을 보내지 않는다.
 * - 키는 public/<key>.txt 파일 이름이 곧 키다. IndexNow 프로토콜상 키 파일은 공개가 정상이다.
 * - 배포(Cloudflare Pages)가 끝나기 전에 알리면 크롤러가 이전 페이지를 가져가므로, 그 커밋의 Cloudflare Pages 체크가
 *   성공할 때까지 기다린다(GITHUB_TOKEN 필요).
 */

import { execFileSync } from 'node:child_process'
import { PUBLIC_LOCALES as LOCALES, isHeldPost } from './lib/publication.mjs'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const [before, after] = args.filter((a) => !a.startsWith('--'))
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://cfdblog.cc').replace(/\/$/, '')
const HOST = new URL(SITE_URL).hostname

const keyFile = readdirSync('public').find((f) => /^[0-9a-f]{32}\.txt$/.test(f))
if (!keyFile) {
  console.error('❌ public/<32자리 hex>.txt 키 파일이 없습니다.')
  process.exit(1)
}
const key = keyFile.replace(/\.txt$/, '')
if (readFileSync(join('public', keyFile), 'utf8').trim() !== key) {
  console.error('❌ 키 파일 내용이 파일 이름과 다릅니다.')
  process.exit(1)
}

// 첫 push(before가 0000…)나 강제 push로 before가 없으면 마지막 커밋 하나만 본다.
const zero = /^0+$/.test(before ?? '')
const range = !before || zero ? [`${after ?? 'HEAD'}~1`, after ?? 'HEAD'] : [before, after ?? 'HEAD']
let changed = []
try {
  changed = execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', ...range, '--', 'src/content/posts'], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)
} catch (e) {
  console.error(`❌ git diff 실패: ${e.message}`)
  process.exit(1)
}

const urls = new Set()
for (const file of changed) {
  const m = file.match(/^src\/content\/posts\/(ko|en|ja|zh|es)\/([^/]+)\.mdx$/)
  if (!m || !LOCALES.includes(m[1]) || isHeldPost(m[2]) || !existsSync(file)) continue
  const fm = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
  if (/^draft:\s*true/m.test(fm) || /^noindex:\s*true/m.test(fm) || /^editorialOnly:\s*true/m.test(fm)) continue
  // URL의 slug는 파일 이름에서 온다(contentlayer.config.ts). frontmatter의 slug 필드는 날짜가 빠진 옛 값인
  // 경우가 있어(예: lbm-convection-diffusion-ce-error) 쓰면 404 주소를 보낸다.
  const slug = m[2]
  urls.add(`${SITE_URL}/${m[1]}/posts/${slug}/`)
  urls.add(`${SITE_URL}/${m[1]}/`)
}

const urlList = [...urls].sort((a, b) => b.length - a.length) // 글 URL 먼저
if (urlList.length === 0) {
  console.log('ℹ️ IndexNow: 색인 대상 글 변경 없음 — 보내지 않음')
  process.exit(0)
}
console.log(`IndexNow 대상 ${urlList.length}개:\n${urlList.join('\n')}`)
if (dryRun) process.exit(0)

// 배포 완료 대기. 사이트를 직접 찔러 보면 Cloudflare가 GitHub 러너(데이터센터 IP)를 막아 200이 오지 않는다
// (2026-12-22 첫 실행이 20분 내내 실패). 대신 이 커밋의 "Cloudflare Pages" 체크가 success가 될 때까지 기다린다.
const repo = process.env.GITHUB_REPOSITORY
const token = process.env.GITHUB_TOKEN
const sha = after ?? process.env.GITHUB_SHA
if (repo && token && sha) {
  let state = 'pending'
  for (let i = 0; i < 40 && state !== 'success'; i++) {
    try {
      const r = await fetch(
        `https://api.github.com/repos/${repo}/commits/${sha}/check-runs?check_name=${encodeURIComponent('Cloudflare Pages')}`,
        { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } },
      )
      const run = (await r.json()).check_runs?.[0]
      state = run?.status === 'completed' ? run.conclusion : 'pending'
      if (state && state !== 'pending' && state !== 'success') {
        console.error(`❌ Cloudflare Pages 배포가 ${state}로 끝나 보내지 않음`)
        process.exit(1)
      }
    } catch {}
    if (state !== 'success') await new Promise((r) => setTimeout(r, 30_000))
  }
  if (state !== 'success') {
    console.error('❌ 20분 안에 Cloudflare Pages 배포가 끝나지 않아 보내지 않음')
    process.exit(1)
  }
  console.log('Cloudflare Pages 배포 완료 확인')
  await new Promise((r) => setTimeout(r, 60_000)) // CDN 전파 여유
} else {
  console.log('ℹ️ GITHUB_TOKEN 없음: 배포 대기 없이 보냄 (로컬 실행)')
}

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key, keyLocation: `${SITE_URL}/${keyFile}`, urlList }),
})
if (res.status !== 200 && res.status !== 202) {
  console.error(`❌ IndexNow 응답 실패: HTTP ${res.status} ${await res.text()}`)
  process.exit(1)
}
console.log(`✅ IndexNow 제출 완료 (HTTP ${res.status}): ${urlList.length}개 URL`)
