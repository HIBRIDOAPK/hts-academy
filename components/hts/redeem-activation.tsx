'use client'
import {useEffect,useState} from 'react'
import {useRouter} from 'next/navigation'
import {redeemHtsActivation} from '@/app/actions/hts-activation'

export function RedeemActivation() {
  const router=useRouter()
  const [credentials,setCredentials]=useState<{hash:string;invite:string;kind:string}|null>(null)
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    const p=new URLSearchParams(window.location.hash.slice(1))
    const hash=p.get('hash'),invite=p.get('invite'),kind=p.get('kind')||'invite'
    window.history.replaceState(window.history.state,'',window.location.pathname)
    const frame=window.requestAnimationFrame(()=>{
      if(hash&&invite)setCredentials({hash,invite,kind})
      setReady(true)
    })
    return()=>window.cancelAnimationFrame(frame)
  },[])
  if(!ready)return <p>Comprobando enlace…</p>
  if(!credentials)return <p role="alert">Enlace incompleto. Abre el enlace original que te entregó administración.</p>
  return <form className="space-y-4" onSubmit={async e=>{
    e.preventDefault()
    if(busy)return
    const form=new FormData(e.currentTarget)
    if(form.get('password')!==form.get('confirmation')){setMessage('Las contraseñas no coinciden.');return}
    form.delete('confirmation')
    form.set('hash',credentials.hash);form.set('invite',credentials.invite);form.set('kind',credentials.kind)
    setBusy(true);setMessage('')
    try {
      const result=await redeemHtsActivation(form)
      if(result.success){setCredentials(null);router.replace(result.destination);router.refresh()}
      else setMessage(result.error)
    } catch {setMessage('No se pudo comprobar la activación. Contacta a administración.')}
    finally {setBusy(false)}
  }}>
    <label className="block text-sm">Contraseña nueva<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required className="mt-1 block w-full rounded-md border bg-background p-2"/></label>
    <label className="block text-sm">Repetir contraseña<input name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={128} required className="mt-1 block w-full rounded-md border bg-background p-2"/></label>
    <button type="submit" disabled={busy} className="rounded-md bg-primary px-4 py-2 text-primary-foreground">{busy?'Activando…':'Activar cuenta'}</button>
    <p role="status" className="text-sm">{message}</p>
  </form>
}
