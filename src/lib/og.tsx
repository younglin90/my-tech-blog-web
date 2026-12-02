import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { ReactElement } from 'react'

// OG 카드 공통 부품. tags/about/home/post의 기존 카드와 같은 톤을 유지하면서
// tools/series/glossary/viz 네 라우트가 같은 코드를 네 번 복사하지 않게 한다.
// (DESIGN.md: 배경 #08111f, locale별 accent)

export const OG_SIZE = { width: 1200, height: 630 }
export const OG_CONTENT_TYPE = 'image/png'

export const LOCALE_BADGE: Record<string, { label: string; color: string }> = {
  ko: { label: 'KO · 한국어', color: '#fbbf24' },
  en: { label: 'EN · English', color: '#34d399' },
  ja: { label: 'JA · 日本語', color: '#f87171' },
  zh: { label: 'ZH · 中文', color: '#a78bfa' },
  es: { label: 'ES · Español', color: '#22d3ee' },
}

// OG 폰트는 전부 저장소에 둔다(assets/og-fonts). 빌드 중 네트워크로 받으면 Cloudflare 빌드가
// 멈춰 시간 제한으로 죽는다(2026-12-01). satori는 fonts 목록 안에서 글리프가 없으면 다음 폰트로 넘어가고,
// 목록 전체에 없을 때만 fonts.googleapis.com에서 받으려 한다.
// - CJK: @fontsource 5.3.1 Noto Sans KR/JP/SC 700 (SIL OFL)
// - Latin(en/es): @fontsource 5.3.0 Noto Sans latin 400 (SIL OFL) — @vercel/og 기본 폰트와 같은 서체
// - 기호: DejaVu Sans Bold 2.37를 Latin-1·그리스·구두점·첨자·단위·화살표·수학 블록만 남겨 subset
//   (DEJAVU-LICENSE.txt). ∇ ≈ ≥ ∞ √ ∂ ⁺ ⁻ ℃ 같은 기호를 그대로 그린다.
const FONT_FILES: Record<string, string> = {
  ko: 'noto-sans-kr-korean-700-normal.woff',
  ja: 'noto-sans-jp-japanese-700-normal.woff',
  zh: 'noto-sans-sc-chinese-simplified-700-normal.woff',
}
const LATIN_FONT = 'noto-sans-latin-400-normal.woff'
const SYMBOL_FONT = 'dejavu-sans-bold-symbols.woff'
const FILE_CACHE: Record<string, Promise<ArrayBuffer>> = {}

function readFont(file: string): Promise<ArrayBuffer> {
  if (!FILE_CACHE[file]) {
    FILE_CACHE[file] = readFile(join(process.cwd(), 'assets', 'og-fonts', file)).then(
      (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
    )
  }
  return FILE_CACHE[file]
}

/** locale별 CJK 폰트 바이너리를 한 번만 읽어 캐시한다. CJK가 아닌 locale은 null. */
export function loadOgFont(locale: string): Promise<ArrayBuffer | null> {
  const file = FONT_FILES[locale]
  return file ? readFont(file) : Promise.resolve(null)
}

/**
 * satori `fonts` 옵션. 본문 서체(CJK 또는 Latin) 뒤에 기호 폰트를 붙인다.
 * 기본 폰트를 대체하므로 en/es에도 Latin 폰트를 명시한다.
 */
export async function ogFonts(locale: string) {
  const cjk = await loadOgFont(locale)
  const main = cjk
    ? { name: 'Noto Sans CJK', data: cjk, style: 'normal' as const, weight: 700 as const }
    : { name: 'Noto Sans', data: await readFont(LATIN_FONT), style: 'normal' as const, weight: 400 as const }
  return [main, { name: 'OG Symbols', data: await readFont(SYMBOL_FONT), style: 'normal' as const, weight: 700 as const }]
}

// satori는 폰트에 없는 이모지 문자를 jsdelivr의 twemoji로 받아오며, 그 fetch 실패는 잡지 않는다.
// 네트워크가 막힌 빌드에서도 멈추지 않도록 OG 텍스트의 이모지 분류 문자를 일반 기호로 바꾸거나 지운다.
const EMOJI_TEXT_MAP: Record<string, string> = { '↔': '–', '↕': '|', '©': '(c)', '®': '(R)', '™': 'TM' }
// 기호 폰트(DejaVu subset)에도 없는 수학·기술 기호 블록의 코드포인트. 이것까지 그리려 하면 satori가
// 외부 fetch를 시도하므로 지운다. 폰트를 다시 subset하면 이 목록도 다시 뽑을 것.
const UNCOVERED_SYMBOLS =
  /[\u2072-\u2073\u208F\u209D-\u209F\u210A\u214A\u214C-\u214D\u214F\u2312-\u2317\u231A-\u231B\u2322-\u2323\u2329-\u232A\u232D-\u2372\u2376-\u2379\u237B-\u237C\u237E-\u2386\u2388-\u2393\u2395-\u239A\u23AF-\u23CD\u23D0-\u23E2\u23E4\u23E6-\u23E7\u23E9-\u23FF\u2A03-\u2A0B\u2A1D-\u2A2E\u2A30-\u2A69\u2A6C-\u2A7C\u2AA1-\u2AAD\u2ABB-\u2AF8\u2AFB-\u2AFF\u0378-\u0379\u0380-\u0383\u038B\u038D\u03A2]/g

export function ogSafeText(text: string): string {
  return text
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}]/gu, (c) => EMOJI_TEXT_MAP[c] ?? '')
    .replace(/[\uFE0F\u200D]/g, '')
    .replace(UNCOVERED_SYMBOLS, '')
}

