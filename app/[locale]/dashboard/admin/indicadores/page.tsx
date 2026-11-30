import Link from 'next/link'
import {notFound,redirect} from 'next/navigation'
import {isHtsPrivatePreview} from '@/lib/themes/hts-preview'
import {getActiveMemberRole} from '@/lib/supabase/get-user-role'
import {getCurrentTenantId} from '@/lib/supabase/tenant'
import {createAdminClient} from '@/lib/supabase/admin'
import {loadOperationalIndicators} from '@/lib/hts/operational-indicators'

export default async function Page({params}:{params:Promise<{locale:string}>}){
  if(!isHtsPrivatePreview())notFound()
  const {locale}=await params
  if(await getActiveMemberRole()!=='admin')redirect('/'+locale+'/dashboard')
  const es=locale==='es'
  const base='/'+locale+'/dashboard/admin'
  const counts=await loadOperationalIndicators(createAdminClient(),await getCurrentTenantId())
  const items=[
    [es?'Estudiantes activos':'Active students',counts.students,'users'],
    [es?'Docentes activos':'Active teachers',counts.teachers,'users'],
    [es?'Cursos publicados':'Published courses',counts.published,'courses'],
    [es?'Cursos en borrador':'Draft courses',counts.drafts,'courses'],
    [es?'Matrículas registradas':'Enrollment records',counts.enrollments,'enrollments'],
    [es?'Lecciones publicadas':'Published lessons',counts.lessons,'courses'],
    [es?'Evaluaciones publicadas':'Published exams',counts.exams,'courses'],
    [es?'Evaluaciones por revisar':'Exams awaiting review',counts.review,'courses'],
    [es?'Pagos por revisar':'Payments awaiting review',counts.payments,'payment-requests'],
  ] as const
  return <main className="space-y-6 p-6 lg:p-8" data-testid="hts-operational-indicators">
    <header><h1 className="text-2xl font-bold">{es?'Indicadores operativos':'Operational indicators'}</h1><p className="text-sm text-muted-foreground">{es?'HTS Academy · cifras actuales de la gestión diaria, sin informes avanzados.':'HTS Academy · current operational counts, without advanced reports.'}</p></header>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([label,count,route])=><Link key={label} href={base+'/'+route} prefetch={false} className="rounded-lg border bg-card p-4 hover:bg-accent"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{count??'—'}</p></Link>)}
    </div>
    {items.some(item=>item[1]===null)&&<p role="status" className="text-sm">{es?'Algunas cifras no están disponibles.':'Some counts are unavailable.'}</p>}
    <div className="flex flex-wrap gap-4 text-sm">
      <Link href={base+'/monetization'} prefetch={false} className="underline">{es?'Consultar cobros e ingresos':'Payments and revenue'}</Link>
      <Link href={base} prefetch={false} className="underline">{es?'Volver al panel':'Back to dashboard'}</Link>
      <Link href={base+'/analytics'} prefetch={false} className="underline text-muted-foreground">{es?'Analíticas avanzadas (según plan)':'Advanced analytics (plan dependent)'}</Link>
    </div>
  </main>
}
