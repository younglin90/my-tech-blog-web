import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

export const dynamic = 'force-static'

export default function robots(): MetadataRoute.Robots {
  const disallow = ['/admin', '/preview', '/read', '/api/']
  const aiAgents = [
    'GPTBot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'ClaudeBot',
    'Claude-Web',
    'Claude-SearchBot',
    'anthropic-ai',
    'PerplexityBot',
    'Perplexity-User',
    'Google-Extended',
    'Applebot',
    'Applebot-Extended',
    'Meta-ExternalAgent',
    'Meta-ExternalFetcher',
    'Amazonbot',
    'DuckAssistBot',
    'MistralAI-User',
    'Cohere-Ai',
    'YouBot',
    'CCBot',
    'Bytespider',
  ]

  return {
    rules: [
      // 일반 검색엔진 — 공개 콘텐츠 전부 허용 (admin/preview/read/api 제외)
      {
        userAgent: '*',
        allow: '/',
        disallow,
      },
      // AI 학습·검색·답변(AEO/GEO) 크롤러 — 명시적 허용
      ...aiAgents.map((userAgent) => ({
        userAgent,
        allow: '/',
        disallow,
      })),
    ],
    host: SITE_URL,
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
