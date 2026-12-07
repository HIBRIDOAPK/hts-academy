import 'server-only'
import { cache } from 'react'
import { headers } from 'next/headers'
import { getActiveMemberRole } from '@/lib/supabase/get-user-role'
import { getCurrentTenantId } from '@/lib/supabase/tenant'
import { HTS_PREVIEW_TENANT, isHtsPrivatePreview } from '@/lib/themes/hts-preview'

export const canManageCatalog = cache(async () =>
  isHtsPrivatePreview() &&
  (await headers()).get('x-hts-catalog-admin-route') === '1' &&
  await getCurrentTenantId() === HTS_PREVIEW_TENANT.id &&
  await getActiveMemberRole() === 'admin'
)
