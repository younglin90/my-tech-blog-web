'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { localePathPrefix, t } from '@/lib/i18n'
import { ADSENSE, hasArticleAd } from '@/lib/monetization'

declare global {
  interface Window {
    adsbygoogle?: unknown[]
  }
}

/**
 * AdSense 디스플레이 단위 하나.
 *
 * 환경변수가 없으면 null을 반환하므로 미설정 상태에서는 DOM에 아무것도 남지 않는다.
 * 등록 메타 태그와 실제 광고 송출은 별개다. 심사와 동의 관리가 준비되기 전에는 렌더링하지 않는다.
 */
export function AdSlot({ slot }: { slot?: string }) {
  const pathname = usePathname() ?? '/'
  const { locale } = localePathPrefix(pathname)
  const unit = slot ?? ADSENSE.articleSlot
  const enabled = hasArticleAd && Boolean(ADSENSE.client) && Boolean(unit)
  const pushed = useRef(false)

  useEffect(() => {
    if (!enabled || pushed.current) return
    pushed.current = true
    try {
      ;(window.adsbygoogle = window.adsbygoogle ?? []).push({})
    } catch {
      // 광고 차단기나 로더 실패는 조용히 넘긴다.
    }
  }, [enabled, unit])

  if (!enabled) return null

  return (
    <aside
      className="my-12 border-y py-6"
      style={{ borderColor: 'var(--border)' }}
      aria-label={t(locale, 'ad.label')}
    >
      <p
        className="mb-1.5 text-[10px] uppercase tracking-wider"
        style={{ color: 'var(--text-muted)' }}
      >
        {t(locale, 'ad.label')}
      </p>
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={ADSENSE.client}
        data-ad-slot={unit}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  )
}
