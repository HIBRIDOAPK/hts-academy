'use client'
import {useState} from 'react'
import {issueHtsActivation,requestHtsRecovery} from '@/app/actions/hts-activation'

type ActivationState='not-issued'|'activation-pending'|'account-confirmed'|'active'|'unknown'

const stateLabel:Record<ActivationState,string>={
  'not-issued':'Aprobada; falta emitir el enlace',
  'activation-pending':'Activación pendiente',
  'account-confirmed':'Cuenta confirmada; falta activar el acceso',
  active:'Cuenta activa',
  unknown:'Estado de activación no disponible',
}

export function IssueActivation({id,state,inviteExpiresAt}:{id:string;state:ActivationState;inviteExpiresAt?:string}) {
  const [busy,setBusy]=useState(false)
  const [url,setUrl]=useState('')
  const [message,setMessage]=useState('')
  const canIssue=state!=='active'
  return <div className="space-y-2 border-t pt-3">
    <p className="text-sm font-medium">{stateLabel[state]}</p>
    {state==='active' && <div>
      <button type="button" className="rounded-md border px-3 py-2 text-sm" disabled={busy}
        onClick={async () => {
          if (busy || !window.confirm('¿Solicitar recuperación para el correo verificado del titular?')) return
          setBusy(true)
          try { setMessage(await requestHtsRecovery(id)) }
          catch { setMessage('No se pudo solicitar la recuperación.') }
          finally { setBusy(false) }
        }}>{busy ? 'Solicitando…' : 'Solicitar recuperación de contraseña'}</button>
      {message && <p role="status">{message}</p>}
    </div>}
    {inviteExpiresAt&&state==='activation-pending'&&<p className="text-xs text-muted-foreground">El enlace vigente vence el {new Intl.DateTimeFormat('es-PE',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Lima'}).format(new Date(inviteExpiresAt))}.</p>}
    {canIssue&&<>
    <form onSubmit={async e=>{
      e.preventDefault()
      if(busy)return
      const form=new FormData(e.currentTarget)
      setBusy(true);setMessage('');setUrl('')
      try {
        const result=await issueHtsActivation(form)
        if(result.success)setUrl(result.url)
        else setMessage(result.error)
      } catch {setMessage('No se pudo emitir el enlace.')}
      finally {setBusy(false)}
    }} className="space-y-2">
      <input type="hidden" name="id" value={id}/>
      <label className="flex gap-2 text-sm"><input type="checkbox" name="verified_recipient" value="yes" required disabled={busy}/><span>He verificado la identidad y el correo del solicitante. Entregaré el enlace únicamente a su correo verificado mediante un canal privado. El enlace equivale a una credencial de acceso.</span></label>
      <button disabled={busy} type="submit" className="rounded-md border px-3 py-2 text-sm">{busy?'Generando…':state==='not-issued'?'Crear cuenta y enlace de activación':'Reemitir enlace de activación'}</button>
    </form>
    {message&&<p role="status" className="text-sm">{message}</p>}
    {url&&<div className="space-y-2">
      <p className="text-sm">Enlace nuevo creado sin conceder permisos de aula. Entrégalo únicamente a la persona verificada por un canal privado. No se ha enviado automáticamente y cualquier enlace anterior quedó invalidado.</p>
      <input aria-label="Enlace privado de activación" readOnly value={url} onFocus={e=>e.target.select()} className="w-full rounded-md border bg-background p-2 text-xs"/>
      <button type="button" className="rounded-md border px-3 py-1 text-sm" onClick={async()=>{try{await navigator.clipboard.writeText(url);setMessage('Copiado.')}catch{setMessage('Selecciona el enlace y cópialo manualmente.')}}}>Copiar enlace</button>
      <button type="button" className="ml-2 text-sm underline" onClick={()=>{setUrl('');setMessage('Enlace oculto; no se ha revocado.')}}>Ocultar enlace</button>
    </div>}
    </>}
  </div>
}
