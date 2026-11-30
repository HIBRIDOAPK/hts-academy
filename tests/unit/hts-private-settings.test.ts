import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  role: 'admin',
  preview: true,
  solana: vi.fn(async () => null),
  binance: vi.fn(async () => null),
  stripe: vi.fn(async () => null),
  count: vi.fn(async () => 0),
  settings: vi.fn(async () => ({ success: true, data: {} })),
}))

vi.mock('next/navigation', () => ({ redirect: () => { throw new Error('redirect') } }))
vi.mock('next/link', () => ({ default: () => null }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }))
vi.mock('@/lib/themes/hts-preview', () => ({ isHtsPrivatePreview: () => state.preview }))
vi.mock('@/lib/supabase/get-user-role', () => ({ getUserRole: async () => state.role }))
vi.mock('@/lib/supabase/tenant', () => ({
  getCurrentTenantId: async () => 'test-tenant',
  getCurrentUserId: async () => 'test-user',
}))
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: { name: 'HTS Academy', country: 'PE', stripe_account_id: 'test', stripe_charges_enabled: false } }) }),
      }),
    }),
  }),
}))
vi.mock('@/app/actions/admin/settings', () => ({
  getAllSettingsByCategory: state.settings,
  getSolanaWallet: state.solana,
  getBinancePersonalStatus: state.binance,
}))
vi.mock('@/lib/stripe-connect', () => ({ syncConnectAccountStatus: state.stripe }))
vi.mock('@/lib/settings/free-preview', () => ({ countPreviewLessons: state.count }))
vi.mock('@/lib/supabase/ui-state', () => ({ getUiState: async () => ({}) }))
vi.mock('@/lib/ui-state-keys', () => ({ areToursEnabled: () => false }))
vi.mock('@/lib/email/status', () => ({ getMailerStatus: () => ({}) }))
vi.mock('@/components/admin/admin-breadcrumb', () => ({ AdminBreadcrumb: () => null }))
vi.mock('@/components/ui/tabs', () => ({ Tabs: () => null, TabsContent: () => null, TabsList: () => null, TabsTrigger: () => null }))
vi.mock('@/components/ui/card', () => ({ Card: () => null, CardContent: () => null, CardDescription: () => null, CardHeader: () => null, CardTitle: () => null }))
vi.mock('@/components/admin/general-settings-form', () => ({ default: () => null }))
vi.mock('@/components/admin/email-settings-form', () => ({ default: () => null }))
vi.mock('@/components/admin/payment-settings-form', () => ({ default: () => null }))
vi.mock('@/components/admin/enrollment-settings-form', () => ({ default: () => null }))
vi.mock('@/components/shared/tours-toggle', () => ({ ToursToggle: () => null }))
vi.mock('@/components/shared/delete-account-card', () => ({ DeleteAccountCard: () => null }))
vi.mock('@/components/admin/mailer-status-row', () => ({ MailerStatusRow: () => null }))
vi.mock('@/components/challenges/challenge-settings-form', () => ({ ChallengeSettingsForm: () => null }))
vi.mock('@/components/challenges/challenge-links-list', () => ({ ChallengeLinksList: () => null }))

import SettingsPage from '@/app/[locale]/dashboard/admin/settings/page'

const load = (tab?: string) => SettingsPage({ searchParams: Promise.resolve({ tab }) })

beforeEach(() => {
  vi.clearAllMocks()
  state.role = 'admin'
  state.preview = true
})

describe('HTS private settings request isolation', () => {
  it.each([undefined, 'general', 'email', 'unexpected'])('skips payment and enrollment data for tab %s', async (tab) => {
    await load(tab)
    expect(state.solana).not.toHaveBeenCalled()
    expect(state.binance).not.toHaveBeenCalled()
    expect(state.stripe).not.toHaveBeenCalled()
    expect(state.count).not.toHaveBeenCalled()
  })
  it('only reads payment status in the payment tab and never refreshes Stripe', async () => {
    await load('payment')
    expect(state.solana).toHaveBeenCalledOnce()
    expect(state.binance).toHaveBeenCalledOnce()
    expect(state.stripe).not.toHaveBeenCalled()
    expect(state.count).not.toHaveBeenCalled()
  })
  it('reads enrollment counts only for enrollment', async () => {
    await load('enrollment')
    expect(state.count).toHaveBeenCalledOnce()
    expect(state.solana).not.toHaveBeenCalled()
    expect(state.binance).not.toHaveBeenCalled()
    expect(state.stripe).not.toHaveBeenCalled()
  })
  it('keeps legacy behavior outside private mode', async () => {
    state.preview = false
    await load()
    expect(state.solana).toHaveBeenCalledOnce()
    expect(state.binance).toHaveBeenCalledOnce()
    expect(state.stripe).toHaveBeenCalledOnce()
    expect(state.count).toHaveBeenCalledOnce()
  })
  it('rejects non-admins before fetching settings', async () => {
    state.role = 'student'
    await expect(load()).rejects.toThrow('redirect')
    expect(state.settings).not.toHaveBeenCalled()
  })
})
