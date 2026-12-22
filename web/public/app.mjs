import {keys,labels,audit,diff,validate,collect,title} from './core.mjs'
const $=id=>document.getElementById(id)
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const demo={schema:1,groups:['Suporte','Financeiro','Vendas'].map(name=>({name})),automations:[{title:'Lembrete de pendência'},{title:'Encerrar após 4 dias'}],macros:['Boas-vindas','Prazo de entrega','Segunda via','Troca'].map(title=>({title})),ticket_fields:['Produto','Contrato','Canal','Plano','Região'].map(title=>({title})),triggers:['Faturamento','Cobrança','Priorizar VIP','Triagem VIP','Cadastro','Retenção'].map((title,i)=>({title,active:i!==5,position:i+1,conditions:{all:[{field:'current_tags',operator:'includes',value:['boleto','boleto','vip','vip','novo','saída'][i]}],any:[]},actions:[{field:'group_id',value:[2,2,1,3,1,3][i]}]}))}
const target=structuredClone(demo)
target.triggers[0].active=false
target.macros.pop()
target.groups.push({name:'Parcerias'})
let a=demo,b=target,left='Loja · Sandbox',right='Loja · Produção',page=0
function render(n=page){
 page=n
 document.querySelectorAll('nav button').forEach((el,i)=>{el.setAttribute('aria-current',i===page);el.onclick=()=>render(i)})
 $('mode').textContent=a===demo?'Demonstração':'Somente leitura'
 $('heading').textContent=['Visão geral','Auditoria de gatilhos','Comparar ambientes'][page]
 $('source').textContent=left+(page===2&&b?' → '+right:'')
 const view=$('view'),issues=audit(a)
 if(page===0){
  const colors=['#8cf0c8','#64bee1','#f8ce87','#c7bafb','#eef5f5']
  const total=keys.reduce((s,k)=>s+a[k].length,0)
  view.innerHTML='<div class="grid"><div><div class="panel hero">Configurações no inventário<div class="num">'+total+'</div><div class="bar">'+keys.map(k=>'<div></div>').join('')+'</div><p>'+a.triggers.filter(t=>t.active).length+' de '+a.triggers.length+' gatilhos ativos</p></div><div class="panel"><span class="tag warn">Auditoria</span><h2>'+issues.length+' '+(issues.length===1?'alerta':'alertas')+'</h2><p>'+issues.filter(x=>x.type==='Duplicidade').length+' de duplicidade · '+issues.filter(x=>x.type!=='Duplicidade').length+' de possível conflito</p><button class="plain" id="review">Ver análise →</button></div></div><div class="panel"><h2>Inventário</h2>'+keys.map((k,i)=>'<div class="line row"><span><i class="dot"></i>'+labels[k]+'</span><b>'+a[k].length+'</b></div>').join('')+'</div></div><button id="inspect">Explorar configurações</button>'
  view.querySelectorAll('.bar div').forEach((el,i)=>el.style.setProperty('--n',a[keys[i]].length))
  view.querySelectorAll('.dot').forEach((el,i)=>el.style.backgroundColor=colors[i])
  $('review').onclick=()=>render(1)
  $('inspect').onclick=()=>list(keys.flatMap(k=>a[k].map(x=>({name:title(x),type:labels[k],detail:x.active===false?'Inativo':x.active===true?'Ativo':''}))))
 }else if(page===1){
  view.innerHTML='<p>A análise agrupa gatilhos ativos com condições idênticas. Regras parcialmente sobrepostas podem passar despercebidas.</p>'+issues.map(g=>'<article><span class="tag warn">'+g.type+'</span><ul>'+g.items.map(t=>'<li>'+esc(t.title)+' · posição '+esc(t.position??'—')+'</li>').join('')+'</ul><p>'+esc(g.note)+'</p></article>').join('')+(issues.length?'':'<article>Nenhum alerta pelos critérios analisados.</article>')
 }else if(!b){
  view.innerHTML='<article><h2>Selecione o destino</h2><p>Importe o segundo inventário JSON para comparar com a origem atual.</p>'+file('dest','Importar destino')+'</article>'
  bindFile('dest',true)
 }else{
  const rows=diff(a,b),changed=rows.filter(x=>x.type!=='Igual')
  view.innerHTML='<h2>'+changed.length+' itens para revisar</h2><p>'+(rows.length-changed.length)+' iguais. Comparação por nome exato. IDs internos diferentes podem gerar alertas.</p>'
  list([...changed,...rows.filter(x=>x.type==='Igual')].map(x=>({...x,detail:[labels[x.key],...x.changes].join(' · ')})),true)
 }
}
function list(rows,compare=false){
 const v=$('view')
 v.innerHTML=(compare?v.innerHTML:'<button id="back">← Resumo</button>')+'<div class="stack"><input id="q" type="search" aria-label="Pesquisar" placeholder="Pesquisar pelo nome"><select id="filter" aria-label="Filtrar"><option value="">Todos</option>'+[...new Set(rows.map(x=>x.type))].map(t=>'<option>'+esc(t)+'</option>').join('')+'</select><div id="rows"></div><button id="more">Mostrar mais</button></div>'
 if(!compare)$('back').onclick=()=>render(0)
 function show(limit=40){
  const found=rows.filter(r=>(!$('filter').value||r.type===$('filter').value)&&r.name.toLowerCase().includes($('q').value.toLowerCase()))
  $('rows').innerHTML=found.slice(0,limit).map(r=>'<article><span class="tag">'+esc(r.type)+'</span><h3>'+esc(r.name)+'</h3><small>'+esc(r.detail)+'</small></article>').join('')||'Nenhum resultado.'
  $('more').hidden=found.length<=limit
  $('more').onclick=()=>show(limit+40)
 }
 $('q').oninput=$('filter').onchange=()=>show()
 show()
}
function modal(name,html){
 $('title').textContent=name
 $('body').innerHTML='<div class="stack">'+html+'</div>'
 $('modal').showModal()
}
$('close').onclick=()=>$('modal').close()
const file=(id,text)=>'<label class="file">'+text+'<input type="file" accept=".json,application/json" id="'+id+'"></label>'
function bindFile(id,destination){
 $(id).onchange=async e=>{
  const f=e.target.files[0]
  if(!f)return
  try{
   if(f.size>25000000)throw Error('Limite de 25 MB por arquivo.')
   const data=validate(JSON.parse(await f.text()))
   if(destination){b=data;right=f.name}
   else{a=data;left=f.name;b=null}
   $('msg').textContent=''
   render(destination?2:0)
  }catch(err){$('msg').textContent=err instanceof SyntaxError?'JSON inválido.':err.message}
  $('modal').close()
 }
}
$('manage').onclick=()=>{
 modal('Ambientes','<p>Origem atual · '+esc(left)+'</p>'+file('src','Importar origem JSON')+(a===demo?'':file('dest','Importar destino JSON'))+'<button id="save">Salvar inventário da origem</button><small>O JSON pode conter dados sensíveis. Guarde-o em local privado. Para comparar duas contas, salve o destino, conecte a origem e importe o arquivo do destino.</small><button id="clear">Limpar e voltar à demonstração</button>')
 bindFile('src',false)
 if(a!==demo)bindFile('dest',true)
 $('clear').onclick=()=>location.replace('/')
 $('save').onclick=()=>{
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(a)],{type:'application/json'}))
  link.download='inventario-'+(a===demo?'demo-':'')+Date.now()+'.json'
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 }
}
const redirect_uri=location.origin+'/'
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
const random=()=>encode(crypto.getRandomValues(new Uint8Array(48)))
$('open').onclick=()=>{
 modal('Conectar Zendesk','<p>Use um cliente OAuth público com escopo <b>read</b> e a URL de redirecionamento abaixo.</p><code>'+esc(redirect_uri)+'</code><button id="copy">Copiar URL de retorno</button><label>Subdomínio<input id="tenant" placeholder="minhaempresa" autocapitalize="none"></label><label>Identificador público do cliente<input id="client" placeholder="toolkit_web" autocapitalize="none"></label><small>Não insira senha, token ou segredo. A autorização passa pela Vercel. O inventário é lido pelo navegador. Salve a análise atual antes de sair.</small><p id="err" role="alert"></p><button class="primary" id="go">Autorizar leitura no Zendesk</button>')
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(redirect_uri);$('copy').textContent='URL copiada'}catch{$('err').textContent='Selecione e copie a URL acima.'}}
 $('go').onclick=async()=>{
  const tenant=$('tenant').value.trim().toLowerCase(),client=$('client').value.trim()
  if(!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(tenant)||!client)return $('err').textContent='Confira o subdomínio e o identificador.'
  try{
   const verifier=random(),state=random()
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))
   sessionStorage.setItem('grant',JSON.stringify({tenant,client,verifier,state,time:Date.now()}))
   location.assign('https://'+tenant+'.zendesk.com/oauth/authorizations/new?'+new URLSearchParams({client_id:client,scope:'read',response_type:'code',redirect_uri,state,code_challenge:encode(new Uint8Array(digest)),code_challenge_method:'S256'}))
  }catch{$('err').textContent='Permita armazenamento temporário no navegador e tente novamente.'}
 }
}
async function start(){
 const params=new URLSearchParams(location.search)
 if(!params.has('code')&&!params.has('error'))return render()
 history.replaceState(null,'','/')
 $('mode').textContent='Autorização'
 try{
  const grant=JSON.parse(sessionStorage.getItem('grant'))
  sessionStorage.removeItem('grant')
  if(!grant||grant.state!==params.get('state')||Date.now()-grant.time>600000||params.has('error')||!params.get('code'))throw Error('Autorização cancelada ou expirada.')
  const {tenant,client,verifier}=grant
  $('msg').textContent='Validando autorização…'
  const r=await fetch('/api/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tenant,client,verifier,code:params.get('code')})})
  if(!r.ok)throw Error('Falha na autorização. Confira o cliente público, o escopo e a URL de retorno.')
  const {token}=await r.json(),data={schema:1,captured:new Date().toISOString()}
  for(const key of keys){
   $('msg').textContent='Lendo '+labels[key].toLowerCase()+'…'
   data[key]=await collect('https://'+tenant+'.zendesk.com',key,token)
  }
  a=validate(data);left=tenant+'.zendesk.com';b=null
  $('msg').textContent=''
 }catch(e){$('msg').textContent=(e instanceof TypeError?'Falha de conexão com o Zendesk.':e.message)+' Exibindo demonstração.'}
 render()
}
start()
