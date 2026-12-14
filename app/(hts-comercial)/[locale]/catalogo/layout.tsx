import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isHtsPrivatePreview } from '@/lib/themes/hts-preview'
import styles from './catalog.module.css'

export const metadata={robots:{index:false,follow:false},description:'Explora equipos de seguridad, compara especificaciones y solicita una cotización a Híbrido Tech Systems.'}

export default async function CommercialLayout({children,params}:Readonly<{children:React.ReactNode;params:Promise<{locale:string}>}>){
 const {locale}=await params
 if(!isHtsPrivatePreview()||!['es','en'].includes(locale))notFound()
 const root='/'+locale+'/catalogo'
 return <html lang="es"><body className={styles.catalog}>
  <header className={styles.header}>
    <Link prefetch={false} href={root} className={styles.brand}>
      <Image src="/brand/hts-commercial-mark.webp" alt="" width={52} height={45} unoptimized priority/>
      <span><strong>HÍBRIDO TECH SYSTEMS</strong><small>Seguridad • Tecnología • Soluciones</small></span>
    </Link>
    <nav aria-label="Navegación comercial">
      <Link prefetch={false} href={root}>Catálogo</Link>
      <Link prefetch={false} href={root+'/servicios'}>Servicios</Link>
      <Link prefetch={false} href={root+'/contacto'}>Contacto</Link>
      <a className={styles.academy} href={'/'+locale+'/auth/login'}>Acceso al aula ↗</a>
      <a className={styles.glass} href={root+'?buscar=1'} aria-label="Abrir buscador" id="hts-search">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      </a>
    </nav>
  </header>
  {children}
  <footer className={styles.footer}><strong>HÍBRIDO TECH SYSTEMS</strong>
   <Link prefetch={false} href={root}>Catálogo</Link><Link prefetch={false} href={root+'/contacto'}>Solicitar cotización</Link>
   <span>Precios y disponibilidad sujetos a confirmación.</span></footer>
 </body></html>
}
