// Cache public verification keys only. Never accept an issuer or key URL from an assertion.
type Key = JsonWebKey & {kid:string}
let cached: {issuer:string; until:number; keys:Key[]}|undefined
const decode=(s:string)=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const parse=(s:string)=>JSON.parse(new TextDecoder().decode(decode(s)))

export async function accessGranted(req:Request, issuer:string, audience:string){
  const raw=req.headers.get('Cf-Access-Jwt-Assertion')
  if(!raw || raw.length>16384 || !audience || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer))return false
  try{
    const pieces=raw.split('.')
    if(pieces.length!==3)return false
    const [header,claims,signature]=pieces, {alg,kid}=parse(header), p=parse(claims)
    const now=Date.now()/1000
    if(alg!=='RS256'||typeof kid!=='string'||!kid||p.iss!==issuer||p.type!=='app'||
      !Array.isArray(p.aud)||!p.aud.includes(audience)||!Number.isFinite(p.exp)||p.exp<=now||
      (p.nbf!==undefined&&(!Number.isFinite(p.nbf)||p.nbf>now)))return false
    if(!cached||cached.issuer!==issuer||cached.until<=now){
      const response=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'manual',signal:AbortSignal.timeout(3000)})
      if(!response.ok)return false
      const {keys}=await response.json() as {keys:Key[]}
      if(!Array.isArray(keys))return false
      cached={issuer,keys,until:now+300}
    }
    const key=cached.keys.find(k=>k.kid===kid&&k.kty==='RSA')
    if(!key)return false
    const publicKey=await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
    return crypto.subtle.verify('RSASSA-PKCS1-v1_5',publicKey,decode(signature),new TextEncoder().encode(header+'.'+claims))
  }catch{return false}
}
