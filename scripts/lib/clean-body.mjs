/**
 * scripts/lib/clean-body.mjs — MDX 본문에서 산문만 남기는 정제기 + SERP 설명 생성
 *
 * contentlayer.config.ts의 stripForCount와 목적이 다르다. 저쪽은 글자 수만 세면 되니
 * `[#*_\`>~|=-]+` 를 통째로 공백 치환하는데, 그러면 문장 안의 하이픈과 문장부호까지
 * 부서져 사람이 읽을 문장으로 못 쓴다. 여기서는 문장을 살려야 하므로 별도 모듈로 둔다.
 */

// CJK는 문장 끝 구두점 뒤에 공백을 두지 않는다. 라틴 문자처럼 `\s+`를 요구하면
// 일본어·중국어 단락이 통째로 한 문장으로 잡혀 문장 단위 조립이 아예 동작하지 않는다.
const SENTENCE_END = /(?<=[。！？])\s*|(?<=[.!?])\s+/

/** 프론트매터·코드·수식·JSX를 걷어내고 산문 단락만 남긴다. */
export function cleanBody(raw) {
  return raw
    .replace(/^---\n[\s\S]*?\n---\n/, '')       // frontmatter
    .replace(/```[\s\S]*?```/g, '\n')            // fenced code
    .replace(/^\s*\$\$[\s\S]*?\$\$\s*$/gm, '\n') // block math
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')           // 남은 block math
    .replace(/\$[^$\n]+\$/g, ' ')                // inline math
    .replace(/^import\s+.*$/gm, '')              // MDX import
    .replace(/<[^>]+>/g, ' ')                    // JSX/HTML 태그
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')       // 이미지
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')     // 링크 → 링크 텍스트만
    .replace(/^\|.*\|\s*$/gm, '')                // 표 행
    .replace(/^\s{0,3}#{1,6}\s+.*$/gm, '')       // 헤딩 (통째로 버린다)
    .replace(/^\s{0,3}[-*+>]\s+/gm, '')          // 목록·인용 마커
    .replace(/\*\*([^*]+)\*\*/g, '$1')           // bold
    .replace(/(?<!\w)\*([^*\n]+)\*(?!\w)/g, '$1')// italic
    .replace(/`([^`\n]+)`/g, '$1')               // inline code
    .replace(/[ \t]+/g, ' ')
    // 인라인 수식을 걷어내면 「速度場 ，」처럼 CJK 구두점 앞에 공백이 남는다
    .replace(/\s+([，、。！？：；」』）])/g, '$1')
    .replace(/([（「『])\s+/g, '$1')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

/** 정제된 본문에서 온전한 문장만 순서대로 꺼낸다. */
export function sentences(clean) {
  return clean
    .split(/\n/)
    .flatMap((line) => line.split(SENTENCE_END))
    .map((s) => s.trim())
    .filter((s) => s.length >= 12 && /[.!?。！？]$/.test(s))
}

// SERP 스니펫 예산. Google은 픽셀 폭으로 자르므로 정확한 값은 없지만,
// CJK는 글자당 폭이 약 2배라 라틴 문자 기준의 절반쯤에서 잘린다.
const BUDGET = { ko: 86, ja: 86, zh: 84, en: 158, es: 158 }
const MIN_IDEAL = { ko: 52, ja: 52, zh: 46, en: 105, es: 105 }

/**
 * frontmatter description을 SERP 예산에 맞춰 양방향으로 조정한다.
 *  - 짧으면: 본문 앞부분 문장들을 순회하며 예산 안에 들어오는 온전한 문장을 이어 붙인다.
 *    (예전에는 첫 문장 하나가 길면 즉시 break해 뒤의 알맞은 문장을 놓쳐 32%의 글이 짧은 스니펫으로 남았다.)
 *  - 길면:  예산 안에 들어오는 마지막 온전한 문장까지만 남긴다.
 * 어느 쪽도 문장을 중간에서 자르지 않는다.
 */
export function seoDescription(description, raw, locale, takeaway = '') {
  const budget = BUDGET[locale] ?? BUDGET.en
  const minIdeal = MIN_IDEAL[locale] ?? MIN_IDEAL.en
  const desc = (description ?? '').trim()

  if (desc.length > budget) {
    // 온전한 문장 단위로만 줄인다. 한 문장짜리가 예산을 넘으면 그대로 둔다 —
    // 여기서 잘라봐야 Google이 어차피 자르고, 우리가 자르면 단어 중간이 잘려 의미만 깨진다.
    const parts = desc.split(SENTENCE_END)
    if (parts.length < 2) return desc
    let out = ''
    const gap = locale === 'ja' || locale === 'zh' ? '' : ' '
    for (const p of parts) {
      const next = out ? `${out}${gap}${p}` : p
      if (next.length > budget) break
      out = next
    }
    // 첫 문장만 예산에 들어가고 그게 너무 짧으면(예: ko 36자) 스니펫 절반을 비워 두게 된다.
    // 그럴 바엔 원문 전체를 두고 Google이 픽셀 폭에서 자르게 하는 편이 더 많은 정보를 보여 준다.
    if (out.length < minIdeal) return desc
    return out || desc
  }

  let out = desc
  const norm = (s) => s.replace(/\s+/g, '').toLowerCase()
  // 일본어·중국어는 문장 사이를 붙여 쓴다. 한국어는 마침표 뒤에 공백을 둔다.
  const gap = locale === 'ja' || locale === 'zh' ? '' : ' '
  const pool = [
    ...(takeaway ? sentences(takeaway.trim()) : []),
    ...sentences(cleanBody(raw)).slice(0, 12),
  ]

  for (const s of pool) {
    if (out.length >= minIdeal) break
    // 본문 문장이 이미 포함된 내용과 중복이면 건너뛴다
    if (norm(out) && (norm(out).includes(norm(s)) || norm(s).includes(norm(out)))) continue
    const next = out ? `${out}${gap}${s}` : s
    // 첫 후보가 길어도 즉시 break하지 않고 다음 알맞은 문장을 찾는다
    if (next.length > budget) continue
    if (next.length - out.length < 10) continue
    out = next
  }
  return out
}

/**
 * MDX 본문에 실행 가능한 Python 코드 블록이 포함되어 있는지 판별한다.
 */
export function hasExecutablePython(raw) {
  return /^```python\b/m.test(raw ?? '')
}

