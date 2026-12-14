// Entry for the anonymous, query-free HTS login asset only. Sessions, callbacks
// and return URLs always stay on the application router.
import { jwtClaims } from '../../lib/supabase/session-cookie'
import { createClient } from '../../lib/supabase/client'
import { rememberDevice } from '../../lib/hts/session-policy'
import { htsLoginTarget } from '../../lib/hts/login-target'
import { HTS_PREVIEW_TENANT } from '../../lib/themes/hts-preview'

const form = document.querySelector('form')!
const fieldset = form.querySelector('fieldset')!
const eye = form.querySelector<HTMLButtonElement>('button[type=button]')!
const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!
const email = form.querySelector<HTMLInputElement>('#email')!
const password = form.querySelector<HTMLInputElement>('#password')!
const remember = form.querySelector<HTMLInputElement>('[data-testid=login-remember]')!
const locale = document.documentElement.lang
const es = locale === 'es'
const label = es ? 'Iniciar sesión' : 'Sign in'
const status = document.createElement('p')
status.className = 'text-sm text-red-500'
status.setAttribute('role', 'alert')
submit.before(status)
let busy = false
function ready() {
  busy = fieldset.disabled = false
  form.setAttribute('aria-busy', 'false')
  submit.textContent = label
}
function reveal(enabled: boolean) {
  password.type = enabled ? 'text' : 'password'
  eye.setAttribute('aria-pressed', String(enabled))
  eye.setAttribute('aria-label', es ? (enabled ? 'Ocultar contraseña' : 'Mostrar contraseña') :
    (enabled ? 'Hide password' : 'Show password'))
}
eye.addEventListener('click', () => reveal(password.type === 'password'))
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    password.value = ''
    reveal(false)
    ready()
  }
})
form.addEventListener('submit', async event => {
  event.preventDefault()
  if (busy) return
  busy = fieldset.disabled = true
  form.setAttribute('aria-busy', 'true')
  submit.textContent = es ? 'Ingresando…' : 'Signing in…'
  status.textContent = ''
  try {
    const db = createClient()
    if (/(?:^|;\s*)sb-[^=]+-auth-token(?:\.\d+)?=/.test(document.cookie)) {
      await db.auth.signOut({ scope: 'local' })
    }
    rememberDevice(remember.checked)
    const { data, error } = await db.auth.signInWithPassword({email: email.value.trim(), password: password.value})
    if (error || !data.session) throw new Error('login')
    password.value = ''
    // A routing hint only. Every dashboard independently checks the active role.
    const claims = jwtClaims(data.session.access_token)
    let role = claims?.tenant_id === HTS_PREVIEW_TENANT.id ? claims.tenant_role : null
    if (role !== 'student' && role !== 'teacher' && role !== 'admin') {
      const { data: member } = await db.from('tenant_users').select('role')
        .eq('user_id', data.user.id).eq('tenant_id', HTS_PREVIEW_TENANT.id).eq('status','active').maybeSingle()
      role = member?.role
    }
    location.replace(htsLoginTarget(null, role, locale))
  } catch {
    rememberDevice(false)
    status.textContent = es ? 'No se pudo iniciar sesión. Revisa el correo y la contraseña e inténtalo de nuevo.' :
      'Sign-in failed. Check your email and password and try again.'
    ready()
  }
})
ready()
