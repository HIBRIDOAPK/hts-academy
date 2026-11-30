import type { SupabaseClient } from '@supabase/supabase-js'
import { blankPresetAccount, isManualPaymentAccountComplete, normalizeManualPaymentAccounts, MAX_ACCOUNTS } from '@/lib/payments/manual-payment-accounts'

export const HTS_MANUAL_KINDS = ['yape', 'plin', 'bank_transfer'] as const
export const HTS_PAYMENT_KEYS = ['currency', 'manual_payment_instructions', 'manual_payment_accounts', 'require_payment_approval'] as const

export async function readHtsPaymentSettings(db: SupabaseClient, tenantId: string) {
  const { data, error } = await db.from('tenant_settings')
    .select('setting_key,setting_value').eq('tenant_id',tenantId).in('setting_key',[...HTS_PAYMENT_KEYS])
  if (error) throw new Error('Unable to read payment configuration')
  const values = new Map((data ?? []).map(r => [r.setting_key, r.setting_value]))
  const rawCurrency = values.get('currency')?.value
  return {
    currency: typeof rawCurrency === 'string' && /^[A-Za-z]{3}$/.test(rawCurrency) ? rawCurrency.toUpperCase() : null,
    accounts: normalizeManualPaymentAccounts(values.get('manual_payment_accounts')),
    instructions: typeof values.get('manual_payment_instructions')?.value === 'string' ? String(values.get('manual_payment_instructions').value) : '',
    approval: values.get('require_payment_approval')?.enabled === true,
  }
}

export function parseHtsPaymentForm(form: FormData, existing: unknown) {
  const read = (key: string, max: number) => {
    const value = form.get(key)
    if (typeof value !== 'string' || value.trim().length > max) throw new Error('Invalid field')
    return value.trim()
  }
  try {
    const accounts = normalizeManualPaymentAccounts(existing).filter(a => !HTS_MANUAL_KINDS.some(k => k === a.kind))
    for (const kind of HTS_MANUAL_KINDS) {
      const identifier = read(kind + '_identifier', 120)
      const holder = read(kind + '_holder', 120)
      const bank = kind === 'bank_transfer' ? read(kind + '_bank', 120) : ''
      const note = read(kind + '_note', 500)
      if (!identifier && !holder && !bank && !note) continue
      if ((kind === 'yape' || kind === 'plin') && !/^\d{9}$/.test(identifier.replace(/\s/g,''))) return null
      const account = {...blankPresetAccount(kind), identifier:identifier || null,holder:holder || null,bank:bank || null,note:note || null}
      if (!isManualPaymentAccountComplete(account)) return null
      accounts.push(account)
    }
    if (accounts.length > MAX_ACCOUNTS) return null
    const instructions = read('instructions', 4000)
    if (form.get('confirm') !== 'yes') return null
    return {accounts:normalizeManualPaymentAccounts(accounts),instructions}
  } catch { return null }
}

/** Never sum money across currencies or assume an absent currency is USD. */
export function htsRevenueByCurrency(rows: {currency?: unknown; amount?: unknown; refunded_amount?: unknown}[]) {
  const sums = new Map<string,number>()
  let unidentified = 0
  for (const row of rows) {
    const code = typeof row.currency === 'string' ? row.currency.trim().toUpperCase() : ''
    const amount = Number(row.amount)
    const refunded = Number(row.refunded_amount ?? 0)
    if (!/^[A-Z]{3}$/.test(code) || row.amount == null || !Number.isFinite(amount) || !Number.isFinite(refunded)) {
      unidentified++
      continue
    }
    sums.set(code,(sums.get(code) ?? 0) + Math.max(0,amount-refunded))
  }
  return {totals:[...sums].sort(([a],[b])=>a.localeCompare(b)).map(([currency,total])=>({currency,total:Math.round(total*100)/100})),unidentified}
}
