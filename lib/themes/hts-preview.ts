import type { StoredKitTheme } from '@/lib/themes/kit'

export const HTS_PREVIEW_BRAND = {
  name: 'HTS Academy',
  logo: '/brand/hts-academy-original.png',
  theme: { type: 'kit', theme: 'estructura', brand: '#072747' },
} satisfies { name: string; logo: string; theme: StoredKitTheme }

export function isHtsPrivatePreview() {
  return process.env.HTS_PRIVATE_PREVIEW === 'true'
}
