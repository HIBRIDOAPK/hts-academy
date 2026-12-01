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
  const approvedEmails=(data||[]).filter(row=>row.status==='approved').map(row=>String(row.email).trim().toLowerCase())
  const [usersResult,invitationsResult,membershipsResult]=approvedEmails.length?await Promise.all([
    admin.auth.admin.listUsers({page:1,perPage:1000}),
    admin.from('tenant_invitations').select('email,status,expires_at').eq('tenant_id',tenantId).in('email',approvedEmails),
    admin.from('tenant_users').select('user_id,status').eq('tenant_id',tenantId),
  ]):[{data:{users:[]},error:null},{data:[],error:null},{data:[],error:null}]
  const activationStatusAvailable=!usersResult.error&&!invitationsResult.error&&!membershipsResult.error&&usersResult.data.users.length<1000
  const usersByEmail=new Map(usersResult.data.users.map(user=>[user.email?.trim().toLowerCase(),user]))
  const activeUserIds=new Set((membershipsResult.data||[]).filter(row=>row.status==='active').map(row=>row.user_id))
  const validInvites=new Map((invitationsResult.data||[]).filter(row=>row.status==='pending'&&new Date(row.expires_at)>new Date()).map(row=>[String(row.email).trim().toLowerCase(),row.expires_at]))
  return <main className="space-y-5 p-6">
    <h1 className="text-2xl font-bold">Solicitudes de admisión</h1>
    <p className="text-sm text-muted-foreground">Aprobar no crea cuentas ni concede permisos. Después de verificar personalmente al destinatario, emite aquí su enlace privado. Puedes reemitirlo sin borrar la cuenta si el enlace anterior venció o no fue entregado.</p>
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
      {row.status === 'approved' && activationEnabled() && (()=>{
        const email=String(row.email).trim().toLowerCase()
        const account=usersByEmail.get(email)
        const inviteExpiresAt=validInvites.get(email)
        const state=!activationStatusAvailable?'unknown':account&&activeUserIds.has(account.id)?'active':account?.email_confirmed_at?'account-confirmed':account||inviteExpiresAt?'activation-pending':'not-issued'
        return <IssueActivation id={row.id} state={state} inviteExpiresAt={inviteExpiresAt}/>
      })()}
      {row.status === 'pending' && <form action={reviewAdmission} className="flex gap-3">
        <input type="hidden" name="id" value={row.id} />
        <button name="decision" value="approved" type="submit" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Aprobar</button>
        <button name="decision" value="rejected" type="submit" className="rounded-md border px-3 py-2 text-sm">Rechazar</button>
      </form>}
    </article>)}
  </main>
}
