import { LoginForm } from '@/components/login-form'
import { HTS_PREVIEW_BRAND, HTS_PREVIEW_TENANT, isHtsPrivatePreview } from '@/lib/themes/hts-preview'
import Image from 'next/image'
import Link from 'next/link'
import { getCurrentTenantId } from '@/lib/supabase/tenant'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'seo' })
  return { title: t('auth.login') }
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const preview = isHtsPrivatePreview()
  const tenantId = preview ? undefined : await getCurrentTenantId()
  const { locale } = await params

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        {preview && (
          <Image className="mx-auto mb-5" src={HTS_PREVIEW_BRAND.logo} alt={HTS_PREVIEW_BRAND.name} width={64} height={89} unoptimized />
        )}
        <LoginForm tenantId={tenantId} privateTenantId={preview ? HTS_PREVIEW_TENANT.id : undefined} allowSignup={!preview} />
        {preview && <p className="mt-4 text-center text-sm"><Link href={`/${locale}/catalogo`} prefetch={false} className="underline">{locale === 'en' ? 'Equipment catalog' : 'Catálogo de equipos'}</Link></p>}
      </div>
    </div>
  )
}
