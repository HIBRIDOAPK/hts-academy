'use client'

import { useSyncExternalStore, useState } from 'react'
import Link from 'next/link'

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

function compareHref(locale: string, selected: string[], query: string) {
  const params = new URLSearchParams(query)
  if (selected.length) params.set('equipos', selected.join(','))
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
  function toggle() {
    update(current ? selected.filter(item => item !== code) : [...selected.slice(-2), code])
  }
  return <>
    <button type="button" onClick={toggle} aria-pressed={current}>
      {current ? 'Quitar del comparador' : 'Añadir al comparador'}
    </button>
    {selected.length > 0 && <Link prefetch={false} href={compareHref(locale, selected, query)}>Ver selección ({selected.length})</Link>}
  </>
}

export function ShareProduct() {
  const [message, setMessage] = useState('')
  return <>
    <button type="button" onClick={async () => {
      const url = location.href
      try {
        if (navigator.share) await navigator.share({ url })
        else { await navigator.clipboard.writeText(url); setMessage('Enlace copiado') }
      } catch { if (!navigator.share) setMessage('Copia la dirección de esta página') }
    }}>Compartir ficha</button>
    {message && <span role="status">{message}</span>}
  </>
}
