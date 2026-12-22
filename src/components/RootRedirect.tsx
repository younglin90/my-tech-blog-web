'use client'

import { useEffect } from 'react'
import { LOCALES, DEFAULT_LOCALE, LOCALE_LABELS, isLocale, type Locale } from '@/lib/i18n'

// CF Pages middleware가 우선 처리하지만 정적 fallback으로 client redirect도 둔다.
// 빌드 시 /index.html로 출력되며 JS 활성화 시 즉시 적절한 locale로 이동한다.
export function RootRedirect() {
  useEffect(() => {
    const cookieMatch = document.cookie.match(/(?:^|;\s*)locale=(ko|en|ja|zh|es)/)
    const cookieLocale = cookieMatch?.[1] as Locale | undefined

    let target: Locale = DEFAULT_LOCALE
    if (isLocale(cookieLocale)) {
      target = cookieLocale
    } else {
      const lang = (navigator.language || 'en').slice(0, 2).toLowerCase()
      if ((LOCALES as readonly string[]).includes(lang)) target = lang as Locale
      else target = 'en'
    }
    window.location.replace(`/${target}/`)
  }, [])

  return (
    <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif', color: '#666', fontSize: 13 }}>
      <noscript>
        <p>
          JavaScript is disabled. Choose a language:{' '}
          {LOCALES.map((l, i) => (
            <span key={l}>{i > 0 && ' · '}<a href={`/${l}/`}>{LOCALE_LABELS[l]}</a></span>
          ))}
        </p>
      </noscript>
      <p>Redirecting...</p>
    </div>
  )
}
