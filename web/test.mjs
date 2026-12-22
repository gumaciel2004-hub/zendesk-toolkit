import test from 'node:test'
import assert from 'node:assert/strict'
import {audit,diff,validate,collect,keys} from './public/core.mjs'
import exchange from './api/token.js'
const sample=()=>({schema:1,groups:[],macros:[],automations:[],ticket_fields:[],triggers:['A','B'].map(title=>({title,active:true,conditions:{all:[{field:'foo'},{field:'bar'}],any:[]},actions:[{field:'group_id',value:1}]}))})
test('condition order and duplicates',()=>{
 const d=sample();d.triggers[1].conditions.all.reverse()
 assert.equal(audit(validate(d))[0].type,'Duplicidade')
 assert.ok(diff(sample(),d).every(r=>r.type==='Igual'))
})
test('different groups, inactive and distinct conditions',()=>{
 const d=sample(),t=d.triggers[0];t.actions[0].value=2
 assert.equal(audit(d)[0].type,'Possível conflito')
 t.active=false;assert.equal(audit(d).length,0)
 t.active=true;t.conditions.any.push({field:'status'})
 assert.equal(audit(d).length,0)
})
test('changes, ambiguity and missing items',()=>{
 const d=sample();d.triggers.pop();d.triggers[0].active=false
 assert.deepEqual(diff(sample(),d).map(r=>r.type),['Alterado','Só na origem'])
 d.triggers.push(d.triggers[0]);assert.equal(diff(d,sample())[0].type,'Ambíguo')
 assert.throws(()=>validate({schema:1}))
})
test('cursor validation',async t=>{
 const host='https://demo.zendesk.com'
 let next='https://other.zendesk.com/api/v2/groups.json',calls=0
 t.mock.method(globalThis,'fetch',async()=>Response.json({groups:[{id:++calls}],meta:{has_more:calls<2},links:{next}}))
 await assert.rejects(collect(host,'groups','example'));assert.equal(calls,1)
 calls=0;next=host+'/api/v2/groups.json?cursor=b'
 assert.equal((await collect(host,'groups','example')).length,2)
})
test('public client exchange and scope checks',async t=>{
 const req={method:'POST',headers:{host:'app.example',origin:'https://app.example','content-type':'application/json'},body:{client:'client',tenant:'demo',verifier:'a'.repeat(64),code:'example'}}
 const res={status(n){this.n=n;return this},setHeader(){},json(x){this.payload=x},end(){}}
 let scope='read'
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.equal(url,'https://demo.zendesk.com/oauth/tokens')
  assert.equal(JSON.parse(opts.body).redirect_uri,'https://app.example/')
  return Response.json({access_token:'mock',refresh_token:'hidden',scope})
 })
 await exchange(req,res);assert.deepEqual(res.payload,{token:'mock'})
 scope='read write';await exchange(req,res);assert.equal(res.n,403)
 req.body.tenant='demo.test';await exchange(req,res);assert.equal(res.n,400)
})
