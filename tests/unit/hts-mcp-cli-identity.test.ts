import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, it, expect } from 'vitest'
import { resolveMcpCliIdentity } from '@/lib/hts/mcp-cli-identity'
const A='00000000-0000-0000-0000-000000000001'
const B='00000000-0000-0000-0000-000000000002'
const token='a'.repeat(64)
type Row=Record<string, unknown>
const fixture={id:7,user_id:'u',token_hash:createHash('sha256').update(token).digest('hex'),is_active:true,expires_at:null}
function db(tokens:Row[], members:Row[], fail='') {
  return {from(table:string){
    const filters:[string,unknown][]=[]
    const q={select:()=>q,eq:(k:string,v:unknown)=>{filters.push([k,v]);return q},
      maybeSingle:async()=>({data:fail===table?null:(table==='mcp_api_tokens'?tokens:members).find(r=>filters.every(([k,v])=>r[k]===v))??null,error:fail===table?{message:'unavailable'}:null})}
    return q
  }} as unknown as SupabaseClient
}
const member=(tenant_id:string,role:string,status='active')=>({tenant_id,role,status,user_id:'u'})
describe('HTS MCP CLI identity',()=>{
  it('uses the role from the requested institution, not another institution',async()=>{
    const d=db([fixture],[member(A,'admin'),member(B,'teacher')])
    expect(await resolveMcpCliIdentity(d,token,B)).toEqual({userId:'u',userRole:'teacher',tokenId:7})
  })
  it('rejects membership in another institution',async()=>expect(await resolveMcpCliIdentity(db([fixture],[member(A,'admin')]),token,B)).toBeNull())
  it('rejects inactive staff or student membership',async()=>{
    for(const m of [member(A,'teacher','removed'),member(A,'admin','banned'),member(A,'student')]){
      expect(await resolveMcpCliIdentity(db([fixture],[m]),token,A)).toBeNull()
    }
  })
  it('rejects invalid, expired or revoked tokens',async()=>{
    for(const t of [{...fixture,is_active:false},{...fixture,expires_at:'2020-01-01T00:00:00Z'},{...fixture,token_hash:'wrong'}]){
      expect(await resolveMcpCliIdentity(db([t],[member(A,'admin')]),token,A)).toBeNull()
    }
  })
  it('requires an explicit valid tenant and token',async()=>{
    const d=db([fixture],[member(A,'admin')])
    expect(await resolveMcpCliIdentity(d,token,null)).toBeNull()
    expect(await resolveMcpCliIdentity(d,'wrong',A)).toBeNull()
    expect(await resolveMcpCliIdentity(d,token,'bad-tenant')).toBeNull()
  })
  it('fails closed on lookup errors',async()=>{
    for(const table of ['mcp_api_tokens','tenant_users']) expect(await resolveMcpCliIdentity(db([fixture],[member(A,'admin')],table),token,A)).toBeNull()
  })
})
