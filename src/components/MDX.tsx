'use client'

import { useMDXComponent } from 'next-contentlayer2/hooks'
import { KatexStyles } from '@/components/KatexStyles'
import { useState, useCallback, useEffect, isValidElement } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import Image from 'next/image'
import { CodeBlock } from '@/components/CodeBlock'
import { MDXErrorBoundary, withVizBoundary } from '@/components/MDXErrorBoundary'

// Lazy-load heavy interactive components (only used in Wednesday posts)
const NumericalDungeon = dynamic(() => import('@/components/NumericalDungeon').then((m) => ({ default: m.NumericalDungeon })))
const MachArchitect = dynamic(() => import('@/components/MachArchitect').then((m) => ({ default: m.MachArchitect })))
const { VelocityField, StreamLine, NumericalScheme, PressureContour, BoundaryCondition } = {
  VelocityField: dynamic(() => import('@/components/viz').then((m) => ({ default: m.VelocityField }))),
  StreamLine: dynamic(() => import('@/components/viz').then((m) => ({ default: m.StreamLine }))),
  NumericalScheme: dynamic(() => import('@/components/viz').then((m) => ({ default: m.NumericalScheme }))),
  PressureContour: dynamic(() => import('@/components/viz').then((m) => ({ default: m.PressureContour }))),
  BoundaryCondition: dynamic(() => import('@/components/viz').then((m) => ({ default: m.BoundaryCondition }))),
}
const KrylovConvergenceRace = dynamic(() =>
  import('@/components/post-viz/2026-04-22-cfd-linear-solvers-krylov/KrylovConvergenceRace').then((m) => ({
    default: m.KrylovConvergenceRace,
  })),
)

// <Term>은 용어 사전 전체(glossary.json, gzip 58KB)를 끌고 온다. 2026-12 기준 어떤 글도 <Term>을 쓰지 않는데
// 모든 글의 첫 번들에 실려 있었다. 쓰는 글에서만 받도록 지연 로드한다(SSR은 그대로라 링크·텍스트는 HTML에 남는다).
const Term = dynamic(() => import('@/components/Term').then((m) => ({ default: m.Term })))

const displayStyle = { fontFamily: 'var(--font-display)' }

function Steps({ children }: { children: React.ReactNode }) {
  return <div className="steps-container">{children}</div>
}

function Tabs({ labels, children }: { labels: string[]; children: React.ReactNode }) {
  const [active, setActive] = useState(0)
  const childArray = Array.isArray(children) ? children : [children]
  return (
    <div className="my-6 overflow-hidden rounded-lg" style={{ border: '1px solid var(--border)' }}>
      <div className="flex" style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        {labels.map((label, i) => (
          <button
            key={label}
            onClick={() => setActive(i)}
            className="px-4 py-2.5 text-xs font-medium transition-colors duration-100"
            style={{
              color: active === i ? 'var(--accent)' : 'var(--text-muted)',
              borderBottom: active === i ? '2px solid var(--accent)' : '2px solid transparent',
              marginBottom: '-1px',
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div>{childArray[active]}</div>
    </div>
  )
}

function Tab({ children }: { children: React.ReactNode }) {
  return <div>{children}</div>
}

function LightboxImage({ src, alt, ...props }: any) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <Image
        src={src}
        alt={alt ?? ''}
        width={1200}
        height={675}
        className="rounded-md cursor-zoom-in"
        style={{ width: '100%', height: 'auto' }}
        onClick={() => setOpen(true)}
        {...props}
      />
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt ?? 'Image fullscreen view'}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4"
          style={{ background: 'rgba(8,17,31,0.92)', cursor: 'zoom-out' }}
          onClick={() => setOpen(false)}
        >
          <Image
            src={src}
            alt={alt ?? ''}
            width={1600}
            height={900}
            className="max-h-[85vh] w-auto max-w-full rounded-lg object-contain"
            style={{ boxShadow: '0 24px 64px rgba(0,0,0,0.6)' }}
            onClick={(e) => e.stopPropagation()}
          />
          {alt && (
            <p className="mt-3 text-center text-xs" style={{ color: 'rgba(226,232,240,0.6)' }}>
              {alt}
            </p>
          )}
          <p className="mt-2 text-[10px]" style={{ color: 'rgba(226,232,240,0.3)' }}>
            Press Esc or click to close
          </p>
        </div>
      )}
    </>
  )
}

function Step({ children }: { children: React.ReactNode }) {
  return (
    <div className="step-item">
      <div className="step-content">{children}</div>
    </div>
  )
}

