import { netOfRefunds } from './payouts-owed'

export type CurrencyTransaction = {
  amount: number | null
  refunded_amount: number | null
  currency: string | null
  status: string | null
}

/** Never assume a currency for an existing row or combine different currencies. */
export function transactionTotalsByCurrency(rows: CurrencyTransaction[], status: 'successful' | 'pending') {
  const groups = new Map<string | null, number>()
  for (const row of rows) {
    if (row.status !== status) continue
    const code = row.currency?.trim().toUpperCase() || null
    const amount = Number(row.amount) || 0
    const value = status === 'successful' ? netOfRefunds(amount, Number(row.refunded_amount) || 0) : amount
    groups.set(code, (groups.get(code) ?? 0) + value)
  }
  return [...groups].sort(([a], [b]) => (a ?? '').localeCompare(b ?? ''))
}

export function formatTransactionAmount(amount: number, currency: string | null, locale: string): string {
  const code = currency?.trim().toUpperCase()
  if (code && /^[A-Z]{3}$/.test(code)) {
    try { return new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(amount) } catch { /* show raw code below */ }
  }
  return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)} ${code || '—'}`
}
