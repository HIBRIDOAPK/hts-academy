import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import { admissionsEnabled } from '@/lib/hts/admissions'
import { createAdminClient } from '@/lib/supabase/admin'
import { getActiveMemberRole } from '@/lib/supabase/get-user-role'
import { getCurrentTenantId } from '@/lib/supabase/tenant'
import { reviewAdmission } from '@/app/actions/hts-admissions'
import { activationEnabled } from '@/lib/hts/activation'
import { IssueActivation } from '@/components/hts/issue-activation'

export default async function Page({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  if (!admissionsEnabled()) notFound()
  if ((await getActiveMemberRole()) !== 'admin') redirect('/es/dashboard')
  const { estado } = await searchParams
  const tenantId = await getCurrentTenantId()
  const admin = createAdminClient()
  const { data, error } = await admin.from('hts_admission_requests')
    .select('id, role, name, email, phone, location, interest, experience, status, created_at')
    .eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(100)
  return <main className="space-y-5 p-6">
    <h1 className="text-2xl font-bold">Solicitudes de admisión</h1>
    <p className="text-sm text-muted-foreground">Revisar no crea cuentas ni concede permisos. Tras aprobar, emita una invitación individual desde Usuarios.</p>
    <div className="flex flex-wrap gap-4 text-sm">
      <Link href="/es/solicitud-estudiante" prefetch={false} className="underline">Formulario de estudiantes</Link>
      <Link href="/es/solicitud-docente" prefetch={false} className="underline">Formulario de docentes</Link>
      <Link href="/es/dashboard/admin/users" prefetch={false} className="underline">Gestionar invitaciones</Link>
    </div>
    {(error || estado === 'error') && <p role="alert">No fue posible completar la consulta o actualización.</p>}
    {!error && !data?.length && <p>No hay solicitudes registradas.</p>}
    {data?.map(row => <article key={row.id} className="space-y-2 rounded-lg border p-4">
      <h2 className="font-semibold">{row.name}</h2>
      <p className="text-sm break-words">{row.role === 'teacher' ? 'Docente' : 'Estudiante'} · {row.email}</p>
      <p className="text-sm break-words">{row.phone} {row.location}</p>
      <p className="text-sm break-words">{row.interest}</p>
      <p className="whitespace-pre-wrap break-words text-sm">{row.experience}</p>
      <p className="text-xs text-muted-foreground">Estado: {row.status === 'pending' ? 'Pendiente' : row.status === 'approved' ? 'Aprobada' : 'Rechazada'}</p>
      {row.status === 'approved' && activationEnabled() && <IssueActivation id={row.id} />}
      {row.status === 'pending' && <form action={reviewAdmission} className="flex gap-3">
        <input type="hidden" name="id" value={row.id} />
        <button name="decision" value="approved" type="submit" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Aprobar</button>
        <button name="decision" value="rejected" type="submit" className="rounded-md border px-3 py-2 text-sm">Rechazar</button>
      </form>}
    </article>)}
  </main>
}
