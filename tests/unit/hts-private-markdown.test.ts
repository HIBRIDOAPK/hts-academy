import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import PrivateMarkdown from '@/components/lesson/private-markdown'

describe('HTS private reader', () => {
  const render = (source: string) => renderToStaticMarkup(createElement(PrivateMarkdown, { source }))
  it('renders the body, not just the lesson heading', () => {
    const body = render('# Lección\n\nTexto **clave**\n\n|Prueba|\n|---|\n|Final|\n\n![Ejemplo](/demo.png) [Recurso](https://example.org)')
    for (const part of ['<h1>Lección', '<strong>clave', '<td>Final', 'src="/demo.png"', 'href="https://example.org"']) expect(body).toContain(part)
  })
  it('keeps expressions as text and excludes executable HTML and unsafe links', () => {
    const body = render('{1 + 2}\n\n<script>throw 1</script>\n\n[link](javascript:alert(1))\n\n<img src=x onerror=alert(2)>')
    expect(body).toContain('{1 + 2}')
    expect(body).not.toMatch(/<script|javascript:|onerror=/i)
  })
})
