// Only exchange a single-use public-client PKCE grant. Never log the payload.
module.exports=async function(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const origin='https://'+req.headers.host
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return res.status(403).end()
 const {tenant,client,code,verifier}=req.body||{}
 if(![tenant,client,code,verifier].every(v=>typeof v==='string'&&v.length>0&&v.length<=2048)||
 !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(tenant)||!/^[\w.~-]{43,128}$/.test(verifier))return res.status(400).end()
 try{
  const r=await fetch('https://'+tenant+'.zendesk.com/oauth/tokens',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
   headers:{'Content-Type':'application/json',Accept:'application/json'},
   body:JSON.stringify({grant_type:'authorization_code',client_id:client,code,code_verifier:verifier,scope:'read',redirect_uri:origin+'/'})
  })
  if(!r.ok)return res.status(401).end()
  const data=await r.json()
  if(typeof data.access_token!=='string'||!data.access_token||(data.scope??'read')!=='read')return res.status(403).end()
  return res.status(200).json({token:data.access_token})
 }catch{return res.status(502).end()}
}
