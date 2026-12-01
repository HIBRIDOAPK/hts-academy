export interface InstitutionFeatureFlags {
  challenges: boolean
  groups: boolean
  community: boolean
  advancedGamification: boolean
  teacherRevenue: boolean
  promptTemplates: boolean
  teacherApiTokens: boolean
  ai: boolean
  stripe: boolean
  crypto: boolean
}

const ALL_FEATURES: InstitutionFeatureFlags = {
  challenges: true,
  groups: true,
  community: true,
  advancedGamification: true,
  teacherRevenue: true,
  promptTemplates: true,
  teacherApiTokens: true,
  ai: true,
  stripe: true,
  crypto: true,
}

const HTS_FEATURES: InstitutionFeatureFlags = {
  challenges: false,
  groups: false,
  community: false,
  advancedGamification: false,
  teacherRevenue: false,
  promptTemplates: false,
  teacherApiTokens: false,
  ai: false,
  stripe: false,
  crypto: false,
}

/** Client-safe presentation flags. The environment decision stays on the server. */
export function institutionFeatureFlags(htsPrivatePreview: boolean): InstitutionFeatureFlags {
  return htsPrivatePreview ? HTS_FEATURES : ALL_FEATURES
}

export type HtsDisabledPathKind = 'page' | 'api'

/**
 * Request-boundary guard for legacy modules that are deliberately unavailable
 * in the private HTS deployment. Other installations are unaffected because
 * the caller only invokes this classifier when HTS_PRIVATE_PREVIEW is true.
 */
export function htsDisabledPath(pathname: string): HtsDisabledPathKind | null {
  const path = pathname.replace(/^\/(?:es|en)(?=\/)/, '')

  const pagePrefixes = [
    '/dashboard/teacher/revenue',
    '/dashboard/teacher/templates',
    '/dashboard/teacher/api-tokens',
    '/dashboard/teacher/challenges',
    '/dashboard/teacher/community',
    '/dashboard/teacher/courses/ai',
    '/dashboard/student/store',
    '/dashboard/student/challenges',
    '/dashboard/student/groups',
    '/dashboard/student/community',
    '/dashboard/student/ai-assistant',
  ]
  if (pagePrefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return 'page'

  // Per-course community pages do not share the top-level prefix.
  if (/^\/dashboard\/(?:teacher|student)\/courses\/[^/]+\/community(?:\/|$)/.test(path)) return 'page'

  const apiPrefixes = [
    '/api/teacher/templates',
    '/api/challenges',
    '/api/community',
    '/api/reto',
    '/api/stripe',
    '/api/chat/aristotle',
    '/api/chat/course-architect',
    '/api/internal/ai',
    '/api/payments/binance-personal',
    '/api/payments/solana',
  ]
  if (apiPrefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return 'api'

  return null
}