function Callout({ type = 'note', title, children }: { type?: 'note' | 'tip' | 'warning' | 'caution'; title?: string; children: React.ReactNode }) {
  const icons = { note: 'ℹ', tip: '💡', warning: '⚠', caution: '🚨' }
  const defaultTitles = { note: 'Note', tip: 'Tip', warning: 'Warning', caution: 'Caution' }
  return (
    <div className={`callout callout-${type}`}>
      <span className="callout-icon" aria-hidden="true">{icons[type]}</span>
      <div className="callout-content">
        <div className="callout-title">{title ?? defaultTitles[type]}</div>
        {children}
      </div>
    </div>
  )
}

// 헤딩이 인라인 코드(`...`)만으로 구성돼도 id가 비지 않도록
// React element 내부까지 재귀적으로 텍스트를 추출한다.
function extractText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractText).join('')
  if (isValidElement(node)) return extractText((node.props as { children?: React.ReactNode }).children)
  return ''
}

function slugify(children: React.ReactNode): string {
  return extractText(children)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
}

function AnchorLink({ id }: { id: string }) {
  const [copied, setCopied] = useState(false)
  // 동적 import 회피 — usePathname을 직접 호출 (서버 컴포넌트와 호환되지 않으므로
  // MDX는 이미 'use client' 트리이며 안전).
  const pathnameRef = typeof window !== 'undefined' ? window.location.pathname : '/'
  const localeMatch = pathnameRef.match(/^\/(ko|en|ja|zh|es)/)?.[1] ?? 'ko'
  const COPIED_LABEL: Record<string, string> = {
    ko: '복사됨!', en: 'Copied!', ja: 'コピー済み!', zh: '已复制!', es: '¡Copiado!',
  }

  const handleClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    const url = `${window.location.origin}${window.location.pathname}#${id}`
    navigator.clipboard.writeText(url).catch(() => {})
    window.location.hash = id
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }, [id])

  // 텍스트를 추출하지 못한 헤딩(id 없음)에는 앵커를 붙이지 않는다 — href="#"는 페이지 최상단으로 튄다.
  if (!id) return null

  return (
    <span className="relative inline-block">
      <a
        href={`#${id}`}
        onClick={handleClick}
        className="ml-2 opacity-0 transition-opacity group-hover:opacity-100"
        style={{ color: 'var(--accent)', textDecoration: 'none', fontSize: '0.875em' }}
        aria-label={`Copy link to section: ${id}`}
        tabIndex={-1}
      >
        #
      </a>
      {copied && (
        <span
          className="absolute -top-7 left-2 rounded px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap"
          style={{ background: 'var(--accent)', color: 'var(--on-accent)', pointerEvents: 'none' }}
        >
          {COPIED_LABEL[localeMatch] ?? COPIED_LABEL.en}
        </span>
      )}
    </span>
  )
}

