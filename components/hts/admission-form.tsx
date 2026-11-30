import Link from 'next/link'
import { admissionsEnabled, type AdmissionRole } from '@/lib/hts/admissions'
import { submitStudentAdmission, submitTeacherAdmission } from '@/app/actions/hts-admissions'

export function AdmissionForm({ role, status }: { role: AdmissionRole; status?: string }) {
  const student = role === 'student'
  const enabled = admissionsEnabled()
  const fields = [
    { name: 'name', label: 'Nombres y apellidos', max: 120, required: true },
    { name: 'email', label: 'Correo electrónico', max: 254, required: true, type: 'email' },
    { name: 'phone', label: 'Teléfono o WhatsApp', max: 40, type: 'tel' },
    { name: 'location', label: 'País y ciudad', max: 120 },
    { name: 'interest', label: student ? 'Curso de interés' : 'Especialidad y cursos que desea impartir', max: 200, required: true },
  ]
  const messages: Record<string, string> = {
    recibido: 'Si los datos son válidos, la solicitud ha quedado registrada para revisión. No concede acceso automático.',
    invalidos: 'Revise los datos y la autorización antes de volver a enviar.',
    limite: 'Se alcanzó el límite temporal de solicitudes. Intente más tarde.',
    'no-disponible': 'No pudimos registrar la solicitud en este momento.',
  }
  return <main className="mx-auto max-w-xl px-5 py-10">
    <div className="space-y-2 border-b pb-5">
      <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">HTS Academy</p>
      <h1 className="text-3xl font-bold">{student ? 'Solicitud de ingreso de estudiantes' : 'Solicitud de incorporación de docentes'}</h1>
      <p className="text-sm text-muted-foreground">Las solicitudes se revisan individualmente. La aprobación no crea automáticamente una cuenta.</p>
    </div>
    {!enabled ? <p role="status" className="my-6 rounded-md border p-4">Las solicitudes aún no están abiertas.</p> : <>
      {status && Object.prototype.hasOwnProperty.call(messages, status) && <p role="status" className="my-4 rounded-md border p-4">{messages[status]}</p>}
      <form action={student ? submitStudentAdmission : submitTeacherAdmission} className="mt-6 space-y-5">
        {fields.map(field => <label key={field.name} className="block space-y-1 text-sm font-medium">
          <span>{field.label}{field.required ? ' *' : ''}</span>
          <input name={field.name} type={field.type || 'text'} required={field.required} maxLength={field.max} className="block w-full rounded-md border bg-background p-2" />
        </label>)}
        <label className="block space-y-1 text-sm font-medium">
          <span>{student ? 'Experiencia previa (opcional)' : 'Experiencia profesional, docente y certificaciones (opcional)'}</span>
          <textarea name="experience" rows={4} maxLength={2000} className="block w-full rounded-md border bg-background p-2" />
        </label>
        <div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="consent" value="yes" required className="mt-1" />
          <span>Autorizo a HTS Academy a utilizar los datos proporcionados para evaluar mi solicitud y contactarme sobre su resultado. No incluya documentos de identidad, contraseñas ni otros datos sensibles.</span>
        </label>
        <button type="submit" className="w-full rounded-md bg-primary p-3 font-semibold text-primary-foreground">Enviar solicitud</button>
      </form>
    </>}
    <Link href="/es/auth/login" prefetch={false} className="mt-6 block text-center text-sm underline">Volver al acceso del aula</Link>
  </main>
}