interface FrameProps {
  locale: string
  /** 터미널 프롬프트 줄 — 예: `$ ls tools/` */
  command: string
  title: string
  subtitle?: string
  /** 하단 칩 목록 (태그·카테고리 등) */
  chips?: string[]
  /** 우하단 통계 — 예: `97 calculators` */
  stat?: string
}

export function OgFrame({ locale, command, title: rawTitle, subtitle: rawSubtitle, chips = [], stat }: FrameProps): ReactElement {
  const title = ogSafeText(rawTitle)
  const subtitle = rawSubtitle === undefined ? undefined : ogSafeText(rawSubtitle)
  const badge = LOCALE_BADGE[locale] ?? LOCALE_BADGE.en
  const titleSize = title.length > 46 ? 54 : title.length > 28 ? 68 : 84

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '80px',
        background: '#08111f',
        fontFamily: 'serif',
      }}
    >
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '4px', background: badge.color }} />
      <div style={{ display: 'flex', position: 'absolute', top: '40px', right: '60px' }}>
        <span
          style={{
            fontSize: '13px',
            fontWeight: 600,
            fontFamily: 'monospace',
            color: badge.color,
            padding: '5px 12px',
            borderRadius: '9999px',
            background: 'rgba(0,0,0,0.3)',
            border: `1px solid ${badge.color}55`,
          }}
        >
          {badge.label}
        </span>
      </div>

      <div style={{ display: 'flex', marginBottom: '18px' }}>
        <span style={{ fontSize: '30px', color: badge.color, fontFamily: 'monospace' }}>{ogSafeText(command)}</span>
      </div>

      <div
        style={{
          display: 'flex',
          fontSize: `${titleSize}px`,
          fontWeight: 700,
          color: '#f1f5f9',
          letterSpacing: '-0.03em',
          lineHeight: 1.12,
          fontFamily: 'Noto Sans CJK, serif',
          marginBottom: subtitle ? '18px' : '30px',
          maxWidth: '1000px',
        }}
      >
        {title}
      </div>

      {subtitle && (
        <div
          style={{
            display: 'flex',
            fontSize: '26px',
            color: '#94a3b8',
            lineHeight: 1.4,
            fontFamily: 'Noto Sans CJK, serif',
            marginBottom: '28px',
            maxWidth: '960px',
          }}
        >
          {subtitle}
        </div>
      )}

      {chips.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', maxWidth: '1000px' }}>
          {chips.map((c) => (
            <span
              key={c}
              style={{
                fontSize: '20px',
                fontFamily: 'monospace',
                color: badge.color,
                padding: '6px 14px',
                borderRadius: '8px',
                background: `${badge.color}1f`,
                border: `1px solid ${badge.color}40`,
              }}
            >
              {ogSafeText(c)}
            </span>
          ))}
        </div>
      )}

      {stat && (
        <div style={{ display: 'flex', position: 'absolute', bottom: '44px', right: '60px' }}>
          <span style={{ fontSize: '20px', fontFamily: 'monospace', color: '#475569' }}>{ogSafeText(stat)}</span>
        </div>
      )}
    </div>
  )
}

/**
 * 자기 opengraph-image 파일이 없는 라우트가 쓸 폴백 카드(= locale 홈 카드).
 *
 * Next.js는 자식이 openGraph를 지정하면 부모 layout의 openGraph를 통째로 덮어쓴다.
 * 따라서 layout에 images를 넣어도 상속되지 않는다 — 필요한 라우트가 직접 넣어야 한다.
 */
export function ogFallbackImages(siteUrl: string, locale: string) {
  return [{ url: `${siteUrl}/${locale}/opengraph-image`, width: 1200, height: 630 }]
}
