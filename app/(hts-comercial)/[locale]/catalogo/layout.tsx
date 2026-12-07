import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isHtsPrivatePreview } from '@/lib/themes/hts-preview'
import styles from './catalog.module.css'

export default async function CommercialLayout({ children, params }: Readonly<{
  children: React.ReactNode
  params: Promise<{ locale: string }>
}>) {
  const { locale } = await params
  if (!isHtsPrivatePreview() || (locale !== 'es' && locale !== 'en')) notFound()
  return <html lang="es">
    <body className={styles.catalog}>
      <header className={styles.header}>
        <Link prefetch={false} href={`/${locale}/catalogo`} className={styles.brand}>
          <Image src="/brand/hts-commercial-mark.webp" alt="" width={52} height={45} unoptimized />
          <span><strong>HÍBRIDO TECH SYSTEMS</strong><small>Seguridad • Tecnología • Soluciones</small></span>
        </Link>
        <Link prefetch={false} className={styles.academy} href={`/${locale}/auth/login`}>Acceso al aula ↗</Link>
      </header>
      {children}
      <footer className={styles.footer}>
        <strong>HÍBRIDO TECH SYSTEMS</strong><span>Imágenes referenciales. Precios y disponibilidad sujetos a confirmación.</span>
      </footer>
    </body>
  </html>
}
