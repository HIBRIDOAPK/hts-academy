import { getUserRole, getActiveMemberRole } from '@/lib/supabase/get-user-role'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { isHtsPrivatePreview } from '@/lib/themes/hts-preview'
import { getTranslations } from 'next-intl/server'
import { AdminBreadcrumb } from '@/components/admin/admin-breadcrumb'
import { getAllSettingsByCategory, getSolanaWallet, getBinancePersonalStatus } from '@/app/actions/admin/settings'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import GeneralSettingsForm from '@/components/admin/general-settings-form'
import EmailSettingsForm from '@/components/admin/email-settings-form'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCurrentTenantId, getCurrentUserId } from '@/lib/supabase/tenant'
import EnrollmentSettingsForm from '@/components/admin/enrollment-settings-form'
import { ToursToggle } from '@/components/shared/tours-toggle'
import { DeleteAccountCard } from '@/components/shared/delete-account-card'
import { getUiState } from '@/lib/supabase/ui-state'
import { areToursEnabled } from '@/lib/ui-state-keys'
import { getMailerStatus } from '@/lib/email/status'
import { MailerStatusRow } from '@/components/admin/mailer-status-row'
import { countPreviewLessons } from '@/lib/settings/free-preview'
import { normalizeCountry } from '@/lib/countries'
import { ChallengeSettingsForm } from '@/components/challenges/challenge-settings-form'

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; vista?: string }>
}) {
  const t = await getTranslations('dashboard.admin.settings')
  const tBreadcrumbs = await getTranslations('dashboard.admin.breadcrumbs')
  const tChallenges = await getTranslations('challenges.admin')
  // Verify admin role
  const role = await getUserRole()
  if (role !== 'admin') {
    redirect('/dashboard/admin')
  }

  // In the private installation, only load the selected tab. Other installations
  // retain the original client-side tabs and provider onboarding behavior.
  const privatePreview = isHtsPrivatePreview()
  const { tab, vista } = await searchParams
  if (privatePreview && tab === 'payment' && vista !== 'avanzada') {
    if ((await getActiveMemberRole()) !== 'admin') redirect('/es/dashboard')
    const { HtsManualPaymentSettings } = await import('@/components/hts/manual-payment-settings')
    return <HtsManualPaymentSettings />
  }
  const validTabs = ['general', 'email', 'payment', 'enrollment'] as const
  const defaultTab = validTabs.find((item) => item === tab) ?? 'general'
  const showPayment = !privatePreview || defaultTab === 'payment'
  const showEnrollment = !privatePreview || defaultTab === 'enrollment'
  const showGeneral = !privatePreview || defaultTab === 'general'
  const showEmail = !privatePreview || defaultTab === 'email'

  // Fetch all settings grouped by category
  const result = await getAllSettingsByCategory()

  if (!result.success || !result.data) {
    return (
      <div className="p-8">
        <Card>
          <CardHeader>
            <CardTitle>{t('errorTitle')}</CardTitle>
            <CardDescription>
              {result.error || t('errorDesc')}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const settings = result.data

  // Fetch the tenant's Solana receiving wallet (non-blocking — empty if unset)
  const solanaWallet = showPayment ? await getSolanaWallet().catch(() => null) : null
  const solanaWalletAddress = solanaWallet?.data?.wallet_address || ''

  // Binance Pay (personal account) status — Pay ID + whether credentials are
  // stored. Secrets are never fetched (#482).
  const binancePersonal = showPayment ? await getBinancePersonalStatus().catch(() => null) : null

  // Stripe Connect status for the payment tab card (#434)
  const tenantId = await getCurrentTenantId()
  const { data: tenant } = await createAdminClient()
    .from('tenants')
    .select('name, stripe_account_id, stripe_charges_enabled, stripe_payouts_enabled, stripe_details_submitted, country')
    .eq('id', tenantId)
    .single()
  const stripeAccountId = tenant?.stripe_account_id ?? null
  const tenantName = tenant?.name ?? null
  let connectStatus = {
    chargesEnabled: tenant?.stripe_charges_enabled ?? false,
    payoutsEnabled: tenant?.stripe_payouts_enabled ?? false,
    detailsSubmitted: tenant?.stripe_details_submitted ?? false,
  }
  // While Express onboarding is incomplete, pull live status from Stripe so
  // the card is fresh right after the admin returns from the hosted flow
  // (webhook lag / local dev without webhooks). Falls back to DB state (#439).
  if (!privatePreview && stripeAccountId && !connectStatus.chargesEnabled) {
    const { syncConnectAccountStatus } = await import('@/lib/stripe-connect')
    connectStatus = (await syncConnectAccountStatus(tenantId, stripeAccountId)) ?? connectStatus
  }

  // Whether the platform mailer can send at all — read-only, from env presence
  // (#676). Rendered on the server so the API key never reaches the client.
  const mailer = getMailerStatus()

  // How many lessons the #797 backfill (and any teacher opt-in) made public —
  // shown next to the free-preview switch so an admin can see what turning it
  // off actually affects (#799).
  const previewLessonCount = showEnrollment ? await countPreviewLessons(tenantId) : 0
  const PaymentSettingsForm = showPayment
    ? (await import('@/components/admin/payment-settings-form')).default
    : null
  const ChallengeLinksList = showEnrollment
    ? (await import('@/components/challenges/challenge-links-list')).ChallengeLinksList
    : null

  // Personal (per-user) UI preferences — distinct from the tenant-wide settings
  // in the tabs above (#452). Absent user id just falls back to tours-enabled.
  const userId = await getCurrentUserId()
  const uiState = userId ? await getUiState(userId) : {}

  // The private view uses ordinary navigation, not an unregistered ARIA tab.
  const SettingsTabs = ({ children }: { children: ReactNode }) => privatePreview
    ? <div className="space-y-6">{children}</div>
    : <Tabs key={defaultTab} defaultValue={defaultTab} className="space-y-6">{children}</Tabs>
  const SettingsPanel = ({ value, children }: { value: string; children: ReactNode }) => privatePreview
    ? <section>{children}</section>
    : <TabsContent value={value}>{children}</TabsContent>

  return (
    <div className="min-h-screen bg-background" data-testid="settings-page">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="mx-auto container px-4 py-5 sm:px-6 lg:px-8">
          <div className="mb-4">
            <AdminBreadcrumb
              items={[
                { label: tBreadcrumbs('admin'), href: '/dashboard/admin' },
                { label: tBreadcrumbs('settings') },
              ]}
            />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{t('description')}</p>
        </div>
      </header>

      <main className="mx-auto container px-4 py-6 sm:px-6 lg:px-8">
        <div className="space-y-6">
          {/* Tabbed Settings Interface */}
          {privatePreview && (
            <nav aria-label={t('title')} className="flex flex-wrap gap-2">
              {validTabs.map((item) => (
                <Link
                  key={item}
                  href={`?tab=${item}`}
                  prefetch={false}
                  aria-current={defaultTab === item ? 'page' : undefined}
                  className={`rounded-md border px-3 py-2 text-sm ${defaultTab === item ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:text-foreground'}`}
                >
                  {t(`tabs.${item}`)}
                </Link>
              ))}
            </nav>
          )}
          <SettingsTabs>
            {!privatePreview && <TabsList className="flex w-full overflow-x-auto lg:w-auto">
              <TabsTrigger value="general">{t('tabs.general')}</TabsTrigger>
              <TabsTrigger value="email">{t('tabs.email')}</TabsTrigger>
              <TabsTrigger value="payment">{t('tabs.payment')}</TabsTrigger>
              <TabsTrigger value="enrollment">{t('tabs.enrollment')}</TabsTrigger>
            </TabsList>}

            {/* General Settings */}
            {showGeneral && <SettingsPanel value="general">
              <Card>
                <CardHeader>
                  <CardTitle>{t('sections.general.title')}</CardTitle>
                  <CardDescription>
                    {t('sections.general.description')}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <GeneralSettingsForm
                    settings={settings.general || {}}
                    tenantName={tenantName}
                    country={normalizeCountry(tenant?.country)}
                  />
                </CardContent>
              </Card>
            </SettingsPanel>}

            {/* Email Settings */}
            {showEmail && <SettingsPanel value="email">
              <Card>
                <CardHeader>
                  <CardTitle>{t('sections.email.title')}</CardTitle>
                  <CardDescription>
                    {t('sections.email.description')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <MailerStatusRow status={mailer} />
                  <EmailSettingsForm settings={settings.email || {}} />
                </CardContent>
              </Card>
            </SettingsPanel>}

            {/* Payment Settings */}
            {PaymentSettingsForm && <SettingsPanel value="payment">
              {/*
                Connect status, the Solana wallet and the Binance credentials
                used to be a page-level banner plus two trailing cards, each
                with its own save button. The banner alarmed about Stripe even
                when the school had Stripe switched off, and the credential
                cards sat below the form's own Save, far from the toggles that
                required them. All three now live in their provider's own row.
              */}
              <Card>
                <CardHeader>
                  <CardTitle>{t('sections.payment.title')}</CardTitle>
                  <CardDescription>
                    {t('sections.payment.description')}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <PaymentSettingsForm
                    settings={settings.payment || {}}
                    connect={{
                      accountId: stripeAccountId,
                      chargesEnabled: connectStatus.chargesEnabled,
                      payoutsEnabled: connectStatus.payoutsEnabled,
                      detailsSubmitted: connectStatus.detailsSubmitted,
                    }}
                    solanaWalletAddress={solanaWalletAddress}
                    binancePersonal={{
                      payId: binancePersonal?.payId ?? null,
                      hasCredentials: binancePersonal?.hasCredentials ?? false,
                    }}
                  />
                </CardContent>
              </Card>
            </SettingsPanel>}

            {/* Enrollment Settings */}
            {showEnrollment && <SettingsPanel value="enrollment">
              <Card>
                <CardHeader>
                  <CardTitle>{t('sections.enrollment.title')}</CardTitle>
                  <CardDescription>
                    {t('sections.enrollment.description')}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <EnrollmentSettingsForm settings={settings.enrollment || {}} previewLessonCount={previewLessonCount} />
                </CardContent>
              </Card>

              <Card className="mt-6">
                <CardHeader>
                  <CardTitle>{tChallenges('settings.title')}</CardTitle>
                  <CardDescription>{tChallenges('settings.description')}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <ChallengeSettingsForm settings={settings.challenges || {}} />
                  <div className="space-y-2">
                    <h3 className="text-sm font-medium">{tChallenges('links.title')}</h3>
                    {ChallengeLinksList && <ChallengeLinksList />}
                  </div>
                </CardContent>
              </Card>
            </SettingsPanel>}
          </SettingsTabs>

          {/* Personal preferences — per-user, kept visually separate from the
              tenant-wide settings tabs above (#452). */}
          <Card>
            <CardHeader>
              <CardTitle>{t('sections.personalPreferences.title')}</CardTitle>
              <CardDescription>
                {t('sections.personalPreferences.description')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ToursToggle initialEnabled={areToursEnabled(uiState)} />
            </CardContent>
          </Card>

          <DeleteAccountCard />
        </div>
      </main>
    </div>
  )
}
