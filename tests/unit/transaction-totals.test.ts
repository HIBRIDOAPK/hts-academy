import { describe, expect, it } from 'vitest'
import { formatTransactionAmount, transactionTotalsByCurrency } from '@/lib/payments/transaction-totals'

describe('transaction totals by currency', () => {
  it('separates original currencies, deducts refunds and keeps unknown currency separate', () => {
    const rows = [
      { status: 'successful', amount: 100, refunded_amount: 25, currency: 'pen' },
      { status: 'successful', amount: 8, refunded_amount: 0, currency: 'PEN' },
      { status: 'successful', amount: 12, refunded_amount: 2, currency: 'usd' },
      { status: 'successful', amount: 7, refunded_amount: 0, currency: null },
      { status: 'pending', amount: 30, refunded_amount: 0, currency: 'pen' },
    ]
    expect(transactionTotalsByCurrency(rows, 'successful')).toEqual([[null, 7], ['PEN', 83], ['USD', 10]])
    expect(transactionTotalsByCurrency(rows, 'pending')).toEqual([['PEN', 30]])
    expect(formatTransactionAmount(10, 'usd', 'es-PE')).toContain('10')
    expect(formatTransactionAmount(7, null, 'es-PE')).toContain('—')
  })
})
