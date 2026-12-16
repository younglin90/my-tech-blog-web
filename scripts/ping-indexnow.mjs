#!/usr/bin/env node
/**
 * scripts/ping-indexnow.mjs — Bing · Naver · Yandex · Seznam · ChatGPT Search 즉시 색인 알림
 *
 * 사용:
 *   INDEXNOW_KEY=<hex-key> npm run seo:indexnow
 *   node scripts/ping-indexnow.mjs --dry-run
 *
 * out/sitemap/*.xml의 모든 정본 URL을 수집해 IndexNow 배치 API로 전송한다.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const keyArgIdx = args.indexOf('--key')
const key = (keyArgIdx >= 0 ? args[keyArgIdx + 1] : process.env.INDEXNOW_KEY) ?? ''
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://cfdblog.cc').replace(/\/$/, '')
const HOST = new URL(SITE_URL).hostname

const sitemapDir = join(process.cwd(), 'out', 'sitemap')
if (!existsSync(sitemapDir)) {
  console.error('❌ out/sitemap 디렉토리가 없습니다. 먼저 npm run build를 실행하세요.')
  process.exit(1)
}

const urlSet = new Set()
for (const file of readdirSync(sitemapDir).filter((f) => f.endsWith('.xml'))) {
  const xml = readFileSync(join(sitemapDir, file), 'utf-8')
  for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    urlSet.add(m[1])
  }
}

const urlList = Array.from(urlSet).sort()
if (urlList.length === 0) {
  console.error('❌ 제출할 sitemap URL이 없습니다.')
  process.exit(1)
}

if (dryRun) {
  console.log(`✅ IndexNow dry-run: ${HOST} 대상 ${urlList.length}개 정본 URL 수집 완료`)
  process.exit(0)
}

if (!key || !/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
  console.error('❌ 유효한 INDEXNOW_KEY(8~128자 영숫자/하이픈)를 환경변수 또는 --key로 지정하세요.')
  console.error(`   (정적 키 파일 public/${key || '<INDEXNOW_KEY>'}.txt 에 동일 키를 배치 후 배포 필요)`)
  process.exit(1)
}

const payload = {
  host: HOST,
  key,
  keyLocation: `${SITE_URL}/${key}.txt`,
  urlList,
}

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(payload),
})

if (res.status !== 200 && res.status !== 202) {
  console.error(`❌ IndexNow 응답 실패: HTTP ${res.status} ${await res.text()}`)
  process.exit(1)
}

console.log(`✅ IndexNow 제출 완료 (HTTP ${res.status}): ${urlList.length}개 URL`)
