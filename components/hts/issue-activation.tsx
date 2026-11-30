'use client'
import {useState} from 'react'
import {issueHtsActivation} from '@/app/actions/hts-activation'

export function IssueActivation({id}:{id:string}) {
  const [busy,setBusy]=useState(false)
  const [url,setUrl]=useState('')
  const [message,setMessage]=useState('')
  return <div className="space-y-2 border-t pt-3">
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
      <button disabled={busy} type="submit" className="rounded-md border px-3 py-2 text-sm">{busy?'Generando…':'Crear cuenta y enlace de activación'}</button>
    </form>
    {message&&<p role="status" className="text-sm">{message}</p>}
    {url&&<div className="space-y-2">
      <p className="text-sm">Cuenta nueva creada sin permisos de aula. Envía este enlace de un solo uso por correo privado, no a grupos. No se ha enviado automáticamente.</p>
      <input aria-label="Enlace privado de activación" readOnly value={url} onFocus={e=>e.target.select()} className="w-full rounded-md border bg-background p-2 text-xs"/>
      <button type="button" className="rounded-md border px-3 py-1 text-sm" onClick={async()=>{try{await navigator.clipboard.writeText(url);setMessage('Copiado.')}catch{setMessage('Selecciona el enlace y cópialo manualmente.')}}}>Copiar enlace</button>
      <button type="button" className="ml-2 text-sm underline" onClick={()=>{setUrl('');setMessage('Enlace oculto; no se ha revocado.')}}>Ocultar enlace</button>
    </div>}
  </div>
}
