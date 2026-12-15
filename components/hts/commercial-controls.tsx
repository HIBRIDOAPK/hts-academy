'use client'

import { useSyncExternalStore, useState } from 'react'
import Link from 'next/link'
import { catalogOrigin } from '@/lib/hts/commercial-catalog'

const selectionEvent = 'hts-compare'
let fallback: string | undefined
function readSelection() {
  if (fallback !== undefined) return fallback
  try { return sessionStorage.getItem(selectionEvent) ?? '' } catch { return '' }
}
function subscribe(listener: () => void) {
  window.addEventListener(selectionEvent, listener)
  return () => window.removeEventListener(selectionEvent, listener)
}
function useSelection() {
  const value = useSyncExternalStore(subscribe, readSelection, () => '')
  const selected = value.split(',').filter(code => /^[A-Z0-9][A-Z0-9-]{0,39}$/.test(code)).slice(-3)
  function update(next: string[]) {
    const data = next.join(',')
    try {
      sessionStorage.setItem(selectionEvent, data)
      fallback = undefined
    } catch { fallback = data }
    window.dispatchEvent(new Event(selectionEvent))
  }
  return { selected, update }
}

function compareHref(locale: string, selected: string[], query: string, from?: string) {
  const params = new URLSearchParams(query)
  if (selected.length) params.set('equipos', selected.join(','))
  if (from) params.set('desde', from)
  return `/${locale}/catalogo/comparar` + (params.size ? '?' + params : '')
}

type Props = { locale: string; query: string }

export function CompareLink({ locale, query, className }: Props & { className: string }) {
  const { selected } = useSelection()
  return <Link prefetch={false} className={className} href={compareHref(locale, selected, query)}>
    Comparar equipos{selected.length > 0 && ' (' + selected.length + ')'}
  </Link>
}

export function ComparePicker({ code, locale, query }: Props & { code: string }) {
  const { selected, update } = useSelection()
  const current = selected.includes(code)
  const full = !current && selected.length >= 3
  function toggle() {
    update(current ? selected.filter(item => item !== code) : [...selected, code])
  }
  return <>
    <button type="button" onClick={toggle} aria-pressed={current} disabled={full}>
      {current ? 'Quitar del comparador' : 'Añadir al comparador'}
    </button>
    {full && <span>Quita un equipo para añadir otro. Puedes comparar hasta tres.</span>}
    {selected.length > 0 && <Link prefetch={false} href={compareHref(locale, selected, query, code)}>Ver selección ({selected.length})</Link>}
  </>
}

export function ShareProduct() {
  const [message, setMessage] = useState('')
  return <>
    <button type="button" onClick={async () => {
      const url = location.origin + location.pathname
      try {
        if (navigator.share) await navigator.share({ url })
        else { await navigator.clipboard.writeText(url); setMessage('Enlace copiado') }
      } catch { if (!navigator.share) setMessage('Copia la dirección de esta página') }
    }}>Compartir ficha</button>
    {message && <span role="status">{message}</span>}
  </>
}


export function CompareButton({code}:{code:string}){
  const {selected,update}=useSelection()
  const current=selected.includes(code)
  return <button type="button" aria-pressed={current} disabled={!current&&selected.length>=3}
    title={!current&&selected.length>=3?'Quita un equipo para cambiar la selección':undefined}
    onClick={()=>update(current?selected.filter(c=>c!==code):[...selected,code])}>
    {current?'✓ Quitar':'Comparar'}
  </button>
}

export type QuoteItem={code:string;brand:string;model:string;name:string}
export function Quote({items,locale}:{items:QuoteItem[];locale:string}){
  const [units,setUnits]=useState<Record<string,string>>({})
  // Stick to the current deployment. Never put a local lab URL or session data in a quote.
  const origin=catalogOrigin.startsWith('https://')?catalogOrigin:''
  const valid=items.every(p=>/^[1-9]\d{0,2}$/.test(units[p.code]??'1'))
  const text=encodeURIComponent('Hola, quisiera una cotización para\n'+items.map(p=>
    (units[p.code]??'1')+' × '+p.name+' · '+p.brand+' '+p.model+' ('+p.code+')'+(origin?'\n'+origin+'/'+locale+'/catalogo/'+p.code:'')).join('\n'))
  return <div className="hts-quote">
    {items.map(p=><label key={p.code}>Cantidad {items.length>1?p.code:''}
      <input type="number" min="1" max="999" inputMode="numeric" value={units[p.code]??'1'} onChange={e=>setUnits({...units,[p.code]:e.target.value})}/>
    </label>)}
    {valid?<>
      <a href={'https://wa.me/51972472781?text='+text} target="_blank" rel="noopener noreferrer">{items.length>1?'Cotizar selección':'Cotizar por WhatsApp'}</a>
      <a href={'https://wa.me/51921628359?text='+text} target="_blank" rel="noopener noreferrer">Segundo contacto</a>
    </>:<span role="status">Indica una cantidad de 1 a 999.</span>}
  </div>
}
