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

// CJK 폰트는 저장소에 둔다(assets/og-fonts, @fontsource 5.3.1에서 복사, SIL OFL).
// 빌드 중 CDN에서 받으면, 네트워크가 막힌 환경에서는 satori가 동적 폰트 로딩에 실패해 빌드 전체가 멈춘다.
const FONT_FILES: Record<string, string> = {
  ko: 'noto-sans-kr-korean-700-normal.woff',
  ja: 'noto-sans-jp-japanese-700-normal.woff',
  zh: 'noto-sans-sc-chinese-simplified-700-normal.woff',
}
const FONT_CACHE: Record<string, Promise<ArrayBuffer | null>> = {}

/** locale별 CJK 폰트 바이너리를 한 번만 읽어 캐시한다. CJK가 아닌 locale은 null. */
export function loadOgFont(locale: string): Promise<ArrayBuffer | null> {
  const file = FONT_FILES[locale]
  if (!file) return Promise.resolve(null)
  if (!FONT_CACHE[locale]) {
    FONT_CACHE[locale] = readFile(join(process.cwd(), 'assets', 'og-fonts', file)).then(
      (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
    )
  }
  return FONT_CACHE[locale]
}

/** CJK 글리프가 tofu로 깨지지 않도록 satori `fonts` 옵션을 만든다. */
export async function ogFonts(locale: string) {
  const data = await loadOgFont(locale)
  if (!data) return undefined
  return [{ name: 'Noto Sans CJK', data, style: 'normal' as const, weight: 700 as const }]
}

// satori는 폰트에 없는 이모지 문자를 jsdelivr의 twemoji로 받아오며, 그 fetch 실패는 잡지 않는다.
// 네트워크가 막힌 빌드에서도 멈추지 않도록 OG 텍스트의 이모지 분류 문자를 일반 기호로 바꾸거나 지운다.
const EMOJI_TEXT_MAP: Record<string, string> = { '↔': '–', '↕': '|', '©': '(c)', '®': '(R)', '™': 'TM' }
// 수학 기호(∇ ≈ ≥ ∞ √ ∂ ⁺ ℃ …)도 번들 폰트에 없어서 satori가 fonts.googleapis.com에서 받으려 한다.
// 그 fetch에는 타임아웃이 없어, 네트워크가 느린 Cloudflare 빌드에서는 페이지 생성이 멈추고
// 빌드 전체가 시간 제한으로 종료됐다(2026-12-01 배포 실패). ASCII로 바꾸고 나머지 기호 블록은 지운다.
const MATH_TEXT_MAP: Record<string, string> = {
  '∇': 'nabla ', '∂': 'd', '√': 'sqrt', '∞': 'inf', '≈': '~', '≃': '~', '∼': '~', '≅': '~',
  '≥': '>=', '≤': '<=', '≠': '!=', '≡': '==', '≪': '<<', '≫': '>>', '∝': '~', '∈': ' in ',
  '→': '->', '←': '<-', '⇒': '=>', '⟶': '->', '℃': '°C', '∑': 'sum', '∫': 'int', '−': '-', '∙': '·',
  '⁺': '+', '⁻': '-', '⁰': '0', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
}

export function ogSafeText(text: string): string {
  return text
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}]/gu, (c) => EMOJI_TEXT_MAP[c] ?? '')
    .replace(/[\uFE0F\u200D]/g, '')
    .replace(/[\u2070-\u209F\u2100-\u214F\u2190-\u21FF\u2200-\u23FF\u27F0-\u27FF\u2A00-\u2AFF]/g, (c) => MATH_TEXT_MAP[c] ?? '')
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
