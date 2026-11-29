import { SignUpForm } from '@/components/sign-up-form'
import { getCurrentTenantId } from '@/lib/supabase/tenant'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'seo' })
  return { title: t('auth.signUp') }
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  if (process.env.HTS_PRIVATE_PREVIEW === 'true') {
    const { locale } = await params
    redirect(`/${locale}/auth/login`)
  }

  const tenantId = await getCurrentTenantId()

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <SignUpForm tenantId={tenantId} />
      </div>
    </div>
  )
}
