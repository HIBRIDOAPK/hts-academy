import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCurrentTenantId } from '@/lib/supabase/tenant'
import { readHtsPaymentSettings, htsRevenueByCurrency } from '@/lib/hts/manual-payments'
import { isManualPaymentAccountComplete } from '@/lib/payments/manual-payment-accounts'
import { formatCurrency } from '@/lib/currency'

export async function HtsPaymentsOverview() {
  const db=createAdminClient()
  const tenantId=await getCurrentTenantId()
  const [config,transactions,pending]=await Promise.all([
    readHtsPaymentSettings(db,tenantId).catch(()=>null),
    db.from('transactions').select('currency,amount,refunded_amount',{count:'exact'}).eq('tenant_id',tenantId).eq('status','successful').order('transaction_id').limit(500),
    db.from('payment_requests').select('*',{count:'exact',head:true}).eq('tenant_id',tenantId).in('status',['pending','contacted','payment_received']),
  ])
  const complete=!transactions.error && transactions.count!==null && transactions.count===(transactions.data?.length??0)
  const summary=complete?htsRevenueByCurrency(transactions.data??[]):null
  const accounts=config?.accounts.filter(isManualPaymentAccountComplete)??[]
  const totals=summary?.totals.length?summary.totals:summary&&summary.unidentified===0&&config?.currency?[{currency:config.currency,total:0}]:[]
  return <main className="space-y-6 p-6 lg:p-8" data-testid="monetization-page">
    <header><h1 className="text-2xl font-semibold">Cobros e ingresos</h1><p className="text-sm text-muted-foreground">HTS Academy · pagos manuales y revisión administrativa</p></header>
    <section className="grid gap-4 sm:grid-cols-2">
      <article className="rounded-lg border p-4"><h2 className="font-medium">Ingresos confirmados, netos de devoluciones</h2>
      {!summary?<p role="status">No hay un total completo disponible. Consulta Transacciones.</p>:totals.map(row=><p className="mt-2 text-2xl font-semibold" key={row.currency}>{formatCurrency(row.total,row.currency,'es-PE')} <span className="text-sm">{row.currency}</span></p>)}
      {summary&&summary.unidentified>0&&<p role="status">Hay {summary.unidentified} operaciones sin moneda o importe válido; se excluyen del total.</p>}
      </article>
      <article className="rounded-lg border p-4"><h2 className="font-medium">Pagos por revisar</h2><p className="mt-2 text-2xl font-semibold">{pending.error?'—':pending.count??'—'}</p></article>
    </section>
    <section className="space-y-2 rounded-lg border p-4"><h2 className="font-medium">Estado de cobros manuales</h2>
    {!config?<p>No se pudo consultar la configuración.</p>:<>
      <p>Moneda: {config.currency??'Sin configurar'}. Aprobación guardada: {config.approval?'Sí':'No'}.</p>
      <p>{accounts.length?accounts.map(a=>a.method).join(', '):'Todavía no hay cuentas de cobro completas.'}</p>
      <p>{config.instructions.trim()?'Instrucciones registradas.':'Faltan instrucciones de pago.'}</p>
    </>}
    <Link href="/es/dashboard/admin/settings?tab=payment" prefetch={false} className="inline-block underline">Configurar Yape, Plin y transferencia</Link>
    </section>
    <nav className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {['payment-requests','transactions','products','plans','subscriptions','earnings','payouts','invoices'].map((slug,i)=><Link key={slug} href={'/es/dashboard/admin/'+slug} prefetch={false} className="rounded-lg border p-3 hover:bg-accent">{['Solicitudes de pago','Transacciones','Productos','Planes','Suscripciones','Ganancias','Retiros','Facturas'][i]}</Link>)}
    </nav>
  </main>
}
