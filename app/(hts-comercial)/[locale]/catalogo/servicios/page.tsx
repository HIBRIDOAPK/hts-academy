import Link from 'next/link'
import styles from '../catalog.module.css'
export const metadata={title:'Servicios | Híbrido Tech Systems'}
export default async function Services({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params
 return <main className={styles.content}><h1>Servicios</h1>
 <section className={styles.specDescription}><h2>Selección de equipos</h2>
 <p>Explora por tipo de equipo o necesidad y compara hasta tres fichas para revisar las diferencias.</p>
 <Link className={styles.button} href={'/'+locale+'/catalogo'} prefetch={false}>Ver equipos</Link></section>
 <section className={styles.specDescription}><h2>Cotización personalizada</h2>
 <p>Consulta precios y disponibilidad con el equipo comercial.</p>
 <Link className={styles.button} href={'/'+locale+'/catalogo/contacto'} prefetch={false}>Solicitar cotización</Link></section></main>
}
