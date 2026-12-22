#!/usr/bin/env node
/**
 * scripts/apply-publication-redirects.mjs — 공개 설정(src/lib/publication.json)에 맞춘 out/_redirects 생성.
 *
 * 원본 public/_redirects는 5개 언어 기준 그대로 두고, 배포 산출물만 다음처럼 바꾼다.
 *   1. 비공개 언어: /{l}/* → /en/:splat 301 (같은 글의 영어판), 피드·llms 파일도 영어로
 *   2. 목적지가 보류 글인 줄은 뺀다 (404로 끝난다)
 *   3. 목적지 태그 페이지가 없으면 태그 목록으로 보낸다
 * 설정을 되돌리면 다음 빌드에서 원래 규칙이 그대로 돌아온다.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { HIDDEN_LOCALES, isHeldPostLink } from './lib/publication.mjs'

const OUT = 'out/_redirects'
const src = readFileSync('public/_redirects', 'utf-8').split('\n')
const hidden = new RegExp(`^/(?:${HIDDEN_LOCALES.join('|') || '-'})/`)
let dropped = 0

const lines = src.flatMap((line) => {
  const m = line.match(/^(\/\S+)\s+(\/\S+)\s+(\d{3})$/)
  if (!m) return [line]
  const [, from, to, code] = m
  if (hidden.test(from) || isHeldPostLink(to)) { dropped++; return [] }
  const tag = to.match(/^\/([a-z]{2})\/tags\/([^/]+)\/?$/)
  if (tag && !existsSync(join('out', tag[1], 'tags', decodeURIComponent(tag[2]), 'index.html'))) {
    return [`${from}  /${tag[1]}/tags/  ${code}`]
  }
  return [line]
})

if (HIDDEN_LOCALES.length > 0) {
  lines.push('# 비공개 언어 → 같은 글의 영어판 (src/lib/publication.json)')
  for (const l of HIDDEN_LOCALES) {
    lines.push(
      `/feed-${l}.xml  /feed-en.xml  301`,
      `/feed-${l}.json  /feed-en.json  301`,
      `/llms-${l}.txt  /llms-en.txt  301`,
      `/${l}  /en/  301`,
    )
  }
  // 와일드카드 규칙은 Cloudflare 권장대로 고정 규칙 뒤에 둔다.
  for (const l of HIDDEN_LOCALES) lines.push(`/${l}/*  /en/:splat  301`)
}

writeFileSync(OUT, lines.join('\n').replace(/\n*$/, '\n'))
const rules = lines.filter((l) => l.startsWith('/')).length
if (rules > 2000) { console.error(`❌ _redirects 규칙 ${rules}개 — Cloudflare Pages 고정 규칙 한도 2,000 초과`); process.exit(1) }
console.log(`✅ redirects: ${rules}개 규칙 (${dropped}개 제외, 비공개 언어 ${HIDDEN_LOCALES.join(', ') || '없음'})`)
