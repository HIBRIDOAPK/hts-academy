'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveHtsManualPayments } from '@/app/actions/hts-manual-payments'
import { HTS_MANUAL_KINDS, type readHtsPaymentSettings } from '@/lib/hts/manual-payments'

export function HtsManualPaymentForm({config}:{config:Awaited<ReturnType<typeof readHtsPaymentSettings>>}) {
  const router = useRouter()
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  return <form className="max-w-3xl space-y-5" onSubmit={async e=>{
    e.preventDefault()
    if(busy) return
    const data = new FormData(e.currentTarget)
    setBusy(true);setMessage('')
    try {
      const result=await saveHtsManualPayments(data)
      setMessage(result.success?'Configuración guardada. La aprobación manual está activa.':result.error||'No se guardaron los cambios.')
      if(result.success) router.refresh()
    } catch {setMessage('No se pudo confirmar el guardado. Recarga y comprueba los datos.')}
    finally {setBusy(false)}
  }}>
    <p className="text-sm">Moneda institucional: <strong>{config.currency ?? 'Sin configurar'}</strong>. Aprobación de pagos guardada: <strong>{config.approval?'Sí':'No'}</strong>.</p>
    <p className="text-sm text-muted-foreground">Registra únicamente las cuentas autorizadas de HTS Academy. Dejar todos los campos de un método vacíos lo elimina. Las cuentas se muestran al estudiante al pagar; no incluyas claves ni contraseñas.</p>
    {HTS_MANUAL_KINDS.map(kind=>{
      const account=config.accounts.find(a=>a.kind===kind)
      const title=kind==='yape'?'Yape':kind==='plin'?'Plin':'Transferencia bancaria'
      const fields=[{key:'identifier',label:kind==='bank_transfer'?'Número de cuenta o CCI':'Número de celular (9 dígitos)',value:account?.identifier,max:120},{key:'holder',label:'Titular',value:account?.holder,max:120},...(kind==='bank_transfer'?[{key:'bank',label:'Banco',value:account?.bank,max:120}]:[]),{key:'note',label:'Nota opcional',value:account?.note,max:500}]
      return <fieldset key={kind} disabled={busy} className="space-y-3 rounded-lg border p-4">
        <legend className="px-2 font-medium">{title}</legend>
        {fields.map(f=><label key={f.key} className="block space-y-1 text-sm"><span>{f.label}</span><input name={kind+'_'+f.key} maxLength={f.max} defaultValue={f.value??''} className="block w-full rounded-md border bg-background p-2" /></label>)}
      </fieldset>
    })}
    <label className="block space-y-1 text-sm"><span>Instrucciones para el estudiante</span><textarea name="instructions" maxLength={4000} rows={4} defaultValue={config.instructions} className="block w-full rounded-md border bg-background p-2" disabled={busy}/></label>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" value="yes" required disabled={busy}/><span>Confirmo los datos de cobro. Los pagos manuales deberán ser revisados por administración antes de la matrícula.</span></label>
    <button type="submit" disabled={busy} className="rounded-md bg-primary px-4 py-2 text-primary-foreground">{busy?'Guardando…':'Guardar cobros manuales'}</button>
    <p role="status" className="text-sm">{message}</p>
  </form>
}
