import { GITHUB_REPO_URL } from '@/lib/site'
import { t, type Locale } from '@/lib/i18n'

interface Props {
  locale: Locale
  slug: string
  showMarkdown?: boolean
}

// 포스트 하단에 GitHub 소스 보기 / 편집 / 클린 Markdown(.md) 링크 노출.
// 작가 본인은 한 클릭으로 오타 수정 PR을 열 수 있고, 외부 독자·AI 에이전트에겐
// 오픈소스 원문 및 무손실 LaTeX/코드 마크다운 엔드포인트를 제공한다.
export function PostSourceLinks({ locale, slug, showMarkdown = false }: Props) {
  const filePath = `src/content/posts/${locale}/${slug}.mdx`
  const blob = `${GITHUB_REPO_URL}/blob/main/${filePath}`
  const edit = `${GITHUB_REPO_URL}/edit/main/${filePath}`
  const mdUrl = `/${locale}/posts/${slug}/index.md`
  return (
    <div
      className="mono mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
      style={{ color: 'var(--text-faint)' }}
    >
      <span aria-hidden>↳</span>
      <a
        href={blob}
        target="_blank"
        rel="noopener noreferrer"
        className="link-hover-accent"
        style={{ color: 'var(--text-muted)' }}
      >
        {t(locale, 'post.viewSource')} ↗
      </a>
      <span aria-hidden style={{ opacity: 0.5 }}>·</span>
      <a
        href={edit}
        target="_blank"
        rel="noopener noreferrer"
        className="link-hover-accent"
        style={{ color: 'var(--text-muted)' }}
      >
        {t(locale, 'post.editOnGitHub')} ↗
      </a>
      {showMarkdown && (
        <>
          <span aria-hidden style={{ opacity: 0.5 }}>·</span>
          <a
            href={mdUrl}
            className="link-hover-accent"
            style={{ color: 'var(--text-muted)' }}
            type="text/markdown"
          >
            Markdown (.md)
          </a>
        </>
      )}
    </div>
  )
}
