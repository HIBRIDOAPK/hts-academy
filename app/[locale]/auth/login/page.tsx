import { LoginForm } from '@/components/login-form'
import { HTS_PREVIEW_BRAND, isHtsPrivatePreview } from '@/lib/themes/hts-preview'
import Image from 'next/image'
import { getCurrentTenantId } from '@/lib/supabase/tenant'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'seo' })
  return { title: t('auth.login') }
}

export default async function Page() {
  const preview = isHtsPrivatePreview()
  const tenantId = preview ? undefined : await getCurrentTenantId()

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        {preview && (
          <Image className="mx-auto mb-5" src={HTS_PREVIEW_BRAND.logo} alt={HTS_PREVIEW_BRAND.name} width={64} height={89} unoptimized />
        )}
        <LoginForm tenantId={tenantId} allowSignup={!preview} />
      </div>
    </div>
  )
}