/**
 * MDX 본문에 인용된 학술 DOI URL(https://doi.org/10....)을 중복 없이 추출한다.
 */
export function extractDoiCitations(raw) {
  if (!raw) return []
  const matches = raw.match(/https:\/\/doi\.org\/10\.\d{4,9}\/[^\s)\]"'<>]+/gi) ?? []
  const cleaned = matches.map((u) => u.replace(/[.,;:]+$/, ''))
  return Array.from(new Set(cleaned))
}

/**
 * AEO용 질문-답변 쌍 자동 추출.
 * 본문 내 실제 화면에 렌더링되는 질문형 섹션 헤딩(`## ...?` / `### ...?`)과
 * 그 바로 아래 첫 산문 답변(1~3문장, 25~320자)만 추출한다.
 * Google FAQ 가이드라인("화면에 실제로 보이는 Q&A와 일치해야 함")을 준수한다.
 */
export function extractQaPairs(raw) {
  if (!raw) return []
  const body = raw.replace(/^---\n[\s\S]*?\n---\n/, '')
  const lines = body.split(/\r?\n/)
  const pairs = []

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^#{2,3}\s+(.+[?？])\s*$/)
    if (!m) continue
    const question = m[1]
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\$[^$\n]+\$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (question.length < 8 || question.length > 160) continue

    // 다음 헤딩 전까지의 블록 수집
    const blockLines = []
    for (let j = i + 1; j < lines.length; j++) {
      if (/^#{1,6}\s+/.test(lines[j])) break
      blockLines.push(lines[j])
    }
    const prose = cleanBody(blockLines.join('\n'))
    const sents = sentences(prose)
    if (sents.length === 0) continue

    let answer = ''
    for (const s of sents.slice(0, 3)) {
      const next = answer ? `${answer} ${s}` : s
      if (next.length > 320) break
      answer = next
    }
    if (answer.length >= 25) {
      pairs.push({ question, answer })
    }
  }
  return pairs
}
