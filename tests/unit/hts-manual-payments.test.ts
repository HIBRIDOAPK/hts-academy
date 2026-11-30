import { describe,it,expect } from 'vitest'
import { htsRevenueByCurrency, parseHtsPaymentForm, HTS_MANUAL_KINDS } from '@/lib/hts/manual-payments'
import { blankPresetAccount } from '@/lib/payments/manual-payment-accounts'
function form(){
 const f=new FormData()
 for(const k of HTS_MANUAL_KINDS){for(const key of ['identifier','holder','note','bank'])f.set(k+'_'+key,'')}
 f.set('instructions','Presentar comprobante')
 f.set('confirm','yes')
 return f
}
describe('HTS private manual payments',()=>{
 it('preserves other accounts, validates Peruvian methods, and requires confirmation',()=>{
  const f=form(); f.set('yape_identifier','900000000')
  const other={...blankPresetAccount('cash'),note:'Local fixture'}
  const result=parseHtsPaymentForm(f,[other])
  expect(result?.accounts.map(a=>a.kind)).toEqual(['cash','yape'])
  f.set('plin_identifier','123');expect(parseHtsPaymentForm(f,[other])).toBeNull()
  f.set('plin_identifier','');f.delete('confirm');expect(parseHtsPaymentForm(f,[])).toBeNull()
 })
 it('rejects incomplete transfer details',()=>{
  const f=form(); f.set('bank_transfer_identifier','123456');expect(parseHtsPaymentForm(f,[])).toBeNull()
  f.set('bank_transfer_bank','Test bank');expect(parseHtsPaymentForm(f,[])?.accounts[0].kind).toBe('bank_transfer')
 })
 it('does not combine currencies or silently assign missing currency',()=>{
  expect(htsRevenueByCurrency([{currency:'pen',amount:100,refunded_amount:5},{currency:'PEN',amount:25},{currency:'USD',amount:10},{currency:null,amount:50}])).toEqual({totals:[{currency:'PEN',total:120},{currency:'USD',total:10}],unidentified:1})
 })
})
