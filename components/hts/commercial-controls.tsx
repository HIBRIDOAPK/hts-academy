'use client'

import { useState } from 'react'
import Link from 'next/link'

export function ComparePicker({ code, locale }: { code: string; locale: string }) {
  const [selected, setSelected] = useState<string[]>([])
  const [ready, setReady] = useState(false)
  const current = selected.includes(code)
  function toggle() {
    const stored = ready ? selected : (sessionStorage.getItem('hts-compare') ?? '').split(',').filter(Boolean)
    const next = stored.includes(code) ? stored.filter(item => item !== code) : [...stored.slice(-2), code]
    sessionStorage.setItem('hts-compare', next.join(','))
    setSelected(next)
    setReady(true)
  }
  return <>
    <button type="button" onClick={toggle} aria-pressed={current}>
      {current ? 'Quitar del comparador' : 'Añadir al comparador'}
    </button>
    {ready && selected.length > 0 && <Link prefetch={false} href={`/${locale}/catalogo/comparar?equipos=${encodeURIComponent(selected.join(','))}`}>Ver selección ({selected.length})</Link>}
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
