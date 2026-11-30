import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCurrentTenantId } from '@/lib/supabase/tenant'
import { admissionsEnabled } from '@/lib/hts/admissions'
import { loadQuickDashboardCounts } from '@/lib/hts/quick-dashboard'

/** Private pilot overview. Full original dashboard remains available on demand. */
export async function HtsQuickDashboard({ locale }: { locale: string }) {
  const spanish = locale === 'es'
  const base = `/${locale}/dashboard/admin`
  const tenantId = await getCurrentTenantId()
  const counts = await loadQuickDashboardCounts(createAdminClient(), tenantId)
  const cards = [
    { label: spanish ? 'Estudiantes activos' : 'Active students', count: counts.students, href: base + '/users' },
    { label: spanish ? 'Docentes activos' : 'Active teachers', count: counts.teachers, href: base + '/users' },
    { label: spanish ? 'Cursos publicados' : 'Published courses', count: counts.published, href: base + '/courses' },
    { label: spanish ? 'Cursos en borrador' : 'Draft courses', count: counts.drafts, href: base + '/courses' },
    { label: spanish ? 'Pagos por revisar' : 'Payments to review', count: counts.payments, href: base + '/payment-requests' },
  ]
  const links = [
    { label: spanish ? 'Gestionar usuarios' : 'Manage users', href: base + '/users' },
    { label: spanish ? 'Gestionar cursos' : 'Manage courses', href: base + '/courses' },
    { label: spanish ? 'Crear curso' : 'Create course', href: base + '/courses/new' },
    { label: spanish ? 'Ajustes' : 'Settings', href: base + '/settings' },
    { label: spanish ? 'Indicadores operativos' : 'Operational indicators', href: base + '/indicadores' },
    { label: spanish ? 'Pagos y transacciones' : 'Payments and transactions', href: base + '/transactions' },
    ...(admissionsEnabled() ? [{ label: spanish ? 'Solicitudes de admisión' : 'Admissions', href: base + '/solicitudes' }] : []),
  ]
  return <div className="space-y-6 p-6 lg:p-8" data-testid="admin-dashboard">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-semibold">HTS Academy</h1>
      <p className="text-sm text-muted-foreground">{spanish ? 'Panel administrativo · Vista rápida' : 'Administration · Quick view'}</p></div>
      <Link href={base + '?vista=completa'} prefetch={false} className="rounded-md border px-3 py-2 text-sm">{spanish ? 'Ver panel completo' : 'Full dashboard'}</Link>
    </header>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map(card => <Link key={card.label} href={card.href} prefetch={false} className="rounded-lg border bg-card p-4 hover:bg-accent">
        <p className="text-sm text-muted-foreground">{card.label}</p>
        <p className="mt-2 text-2xl font-semibold tabular-nums">{card.count ?? '—'}</p>
      </Link>)}
    </div>
    {cards.some(card => card.count === null) && <p role="status" className="text-sm text-muted-foreground">{spanish ? 'Algunas cifras no están disponibles. Consulte su sección para más información.' : 'Some counts are unavailable. Open the relevant section for details.'}</p>}
    <section className="space-y-3">
      <h2 className="font-semibold">{spanish ? 'Accesos rápidos' : 'Quick links'}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map(link => <Link key={link.href} href={link.href} prefetch={false} className="rounded-lg border p-4 text-sm font-medium hover:bg-accent">{link.label}</Link>)}
      </div>
    </section>
    <p className="text-sm text-muted-foreground">{spanish ? 'El panel completo conserva los informes, la actividad y la guía de configuración. Esta vista consulta solo indicadores esenciales.' : 'The full dashboard retains reports, activity and onboarding. This view only reads essential counts.'}</p>
  </div>
}
