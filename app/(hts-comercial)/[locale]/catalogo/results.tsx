'use client'

import {useEffect,useMemo,useRef,useState} from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {CompareButton,CompareLink} from '@/components/hts/commercial-controls'
import {catalogPageSize,priceText,productImage} from '@/lib/hts/commercial-catalog'
import {productName,catalogFacets,catalogQuery,catalogSearch,filterCatalog,type CatalogFilters,type IndexedProduct} from '@/lib/hts/catalog-search'
import styles from './catalog.module.css'

const catalogSort=new Intl.Collator('es',{numeric:true})
const empty=catalogSearch({})
const labels={category:'Categoría',type:'Subcategoría',brand:'Marca',resolution:'Resolución',technology:'Tecnología',feature:'Característica',need:'Necesidad',channel:'Canales',capacity:'Almacenamiento',site:'Instalación',q:'Buscar',min:'Desde',max:'Hasta',order:'Orden',currency:'Moneda',page:'Página'}
const options=['category','type','brand','technology','feature','resolution','channel','capacity','site'] as const
const siteNames:Record<string,string>={indoor:'Interior',outdoor:'Exterior',asc:'Menor precio',desc:'Mayor precio'}
export function CatalogResults({locale,index,initial,openSearch=false}:{locale:string;index:IndexedProduct[];initial:CatalogFilters;openSearch?:boolean}){
 const root='/'+locale+'/catalogo'
 const [filters,set]=useState(initial)
 const [searching,search]=useState(openSearch||!!initial.q)
 const [expanded,expand]=useState(false)
 const [suggest,show]=useState(false)
 const input=useRef<HTMLInputElement>(null)
 const all=useMemo(()=>catalogFacets(index),[index])
 const results=useMemo(()=>filterCatalog(index,filters),[index,filters])
 const choices=useMemo(()=>options.filter(key=>expanded||(key==='type'&&filters.category)).map(key=>{
   const rows=filters[key]?filterCatalog(index,{...filters,[key]:''}):results
   const values=new Set<string>()
   for(const p of rows){
     const list=key==='resolution'?p.resolutions:key==='technology'?p.technology:key==='feature'?p.tags:
       key==='site'&&p.site==='both'?['indoor','outdoor']:[p[key]]
     for(const v of list)if(v)values.add(v)
   }
   return {key,values:[...values].sort((a,b)=>catalogSort.compare(a,b))}
 }),[expanded,index,filters,results])
 const count=results.length
 const pages=Math.max(1,Math.ceil(count/catalogPageSize))
 const page=Math.min(pages,filters.page)
 const products=results.slice((page-1)*catalogPageSize,page*catalogPageSize)
 const query=catalogQuery({...filters,page})
 const suffix=query?'?'+query:''
 const active=(Object.keys(labels) as (keyof CatalogFilters)[]).filter(k=>k!=='page'&&filters[k]!==empty[k])

 useEffect(()=>{
   const trigger=document.getElementById('hts-search')
   function open(e:MouseEvent){if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();search(true);requestAnimationFrame(()=>input.current?.focus())}
   function restore(){
     const params=new URLSearchParams(location.search)
     const next=catalogSearch(Object.fromEntries(params))
     set(next);search(!!next.q||params.has('buscar'));show(false)
   }
   // Next can keep this client component mounted on a same-route link.
   // Reset the current filters as well as the address bar in that case.
   function resetCatalog(event:MouseEvent){
     if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
     const link=event.target instanceof Element?event.target.closest('a'):null
     if(!link||link.target||link.hasAttribute('download')||link.href!==location.origin+root||location.pathname!==root)return
     event.preventDefault()
     if(location.search||location.hash)history.pushState(null,'',root)
     restore();expand(false);window.scrollTo({top:0})
   }
   document.addEventListener('click',resetCatalog,true)
   trigger?.addEventListener('click',open)
   window.addEventListener('popstate',restore)
   // A restored route can mount after popstate, with the original server
   // props even though the browser has moved to another page of results.
   let mounted=true
   queueMicrotask(()=>{
     if(mounted&&location.pathname===root){
       const current=catalogSearch(Object.fromEntries(new URLSearchParams(location.search)))
       if(catalogQuery(current)!==catalogQuery(initial))restore()
     }
   })
   const id=location.hash.slice(1)
   if(id==='resultados'||index.some(p=>p.code===id))requestAnimationFrame(()=>{
     if(mounted)(document.getElementById(id)??document.getElementById('resultados'))?.scrollIntoView({block:id==='resultados'?'start':'center'})
   })
   return ()=>{mounted=false;document.removeEventListener('click',resetCatalog,true);trigger?.removeEventListener('click',open);window.removeEventListener('popstate',restore)}
 },[index,initial,root])
 useEffect(()=>{if(openSearch&&searching)input.current?.focus()},[openSearch,searching])
 function apply(patch:Partial<CatalogFilters>,replace=false){
   const next={...filters,page:1,...patch}
   if(next.category!==filters.category)next.type=''
   set(next)
   const serialized=catalogQuery(next)
   const target=root+(serialized?'?'+serialized:'')
   if(location.pathname+location.search!==target){
     if(replace)history.replaceState(history.state,'',target)
     else history.pushState(null,'',target)
   }
 }
 function close(){search(false);show(false);document.getElementById('hts-search')?.focus()}
 function clear(){apply(empty);show(false)}
 function pageButton(target:number,label:string){
   // A tap on the painted server document can precede hydration. The browser
   // can navigate with the same query even before React attaches listeners.
   const params=new URLSearchParams(catalogQuery({...filters,page:target}))
   return <form action={root} method="get" onSubmit={event=>{
     event.preventDefault()
     apply({page:target})
     document.getElementById('resultados')?.scrollIntoView()
   }}>
     {Array.from(params,([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}
     <button type="submit">{label}</button>
   </form>
 }
 return <main className={styles.content} data-testid="hts-commercial-catalog">
  <div className={styles.heading}><h1>Catálogo de equipos</h1>
   <button className={styles.button} aria-controls="filtros" aria-expanded={expanded} onClick={()=>expand(!expanded)}>Filtros{active.length?' ('+active.length+')':''}</button></div>
  {searching&&<div className={styles.search} role="search" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();close()}if(e.key==='Enter')show(false)}}>
   <input aria-label="Buscar equipos" type="search" ref={input} placeholder="Ej. cámara con audio" maxLength={120} value={filters.q}
     onChange={e=>{const q=e.target.value;apply({q},!!filters.q);show(!!q)}}/>
   <button onClick={clear}>Limpiar</button><button onClick={close} aria-label="Cerrar buscador">✕</button>
   {suggest&&filters.q&&<div className={styles.suggest}>{products.slice(0,3).map(p=><button key={p.code} onClick={()=>{apply({q:p.code});show(false);input.current?.focus()}}>{p.brand} {p.model}</button>)}</div>}
  </div>}
  {!!index.length&&<section className={styles.explore}>
   <h2>Por tipo de equipo</h2><div>{all.categories.map(category=>
     <button key={category} aria-pressed={filters.category===category} onClick={()=>{apply({category:filters.category===category?'':category});show(false)}}>{category[0]+category.slice(1).toLocaleLowerCase('es').replace(/ups$/,'UPS')}</button>)}</div>
   {filters.category&&<label>Subcategoría <select value={filters.type} onChange={e=>apply({type:e.target.value})}><option value="">Todas</option>{choices.find(c=>c.key==='type')?.values.map(t=><option key={t}>{t}</option>)}</select></label>}
   {!!all.needs.length&&<><h2>Por necesidad</h2><div>{all.needs.filter(need=>!filters.category||index.some(p=>p.category===filters.category&&p.needs.includes(need))).map(need=>
    <button key={need} aria-pressed={filters.need===need} onClick={()=>{apply({need:filters.need===need?'':need});show(false)}}>{need}</button>)}</div></>}
  </section>}
  <section id="filtros" hidden={!expanded}>{expanded&&<div className={styles.filters}>
   {choices.map(({key,values})=>values.length>0&&!(key==='type'&&filters.category)&&<label key={key}>{labels[key]}
    <select value={filters[key]} onChange={e=>apply({[key]:e.target.value})}><option value="">Todos</option>
     {values.map(v=><option key={v} value={v}>{siteNames[v]||v}</option>)}</select></label>)}
   {all.pen&&<label>Moneda<select value={filters.currency} onChange={e=>apply({currency:e.target.value,min:null,max:null})}><option>USD</option><option>PEN</option></select></label>}
   {index.some(p=>p.price_usd!==null||p.price_pen!==null)&&<>
    <label>Orden<select value={filters.order} onChange={e=>apply({order:e.target.value})}><option value="">Código</option><option value="asc">Menor precio</option><option value="desc">Mayor precio</option></select></label>
    {(['min','max'] as const).map(k=><label key={k}>{labels[k]} ({filters.currency})<input type="number" min="0" step="0.01" value={filters[k]??''} onChange={e=>apply({[k]:e.target.value===''?null:Math.max(0,Number(e.target.value))},true)}/></label>)}
   </>}
  </div>}</section>
  {!!active.length&&<div className={styles.chips}>{active.map(k=><button key={k} onClick={()=>apply({[k]:empty[k]})}>{labels[k]} · {siteNames[String(filters[k])]||filters[k]} ×</button>)}<button onClick={clear}>Limpiar todo</button></div>}
  <div id="resultados" className={styles.toolbar}><p role="status">{count} {count===1?'equipo':'equipos'} · Precios con IGV</p><CompareLink locale={locale} query={query} className={styles.textLink}/></div>
  <div className={styles.grid}>{products.map((p,i)=>{
    const url=root+'/'+p.code+suffix
    const name=productName(p)
    return <article key={p.code} id={p.code} className={styles.card}>
     <Link prefetch={false} href={url} className={styles.cardLink}>
      <div className={styles.photo}>{p.image_path?<Image src={productImage(p.image_path)!} alt={name+' '+p.model} width={290} height={190} loading={i===0?'eager':'lazy'} fetchPriority={i===0?'high':'auto'} unoptimized/>:<span>Imagen pendiente</span>}</div>
      <div className={styles.cardBody}><span className={styles.cardCode}>{p.brand} · {p.code}</span><h2>{name}</h2>
       <p>{[...p.resolutions,...p.tags,...p.technology].slice(0,3).join(' · ')}</p><small>Modelo {p.model}</small></div>
      <div className={styles.cardPrice}><strong>{p.price_usd===null?'Consultar precio':priceText(p.price_usd,'USD')}</strong><small>{p.price_pen===null?'S/ consultar':priceText(p.price_pen,'PEN')}</small></div>
      <span className={styles.view}>Ver producto</span>
     </Link>
     <div className={styles.cardTools}><Link prefetch={false} href={url+'#cotizar'}>Cotizar</Link><CompareButton code={p.code}/></div>
    </article>
  })}</div>
  {!count&&<section className={styles.specDescription}><h2>{index.length?'No encontramos equipos con estos filtros.':'Todavía no hay equipos publicados.'}</h2>
   {index.length>0&&<button className={styles.button} onClick={clear}>Ver todos los equipos</button>} <Link prefetch={false} href={root+'/contacto'}>Consultar a un asesor →</Link></section>}
  {pages>1&&<nav className={styles.pagination} aria-label="Páginas del catálogo">
   {page>1&&pageButton(page-1,'← Anterior')}<span>Página {page} de {pages}</span>
   {page<pages&&pageButton(page+1,'Siguiente →')}</nav>}
 </main>
}
