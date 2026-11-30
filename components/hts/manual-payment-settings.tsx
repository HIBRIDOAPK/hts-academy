import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCurrentTenantId } from '@/lib/supabase/tenant'
import { readHtsPaymentSettings } from '@/lib/hts/manual-payments'
import { HtsManualPaymentForm } from './manual-payment-form'

export async function HtsManualPaymentSettings() {
  const db = createAdminClient()
  const tenantId = await getCurrentTenantId()
  const config = await readHtsPaymentSettings(db,tenantId).catch(()=>null)
  return <main className="space-y-6 p-6 lg:p-8" data-testid="hts-manual-payment-settings">
    <h1 className="text-2xl font-semibold">Configuración de cobros</h1>
    <nav className="flex flex-wrap gap-4 text-sm">
      <Link href="/es/dashboard/admin/settings" prefetch={false} className="underline">General</Link>
      <Link href="/es/dashboard/admin/settings?tab=email" prefetch={false} className="underline">Correo</Link>
      <Link href="/es/dashboard/admin/settings?tab=enrollment" prefetch={false} className="underline">Matrícula</Link>
      <Link href="/es/dashboard/admin/settings?tab=payment&vista=avanzada" prefetch={false} className="underline">Configuración avanzada</Link>
    </nav>
    {config ? <HtsManualPaymentForm config={config} /> : <p role="alert">No se pudo leer la configuración. Vuelve a cargar la página antes de editar.</p>}
  </main>
}