const components = {
  // 페이지의 <h1>은 포스트 제목 하나뿐이어야 한다(page.tsx가 렌더). 본문에 `# 제목`이 있으면
  // 예전에는 두 번째 <h1>이 생겨 문서 개요가 깨졌고(검색엔진·스크린리더·AI 요약기가 주제를 잘못 잡는다),
  // 목차(h2/h3만 수집)에서도 빠졌다. 본문 최상위 헤딩은 h2로 내려 렌더한다.
  h1: ({ children, ...props }: any) => {
    const id = slugify(children)
    return (
      <h2 id={id} className="group mt-10 scroll-m-20 border-b pb-2 text-3xl font-semibold tracking-tight first:mt-0" style={{ ...displayStyle, borderColor: 'var(--border)' }} {...props}>
        {children}<AnchorLink id={id} />
      </h2>
    )
  },
  h2: ({ children, ...props }: any) => {
    const id = slugify(children)
    return (
      <h2 id={id} className="group mt-10 scroll-m-20 border-b pb-2 text-3xl font-semibold tracking-tight first:mt-0" style={{ ...displayStyle, borderColor: 'var(--border)' }} {...props}>
        {children}<AnchorLink id={id} />
      </h2>
    )
  },
  h3: ({ children, ...props }: any) => {
    const id = slugify(children)
    return (
      <h3 id={id} className="group mt-8 scroll-m-20 text-2xl font-semibold tracking-tight" style={displayStyle} {...props}>
        {children}<AnchorLink id={id} />
      </h3>
    )
  },
  h4: ({ children, ...props }: any) => {
    const id = slugify(children)
    return (
      <h4 id={id} className="group mt-6 scroll-m-20 text-xl font-semibold tracking-tight" style={displayStyle} {...props}>
        {children}<AnchorLink id={id} />
      </h4>
    )
  },
  p: (props: any) => (
    <p className="leading-7 [&:not(:first-child)]:mt-6" {...props} />
  ),
  a: ({ href, children, ...props }: any) => {
    const isExternal = typeof href === 'string' && (href.startsWith('http://') || href.startsWith('https://'))
    return (
      <Link
        href={href ?? '#'}
        className="font-medium underline underline-offset-4 transition-opacity hover:opacity-75 inline-flex items-center gap-0.5"
        style={{ color: 'var(--accent)' }}
        {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        {...props}
      >
        {children}
        {isExternal && (
          <svg className="inline h-3 w-3 shrink-0" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M2 10L10 2M10 2H5M10 2v5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        )}
      </Link>
    )
  },
  ul: (props: any) => (
    <ul className="my-6 ml-6 list-disc [&>li]:mt-2" {...props} />
  ),
  ol: (props: any) => (
    <ol className="my-6 ml-6 list-decimal [&>li]:mt-2" {...props} />
  ),
  blockquote: ({ children, ...props }: any) => (
    <blockquote
      className="relative mt-6 pl-6 italic"
      style={{ borderLeft: '3px solid var(--accent)', color: 'var(--text-muted)' }}
      {...props}
    >
      <span
        className="absolute -left-1 -top-2 select-none text-4xl leading-none"
        style={{ color: 'var(--accent)', opacity: 0.25, fontFamily: 'var(--font-display)' }}
        aria-hidden="true"
      >
        &ldquo;
      </span>
      {children}
    </blockquote>
  ),
  table: (props: any) => (
    <div className="my-6 w-full overflow-x-auto rounded-md" style={{ border: '1px solid var(--border)' }}>
      <table className="w-full text-sm" {...props} />
    </div>
  ),
  th: (props: any) => (
    <th
      className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider [&[align=center]]:text-center [&[align=right]]:text-right"
      style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)', color: 'var(--text-muted)' }}
      {...props}
    />
  ),
  td: (props: any) => (
    <td
      className="px-4 py-2.5 text-left [&[align=center]]:text-center [&[align=right]]:text-right"
      style={{ borderBottom: '1px solid var(--border)', color: 'var(--text)' }}
      {...props}
    />
  ),
  hr: (props: any) => (
    <hr className="my-8" style={{ borderColor: 'var(--border)' }} {...props} />
  ),
  pre: (props: any) => <CodeBlock {...props} />,
  img: ({ src, alt, ...props }: any) => <LightboxImage src={src} alt={alt} {...props} />,
  figure: (props: any) => (
    <figure className="my-8" {...props} />
  ),
  figcaption: (props: any) => (
    <figcaption
      className="mt-2 text-center text-xs italic"
      style={{ color: 'var(--text-muted)' }}
      {...props}
    />
  ),
  NumericalDungeon: withVizBoundary(NumericalDungeon, 'NumericalDungeon'),
  MachArchitect: withVizBoundary(MachArchitect, 'MachArchitect'),
  VelocityField: withVizBoundary(VelocityField, 'VelocityField'),
  StreamLine: withVizBoundary(StreamLine, 'StreamLine'),
  NumericalScheme: withVizBoundary(NumericalScheme, 'NumericalScheme'),
  PressureContour: withVizBoundary(PressureContour, 'PressureContour'),
  BoundaryCondition: withVizBoundary(BoundaryCondition, 'BoundaryCondition'),
  KrylovConvergenceRace: withVizBoundary(KrylovConvergenceRace, 'KrylovConvergenceRace'),
  Term,
  Callout,
  Note: (props: any) => <Callout type="note" {...props} />,
  Tip: (props: any) => <Callout type="tip" {...props} />,
  Warning: (props: any) => <Callout type="warning" {...props} />,
  Caution: (props: any) => <Callout type="caution" {...props} />,
  Steps,
  Step,
  Tabs,
  Tab,
}

interface MdxProps {
  code: string
}

export function Mdx({ code }: MdxProps) {
  const Component = useMDXComponent(code)

  return (
    <MDXErrorBoundary>
      <KatexStyles />
      <div className="mdx prose prose-zinc dark:prose-invert max-w-none">
        <Component components={components} />
      </div>
    </MDXErrorBoundary>
  )
}
