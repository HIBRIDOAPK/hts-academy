'use client'

import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { lazy, Suspense, type ReactNode } from 'react'

type Locale = 'es' | 'en'
type ProviderProps = { children: ReactNode }

function localeProvider(locale: Locale, load: () => Promise<{ default: AbstractIntlMessages }>) {
  return lazy(async () => {
    const { default: messages } = await load()
    return {
      default: function HtsLocaleMessages({ children }: ProviderProps) {
        return (
          <NextIntlClientProvider locale={locale} timeZone="America/Lima" messages={messages}>
            {children}
          </NextIntlClientProvider>
        )
      },
    }
  })
}

// Translation catalogs are public build assets. Each locale can be reused from
// the browser cache without serializing the catalog into private RSC responses.
const SpanishProvider = localeProvider('es', () => import('@/messages/es.json'))
const EnglishProvider = localeProvider('en', () => import('@/messages/en.json'))

export function HtsLocaleProvider({ locale, children }: ProviderProps & { locale: Locale }) {
  const Provider = locale === 'es' ? SpanishProvider : EnglishProvider
  return <Suspense fallback={null}><Provider>{children}</Provider></Suspense>
}
