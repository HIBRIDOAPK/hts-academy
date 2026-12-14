import styles from '../catalog.module.css'
export const metadata={title:'Contacto | Híbrido Tech Systems'}
export default function Contact(){
 return <main className={styles.content}><h1>Contacto y cotizaciones</h1>
 <section className={styles.specDescription}><h2>Cuéntanos qué necesitas</h2>
 <p>Indica dónde instalarás el equipo y cuántas unidades necesitas. Si ya elegiste productos, puedes cotizarlos juntos desde el comparador.</p>
 <div className={styles.actions}>{['51972472781','51921628359'].map(n=><a key={n} href={'https://wa.me/'+n+'?text='+encodeURIComponent('Hola, quisiera orientación para una cotización.')} className={styles.button} target="_blank" rel="noopener noreferrer">WhatsApp +51 {n.slice(2)}</a>)}</div></section></main>
}
