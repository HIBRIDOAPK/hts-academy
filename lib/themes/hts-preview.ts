import type { StoredKitTheme } from '@/lib/themes/kit'
import type { Tenant } from '@/lib/supabase/tenant'

export const HTS_PREVIEW_BRAND = {
  name: 'HTS Academy',
  logo: '/brand/hts-academy-original.png',
  theme: { type: 'kit', theme: 'estructura', brand: '#072747' },
} satisfies { name: string; logo: string; theme: StoredKitTheme }

/** Fixed public identity for the private HTS deployment. Avoids repeated
 * Supabase tenant/branding reads on every request while the preview flag is on. */
export const HTS_PREVIEW_TENANT: Tenant = {
  id: '00000000-0000-0000-0000-000000000001',
  slug: 'default',
  name: HTS_PREVIEW_BRAND.name,
  domain: null,
  logo_url: null,
  plan: 'free',
  status: 'active',
}

export function isHtsPrivatePreview() {
  return process.env.HTS_PRIVATE_PREVIEW === 'true'
}
