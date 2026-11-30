import {notFound} from 'next/navigation'
import {activationEnabled} from '@/lib/hts/activation'
import {RedeemActivation} from '@/components/hts/redeem-activation'
import type {Metadata} from 'next'
export const metadata:Metadata={title:'Activación privada · HTS Academy',robots:{index:false,follow:false},referrer:'no-referrer'}
export default function Page(){
  if(!activationEnabled())notFound()
  return <main className="mx-auto max-w-md space-y-5 p-6"><h1 className="text-2xl font-semibold">Activa tu cuenta de HTS Academy</h1><p className="text-sm text-muted-foreground">Crea una contraseña personal de al menos 12 caracteres. Solo podrás ingresar si tu invitación sigue vigente.</p><RedeemActivation/></main>
}
