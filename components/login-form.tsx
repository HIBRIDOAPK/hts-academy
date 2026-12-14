'use client'

import { googleAuthEnabled } from '@/lib/auth/social-providers'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import { rememberDevice } from '@/lib/hts/session-policy'
import { htsLoginTarget } from '@/lib/hts/login-target'
import { useRef, useState, useSyncExternalStore } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
  InputGroupButton,
} from '@/components/ui/input-group'
import { getSafeNextPath } from '@/lib/auth/safe-next-path'
import { jwtClaims } from '@/lib/supabase/session-cookie'
import { useAnalytics } from '@/lib/analytics/client'
import { ANALYTICS_EVENTS } from '@/lib/analytics/events'
import { toAuthFailureCode } from '@/lib/analytics/auth-failure-codes'

const subscribeToHydration = () => () => {}
const browserReady = () => true
const serverReady = () => false

interface LoginFormProps extends React.ComponentPropsWithoutRef<'div'> {
  tenantId?: string
  privateTenantId?: string
  allowSignup?: boolean
}

export function LoginForm({ className, tenantId, privateTenantId, allowSignup = true, ...props }: LoginFormProps) {
  const t = useTranslations('auth.login')
  const locale = useLocale()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isSocialLoading, setIsSocialLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(false)
  const pending = useRef(false)
  // The static HTS login can paint before its handlers arrive on slow networks.
  const hydrated = useSyncExternalStore(subscribeToHydration, browserReady, serverReady)
  const preparing = Boolean(privateTenantId) && !hydrated
  const spanish = locale === 'es'
  const router = useRouter()
  const analytics = useAnalytics()
  const searchParams = useSearchParams()
  const requestedNext = searchParams.get('next') ?? searchParams.get('redirectTo')
  const nextPath = getSafeNextPath(requestedNext, '')

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (pending.current || isSocialLoading) return
    pending.current = true
    const supabase = createClient()
    setIsLoading(true)
    setError(null)

    try {
      // Clear any stale session before login. When a user lands on /login with
      // expired cookies, the Supabase client's auto-refresh ticker may already be
      // retrying with the old refresh token. Signing out locally clears the cached
      // tokens and stops the loop, giving signInWithPassword a clean slate.
      if (!privateTenantId || /(?:^|;\s*)sb-[^=]+-auth-token(?:\.\d+)?=/.test(document.cookie)) {
        await supabase.auth.signOut({ scope: 'local' })
      }
      if (privateTenantId) rememberDevice(remember)

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (error) throw error
      let session = data.session

      // Update preferred tenant if provided
      if (tenantId) {
        await supabase.auth.updateUser({
          data: { preferred_tenant_id: tenantId }
        })
        // Refresh session to get updated JWT claims
        const { data: refreshed } = await supabase.auth.refreshSession()
        session = refreshed.session ?? session
      }

      const claims = session?.access_token ? jwtClaims(session.access_token) : null
      const hintedRole = allowSignup ? claims?.user_role : claims?.tenant_role ?? claims?.user_role
      let privateRole = privateTenantId && claims?.tenant_id === privateTenantId ? claims.tenant_role : null
      if (privateTenantId && session?.user.id
        && privateRole !== 'student' && privateRole !== 'teacher' && privateRole !== 'admin') {
        // The signed-in browser may read its own membership under RLS. The
        // dashboard still validates the session, active membership and role.
        const { data: membership } = await supabase.from('tenant_users')
          .select('role')
          .eq('user_id', session.user.id)
          .eq('tenant_id', privateTenantId)
          .eq('status', 'active')
          .maybeSingle()
        privateRole = membership?.role
      }
      const role = privateRole ?? hintedRole
      const userRole = role === 'teacher' || role === 'admin' ? role : 'student'

      // The session is already in hand here, so this is the cheapest place in
      // the app to bind the anonymous visitor to a profile. Name/email follow a
      // moment later from <AnalyticsUserBinder>, which also keeps the binding
      // alive across hard navigations.
      if (session?.user?.id) analytics.identify(session.user.id, { role: userRole })

      analytics.track(ANALYTICS_EVENTS.LOGIN_SUCCEEDED, {
        method: 'password',
        role: userRole,
        had_next_path: Boolean(nextPath),
      })

      // Return to where the user came from (e.g. the OAuth consent page) —
      // relative paths only, so the param can't redirect off-site.
      if (privateTenantId) {
        const target = htsLoginTarget(nextPath, privateRole, locale)
        if (privateRole === 'admin' || target === '/' + locale + '/dashboard') {
          window.location.assign(target)
        } else {
          router.replace(target)
        }
      } else {
        router.push(nextPath || `/${locale}/dashboard/${userRole}`)
      }
    } catch (error: unknown) {
      if (privateTenantId) rememberDevice(false)
      const message = privateTenantId
        ? (spanish ? 'No se pudo iniciar sesión. Revisa el correo y la contraseña e inténtalo de nuevo.' : 'Sign-in failed. Check your email and password and try again.')
        : error instanceof Error ? error.message : t('common.error')
      setError(message)
      // The CODE, never `message`. GoTrue strings can interpolate the submitted
      // address, and the no-such-user/wrong-password split is account
      // enumeration — both collapse to `invalid_credentials`.
      analytics.track(ANALYTICS_EVENTS.LOGIN_FAILED, {
        method: 'password',
        failure_reason: toAuthFailureCode(error),
      })
      pending.current = false
      setIsLoading(false)
    }
  }

  const handleGoogleLogin = async () => {
    const supabase = createClient()
    setIsSocialLoading(true)
    setError(null)

    try {
      await supabase.auth.signOut({ scope: 'local' })
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/api/auth/callback${nextPath ? `?next=${encodeURIComponent(nextPath)}` : ''}`,
        },
      })
      if (error) throw error
      // No success event here — OAuth leaves the page and settles at
      // /api/auth/callback, so the browser never gets to fire one. The
      // redirect back is a fresh page load.
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : t('common.error')
      setError(message)
      analytics.track(ANALYTICS_EVENTS.LOGIN_FAILED, {
        method: 'google',
        failure_reason: toAuthFailureCode(error),
      })
      setIsSocialLoading(false)
    }
  }

  return (
    <div className={cn('flex flex-col gap-6', className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl" data-testid="login-title">{t('title')}</CardTitle>
          <CardDescription>{t('description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} aria-busy={preparing || isLoading}>
            <fieldset disabled={preparing} className="min-w-0">
            <div className="flex flex-col gap-6">
              <div className="grid gap-2">
                <Label htmlFor="email">{t('email')}</Label>
                <Input
                  id="email"
                  data-testid="login-email"
                  autoComplete="username"
                  type="email"
                  placeholder="m@example.com"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center">
                  <Label htmlFor="password">{t('password')}</Label>
                  <Link
                    href={`/${locale}/auth/forgot-password`}
                    prefetch={privateTenantId ? false : undefined}
                    data-testid="login-forgot-password-link"
                    className="ml-auto inline-block text-sm underline-offset-4 hover:underline"
                  >
                    {t('forgotPassword')}
                  </Link>
                </div>
                <InputGroup>
                  <InputGroupInput
                    id="password"
                    autoComplete="current-password"
                    data-testid="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      onClick={() => setShowPassword(!showPassword)}
                      type="button"
                      aria-pressed={showPassword}
                      aria-label={showPassword ? (spanish ? 'Ocultar contraseña' : 'Hide password') : (spanish ? 'Mostrar contraseña' : 'Show password')}
                    >
                      {showPassword ? <EyeOff /> : <Eye />}
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
              </div>
              {privateTenantId && <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" data-testid="login-remember" className="mt-1" checked={remember}
                  onChange={event => setRemember(event.target.checked)} />
                {spanish ? 'Recordarme hasta 30 días en este dispositivo personal' : 'Remember me for up to 30 days on this personal device'}
              </label>}
              {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
              <Button type="submit" className="w-full" disabled={isLoading || isSocialLoading} data-testid="login-submit">
                {preparing ? (spanish ? 'Preparando acceso…' : 'Preparing sign in…') : isLoading ? t('submitting') : t('submit')}
              </Button>

              {googleAuthEnabled && (
              <>
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card px-2 text-muted-foreground">{t('orContinueWith')}</span>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={isLoading || isSocialLoading}
                onClick={handleGoogleLogin}
              >
                <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                    fill="#4285F4"
                  />
                  <path
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    fill="#34A853"
                  />
                  <path
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    fill="#EA4335"
                  />
                </svg>
                {isSocialLoading ? t('submitting') : t('continueWithGoogle')}
              </Button>
              </>
              )}
            </div>
            {allowSignup && (
              <div className="mt-4 text-center text-sm">
                {t('noAccount')}{' '}
                <Link
                  href={nextPath ? `/auth/sign-up?next=${encodeURIComponent(nextPath)}` : '/auth/sign-up'}
                  data-testid="login-signup-link"
                  className="underline underline-offset-4"
                >
                  {t('signup')}
                </Link>
              </div>
            )}
            </fieldset>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
