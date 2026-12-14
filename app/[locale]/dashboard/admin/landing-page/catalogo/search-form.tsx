'use client'

import Form from 'next/form'
import Link from 'next/link'
import { useEffect, useState } from 'react'

export function SearchForm({ href, q }: { href: string; q: string }) {
  const [state, setState] = useState<'idle' | 'search' | 'clear' | 'slow'>('idle')
  const busy = state === 'search' || state === 'clear'
  // The server keys this form to the results. Release the button if the
  // transition stalls, so a temporary network failure never blocks a retry.
  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => setState('slow'), 8000)
    return () => clearTimeout(timer)
  }, [busy])

  return <Form action={href} prefetch={false} className="flex flex-wrap items-end gap-2"
    onSubmit={event => {
      if (busy) return event.preventDefault()
      const input = event.currentTarget.elements.namedItem('q') as HTMLInputElement
      if (input.value.trim().replace(/[%_\\]/g, ' ').trim() !== q) setState('search')
    }}>
    <label className="min-w-0 grow">Marca, modelo, categoría o característica
      <input className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" name="q" defaultValue={q} maxLength={100} type="search" />
    </label>
    <button disabled={busy} className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-70">
      {state === 'search' ? 'Buscando…' : 'Buscar'}
    </button>
    {q && <Link prefetch={false} href={href} onNavigate={() => setState('clear')}>
      {state === 'clear' ? 'Limpiando…' : 'Limpiar'}
    </Link>}
    <span role="status" className={state === 'slow' ? 'w-full text-sm' : 'sr-only'}>
      {busy && 'Actualizando equipos…'}
      {state === 'slow' && 'La lista está tardando en actualizarse. Puedes volver a intentarlo.'}
    </span>
  </Form>
}
