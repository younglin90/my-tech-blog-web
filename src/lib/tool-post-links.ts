import { allPosts } from 'contentlayer/generated'
import { visibleCalculators, type CalculatorCategory, type CalculatorMeta } from '@/lib/calculators'
import type { Locale } from '@/lib/i18n'

// 카테고리별로 매칭 가중치를 줄 대표 포스트 태그·키워드 토큰
const CATEGORY_TOKENS: Record<CalculatorCategory, string[]> = {
  compressible: ['compressible', 'shock', 'riemann', 'mach', 'nozzle', 'euler', 'hllc', 'roe', 'low-mach'],
  'internal-flow': ['pipe', 'poiseuille', 'darcy', 'friction', 'internal', 'channel', 'pressure-drop', 'helical'],
  aerodynamics: ['aerodynamics', 'lift', 'drag', 'airfoil', 'boundary-layer', 'vortex', 'potential-flow'],
  turbomachinery: ['turbomachinery', 'pump', 'turbine', 'compressor', 'rotating', 'cavitation'],
  'porous-rheology': ['porous', 'darcy', 'forchheimer', 'non-newtonian', 'rheology', 'permeability'],
  dimensionless: ['nondimensionalization', 'reynolds', 'weber', 'prandtl', 'biot', 'stokes', 'mach'],
  turbulence: ['turbulence', 'wall', 'rans', 'les', 'kolmogorov', 'y-plus', 'boundary-layer'],
  'heat-transfer': ['heat-transfer', 'conduction', 'convection', 'nusselt', 'biot', 'fourier', 'thermal'],
  'reacting-flow': ['combustion', 'reacting', 'flame', 'arrhenius', 'stiff'],
  multiphase: ['multiphase', 'interface', 'vof', 'surface-tension', 'capillary', 'droplet', 'jet', 'allen-cahn'],
  numerics: ['numerical', 'cfl', 'stability', 'convergence', 'fvm', 'fdm', 'fem', 'multigrid', 'krylov', 'preconditioning', 'weno', 'tvd'],
}

const STOP_TOKENS = new Set([
  'cfd', 'flow', 'visualizer', 'calculator', 'suite', 'model', 'number', 'analysis',
  'method', 'the', 'and', 'for', 'with', 'from', '2026',
])

function tokenizeSignals(parts: Array<string | undefined>): string[] {
  const out = new Set<string>()
  for (const part of parts) {
    if (!part) continue
    const norm = part
      .toLowerCase()
      .replace(/y\+/g, 'yplus')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
    for (const tok of norm.split(/\s+/)) {
      if (tok.length >= 2 && !/^\d+$/.test(tok) && !STOP_TOKENS.has(tok)) {
        out.add(tok)
      }
    }
  }
  return Array.from(out)
}

/**
 * 계산기 도구 상세 페이지에서 연결할 관련 검증 기술 아티클 추천.
 * 색인 적격 기술 아티클(!draft && !noindex && !editorialOnly)만 대상으로 삼아
 * 크롤러와 독자 모두에게 실질적인 수치 실험·수식 근거 페이지로 연결한다.
 */
export function getRelatedPostsForTool(locale: Locale, tool: CalculatorMeta, limit = 3) {
  const candidates = allPosts.filter(
    (p) => !p.draft && !p.noindex && !p.editorialOnly && p.locale === locale,
  )
  const primaryTokens = new Set(
    tokenizeSignals([tool.slug, ...tool.tags, tool.title.en]),
  )
  const categoryTokens = new Set(
    tokenizeSignals(CATEGORY_TOKENS[tool.category] ?? []),
  )

  const scored = candidates
    .map((post) => {
      const slugWithoutDate = post.slug.replace(/^\d{4}-\d{2}-\d{2}-/, '')
      const postTokens = tokenizeSignals([slugWithoutDate, ...(post.tags ?? [])])
      let score = 0
      for (const tok of postTokens) {
        if (primaryTokens.has(tok)) score += 3.0
        else if (categoryTokens.has(tok)) score += 1.0
      }
      // 부분 접두 매칭 (예: shock <-> shocks, precond <-> preconditioning)
      for (const pTok of postTokens) {
        if (pTok.length < 4) continue
        for (const tTok of primaryTokens) {
          if (tTok.length >= 4 && pTok !== tTok && (pTok.startsWith(tTok) || tTok.startsWith(pTok))) {
            score += 1.5
          }
        }
      }
      return { post, score }
    })
    .sort((a, b) => b.score - a.score || b.post.date.localeCompare(a.post.date))

  return scored.slice(0, limit).map((x) => x.post)
}

/**
 * 기술 포스트 하단에서 연결할 관련 인터랙티브 계산기 도구 추천.
 * 확실한 주제 일치(임계 점수 >= 4.0)가 있을 때만 최대 limit개를 노출해 억지 링크를 막는다.
 */
export function getRelatedToolsForPost(postTags: string[], postSlug: string, limit = 2): CalculatorMeta[] {
  const tools = visibleCalculators()
  const slugWithoutDate = postSlug.replace(/^\d{4}-\d{2}-\d{2}-/, '')
  const postTokens = new Set(tokenizeSignals([slugWithoutDate, ...postTags]))

  const scored = tools
    .map((tool) => {
      const toolTokens = tokenizeSignals([tool.slug, ...tool.tags, tool.title.en])
      let score = 0
      for (const tok of toolTokens) {
        if (postTokens.has(tok)) score += 3.0
        else if (tok.length >= 4) {
          for (const pTok of postTokens) {
            if (pTok.length >= 4 && (pTok.startsWith(tok) || tok.startsWith(pTok))) {
              score += 1.2
              break
            }
          }
        }
      }
      return { tool, score }
    })
    .filter((x) => x.score >= 4.0)
    .sort((a, b) => b.score - a.score || a.tool.slug.localeCompare(b.tool.slug))

  return scored.slice(0, limit).map((x) => x.tool)
}
