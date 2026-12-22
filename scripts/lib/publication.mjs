// 공개 언어·보류 글 설정(src/lib/publication.json)을 읽는 빌드 스크립트 공용 모듈.
// contentlayer.config.ts도 이 파일을 쓴다. 설정을 바꾸는 곳은 JSON 하나뿐이다.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const config = JSON.parse(readFileSync(join(process.cwd(), 'src/lib/publication.json'), 'utf-8'))

export const ALL_LOCALES = ['ko', 'en', 'ja', 'zh', 'es']
export const PUBLIC_LOCALES = ALL_LOCALES.filter((l) => config.publicLocales.includes(l))
export const HIDDEN_LOCALES = ALL_LOCALES.filter((l) => !config.publicLocales.includes(l))
export const HELD_POSTS = new Set(Object.keys(config.heldPosts))
export const MIN_POSTS_PER_TAG_PAGE = config.minPostsPerTagPage

export const isHeldPost = (slug) => HELD_POSTS.has(slug)

/** contentlayer가 읽지 않을 파일 (contentDirPath 기준 상대 경로) */
export const EXCLUDED_CONTENT = [
  ...HIDDEN_LOCALES.map((l) => `${l}/**`),
  ...PUBLIC_LOCALES.flatMap((l) => [...HELD_POSTS].map((slug) => `${l}/${slug}.mdx`)),
]

const POST_LINK = /^\/(?:ko|en|ja|zh|es)\/posts\/([^/#?]+)/
export const isHeldPostLink = (url) => {
  const slug = String(url ?? '').match(POST_LINK)?.[1]
  return slug !== undefined && HELD_POSTS.has(slug)
}

const isBlank = (n) => n.type === 'text' && !n.value.trim()

/** 문단·목록 항목의 내용이 보류 글 링크 하나뿐인가 */
const onlyHeldLink = (node) => {
  const kids = (node.children ?? []).filter((n) => !isBlank(n))
  if (kids.length !== 1) return false
  if (kids[0].type === 'link') return isHeldPostLink(kids[0].url)
  return kids[0].type === 'paragraph' && onlyHeldLink(kids[0])
}

/**
 * 보류 글을 가리키는 본문 링크를 정리한다. 문장 속 링크는 글자만 남기고, 그 링크뿐인
 * 목록 항목·문단은 지우며, 그 결과 비어 버린 절(예: "관련 글")은 제목도 지운다.
 * MDX 원본은 바꾸지 않으므로 글을 되살리면 링크도 함께 돌아온다.
 */
export function remarkDropHeldLinks() {
  return (tree) => {
    const clean = (node) => {
      if (!node.children) return
      const next = []
      for (const child of node.children) {
        if ((child.type === 'listItem' || child.type === 'paragraph') && onlyHeldLink(child)) {
          node.dropped = true
          continue
        }
        if (child.type === 'link' && isHeldPostLink(child.url)) {
          next.push(...child.children)
          continue
        }
        clean(child)
        if (child.type === 'list' && child.children.length === 0) {
          node.dropped = true
          next.push({ type: 'heldGap' })
          continue
        }
        next.push(child)
      }
      node.children = next
    }
    clean(tree)
    // 최상위에서 heldGap만 남은 절의 제목을 지운다.
    const kids = tree.children
    const out = []
    for (let i = 0; i < kids.length; i++) {
      if (kids[i].type === 'heading') {
        let j = i + 1
        while (j < kids.length && kids[j].type === 'heldGap') j++
        const emptied = j > i + 1 && (j === kids.length || (kids[j].type === 'heading' && kids[j].depth <= kids[i].depth))
        if (emptied) { i = j - 1; continue }
      }
      if (kids[i].type !== 'heldGap') out.push(kids[i])
    }
    tree.children = out
  }
}

/** Markdown 원문(미러·RSS용)에 대한 같은 처리 */
export function dropHeldLinksFromMarkdown(md) {
  const LINK = /\[([^\]]*)\]\((\/(?:ko|en|ja|zh|es)\/posts\/[^)\s]+)\)/g
  let emptied = false
  const lines = md.split('\n').filter((line) => {
    const m = line.match(/^\s*(?:[-*+]|\d+\.)\s+\[[^\]]*\]\(([^)\s]+)\)\s*$/)
    if (m && isHeldPostLink(m[1])) { emptied = true; return false }
    return true
  })
  let text = lines.join('\n').replace(LINK, (all, label, url) => (isHeldPostLink(url) ? label : all))
  if (emptied) text = text.replace(/^(#{2,6}) [^\n]*\n\s*(?=#{2,6} |$(?![\s\S]))/gm, '')
  return text
}
