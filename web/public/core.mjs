export const labels={triggers:'Gatilhos',automations:'Automações',macros:'Macros',groups:'Grupos',ticket_fields:'Campos de ticket'}
export const keys=Object.keys(labels)
export const title=x=>x.title||x.name
export function validate(d){
 if(d?.schema!==1 || !keys.every(k=>Array.isArray(d[k]) && d[k].every(x=>x && typeof title(x)==='string' && title(x).trim()))) throw Error('Use um inventário completo do Toolkit, com os cinco recursos.')
 for(const t of d.triggers){
  if(typeof t.active!=='boolean'||![t.conditions?.all,t.conditions?.any,t.actions].every(a=>Array.isArray(a)&&a.every(x=>typeof x?.field==='string'))) throw Error('Gatilho incompleto no inventário.')
 }
 return d
}
const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
const conditions=t=>stable(['all','any'].map(k=>t.conditions[k].map(stable).sort()))
function buckets(items,fn){
 const m=new Map()
 for(const item of items){
  const k=fn(item)
  if(!m.has(k))m.set(k,[])
  m.get(k).push(item)
 }
 return m
}
const fields={group_id:'Grupo',assignee_id:'Responsável',priority:'Prioridade',status:'Status',custom_status_id:'Status personalizado',ticket_form_id:'Formulário',brand_id:'Marca',type:'Tipo'}
export function audit(data){
 const out=[]
 for(const list of buckets(data.triggers.filter(t=>t.active),conditions).values()){
  if(list.length<2)continue
  for(const group of buckets(list,t=>stable(t.actions)).values()){
   if(group.length>1)out.push({type:'Duplicidade',items:group,note:'Condições e ações idênticas. Confira a ordem e as dependências antes de consolidar.'})
  }
  const assignments=new Map()
  for(const t of list)for(const a of t.actions){
   if(!Object.hasOwn(fields,a.field)&&!/^custom_fields_\d+$/.test(a.field))continue
   if(!assignments.has(a.field))assignments.set(a.field,new Map())
   assignments.get(a.field).set(t,stable(a.value))
  }
  for(const [field,m] of assignments)if(new Set(m.values()).size>1)
   out.push({type:'Possível conflito',items:[...m.keys()],note:(fields[field]||field)+' recebe valores diferentes com as mesmas condições. Simule o ticket e confira a ordem de execução.'})
 }
 return out
}
function comparable(k,x){
 if(k==='triggers')return {active:x.active,position:x.position,conditions:conditions(x),actions:x.actions}
 return Object.fromEntries(Object.entries(x).filter(([key])=>!['id','url','created_at','updated_at'].includes(key)))
}
export function diff(a,b){
 const rows=[]
 for(const key of keys){
  const [l,r]=[a,b].map(d=>buckets(d[key],title))
  for(const name of new Set([...l.keys(),...r.keys()])){
   const x=l.get(name)||[],y=r.get(name)||[]
   let type=x.length>1||y.length>1?'Ambíguo':!x.length?'Só no destino':!y.length?'Só na origem':'Igual'
   let changes=[]
   if(type==='Igual'){
    const [p,q]=[x[0],y[0]].map(z=>comparable(key,z))
    changes=[...new Set([...Object.keys(p),...Object.keys(q)])].filter(k=>stable(p[k])!==stable(q[k]))
    if(changes.length)type='Alterado'
   }
   rows.push({key,name,type,changes})
  }
 }
 return rows
}
export async function collect(host,key,token){
 const path='/api/v2/'+key,seen=new Set(),ids=new Set(),rows=[]
 let url=host+path+'.json?page%5Bsize%5D=100'
 while(true){
  const u=new URL(url)
  if(u.origin!==host||u.username||u.password||![path,path+'.json'].includes(u.pathname)||seen.has(u.href))throw Error('Paginação inválida.')
  seen.add(u.href)
  const r=await fetch(u,{headers:{Authorization:'Bearer '+token},redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(30000)})
  if(!r.ok)throw Error(labels[key]+' · HTTP '+r.status+(r.status===429?' — aguarde e tente novamente.':''))
  const p=await r.json()
  if(!Array.isArray(p[key]))throw Error('Resposta incompleta.')
  for(const x of p[key]){
   if(!Number.isSafeInteger(x.id)||ids.has(x.id))throw Error('ID inválido ou repetido.')
   ids.add(x.id);rows.push(x)
  }
  if(p.meta?.has_more===false||(!p.meta&&p.next_page===null))return rows
  url=p.links?.next||p.next_page
  if(!url)throw Error('Paginação incompleta.')
 }
}
