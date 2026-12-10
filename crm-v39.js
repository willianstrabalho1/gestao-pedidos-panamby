/* Panamby CRM V39 - Complementos sem alterações nos dados comerciais.
 * Busca, ficha 360, comparativos, alertas, preferências de visual e diagnóstico.
 */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const prefKey="panamby_crm_view_v39";
const safeText=v=>String(v==null?"":v);
const folded=v=>safeText(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const money=v=>Number(v||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const isoMonth=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
const isoDate=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const dateBR=v=>{if(!v)return "—";const d=new Date(safeText(v).slice(0,10)+"T12:00:00");return Number.isNaN(+d)?"—":d.toLocaleDateString("pt-BR")};
const storeData=()=>typeof db!=="undefined"&&db?db:null;
const isReady=()=>!!window.CRMCloud?.role;
const node=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=safeText(txt);return n};
const clear=x=>{if(x)x.replaceChildren()};
function prefsRead(){
 try{const data=JSON.parse(localStorage.getItem(prefKey)||"{}");return {
  collapse:data.collapse===true,compact:data.compact===true,
  theme:data.theme==="dark"?"dark":"light",
  logo:Number.isFinite(+data.logo)?Math.max(0,Math.min(35,+data.logo)):14
 }}catch(_){return {collapse:false,compact:false,theme:"light",logo:14}}
}
let prefs=prefsRead(), searchTimer, lastAudit=[], searchMatches=new Map();
const shell=[
'<div class="v39-welcome"><small>CENTRAL INTELIGENTE • PANAMBY</small><h3>Informações e ações em um só lugar</h3>',
'<p>Ferramentas de consulta que utilizam os dados já autorizados do CRM. Nenhum cadastro será alterado aqui.</p></div>',
'<div class="v39-grid">',
'<article class="v39-panel wide"><header><h3>🔎 Pesquisa geral</h3></header>',
'<p class="v39-description">Encontre clientes, negociações e atividades por nome, código, CNPJ, representante ou assunto.</p>',
'<label for="v39-search" class="v39-field">Pesquisar no CRM</label>',
'<input class="v39-input v39-search" id="v39-search" type="search" autocomplete="off" placeholder="Digite pelo menos 2 caracteres">',
'<div id="v39-search-results" class="v39-results" aria-live="polite"></div></article>',
'<article class="v39-panel"><header><h3>🔔 Central de avisos</h3><span id="v39-notice-count"></span></header>',
'<p class="v39-description">Follow-ups pendentes e vencidos. Avisos somente enquanto o CRM estiver aberto.</p>',
'<div id="v39-notice-stats" class="v39-stat-grid"></div><div class="v39-list" id="v39-notice-list"></div></article>',
'<article class="v39-panel"><header><h3>☁️ Conexão e salvamento</h3></header>',
'<div id="v39-cloud-status" class="v39-status" role="status"><span class="v39-dot"></span><span>Verificando sessão...</span></div>',
'<p class="v39-description">O indicador mostra o último aviso de sincronização. Ele não substitui a confirmação do servidor.</p>',
'<div class="v39-actions"><button type="button" class="v39-action" id="v39-refresh-cloud">Atualizar do Supabase</button></div></article>',
'<article class="v39-panel wide"><header><h3>📊 Comparativo de desempenho</h3></header>',
'<p class="v39-description">Comparação entre o mês atual e o anterior, a partir das vendas carregadas no CRM.</p>',
'<div id="v39-report-kpis" class="v39-stat-grid"></div><div class="v39-report-scroll" id="v39-report-rows"></div></article>',
'<article class="v39-panel"><header><h3>🎨 Aparência do CRM</h3></header>',
'<p class="v39-description">Preferências salvas somente neste navegador. Não modificam outros usuários.</p>',
'<div class="v39-inline">',
'<label class="v39-field">Tema<select id="v39-theme" class="v39-input"><option value="light">Claro (padrão)</option><option value="dark">Escuro</option></select></label>',
'<label class="v39-field">Espaçamento<select id="v39-density" class="v39-input"><option value="normal">Confortável</option><option value="compact">Compacto</option></select></label>',
'<label class="v39-field">Intensidade da logo (<span id="v39-logo-value">14%</span>)<input id="v39-logo" type="range" min="0" max="35" step="1"></label>',
'</div><div class="v39-actions"><button type="button" id="v39-reset-pref" class="v39-action">Restaurar aparência</button></div></article>',
'<article class="v39-panel" id="v39-audit-panel" hidden>',
'<header><h3>🕘 Auditoria de alterações</h3><button type="button" id="v39-load-audit" class="v39-action">Consultar</button></header>',
'<p class="v39-description">Disponível ao Administrador após aplicar a migração de auditoria no Supabase.</p>',
'<div class="v39-list" id="v39-audit-results" aria-live="polite"></div></article>',
'</div>',
'<div id="v39-client-dialog" class="v39-dialog" hidden role="dialog" aria-modal="true" aria-labelledby="v39-dialog-title">',
'<div class="v39-dialog-card"><div class="v39-dialog-top"><h3 id="v39-dialog-title">Cliente 360°</h3>',
'<button type="button" id="v39-close-dialog" aria-label="Fechar ficha">×</button></div><div id="v39-dialog-content"></div></div></div>'
].join("");
function applyPrefs(){
 document.body.classList.toggle("crm-sidebar-collapsed",prefs.collapse);
 document.body.classList.toggle("crm-compact",prefs.compact);
 document.body.classList.toggle("crm-theme-dark",prefs.theme==="dark");
 document.documentElement.style.setProperty("--crm-overlay",String(1-prefs.logo/100));
 const menu=$("crm-menu-toggle");
 if(menu){menu.setAttribute("aria-expanded",String(!prefs.collapse));menu.setAttribute("aria-label",prefs.collapse?"Expandir menu":"Recolher menu");
  const span=menu.querySelector("span");if(span)span.textContent=prefs.collapse?"Expandir menu":"Recolher menu";}
 if($("v39-theme"))$("v39-theme").value=prefs.theme;
 if($("v39-density"))$("v39-density").value=prefs.compact?"compact":"normal";
 if($("v39-logo"))$("v39-logo").value=prefs.logo;
 if($("v39-logo-value"))$("v39-logo-value").textContent=prefs.logo+"%";
}
function savePrefs(){try{localStorage.setItem(prefKey,JSON.stringify(prefs))}catch(_){/* navegadores bloqueados não impedem navegação */}applyPrefs()}
function showState(id,message){const el=$(id);if(!el)return;clear(el);el.appendChild(node("p","v39-note",message))}
function visit(tab,client){const nav=document.querySelector('.nav[data-tab="'+tab+'"]');if(nav)nav.click();
 if(client&&tab==="followups"&&$("followClienteBusca")){$("followClienteBusca").value=client.razao||client.codigo||"";
  $("followClienteBusca").dispatchEvent(new Event("input",{bubbles:true}))}
 if(client&&tab==="pipeline"&&$("pipeBusca")){$("pipeBusca").value=client.razao||client.codigo||"";
  $("pipeBusca").dispatchEvent(new Event("input",{bubbles:true}))}
}
function search(){
 const data=storeData(),result=$("v39-search-results");if(!result)return;clear(result);searchMatches=new Map();
 if(!isReady()||!data){showState("v39-search-results","Entre com sua conta para pesquisar.");return}
 const q=folded($("v39-search").value.trim());if(q.length<2){showState("v39-search-results","Digite pelo menos 2 caracteres.");return}
 const clients=(data.clientes||[]), matching=clients.filter(c=>folded([c.codigo,c.razao,c.cnpj,c.cidade,c.uf,c.representante,c.tel1,c.tel2].join(" ")).includes(q)).slice(0,18);
 const matchIds=new Set(matching.map(c=>String(c.id)));
 let keyIndex=0;
 function addItem(type,heading,sub,c){
  const key="v39-"+(++keyIndex),button=node("button","v39-result");
  button.type="button";button.dataset.matchKey=key;
  const wrap=node("div");wrap.appendChild(node("strong","",heading));wrap.appendChild(node("span","",sub));
  button.appendChild(wrap);button.appendChild(node("span","",type));result.appendChild(button);
  searchMatches.set(key,{type,client:c});
 }
 matching.forEach(c=>addItem("Cliente",c.codigo+" — "+c.razao,[c.cidade,c.uf,c.representante].filter(Boolean).join(" • "),c));
 const byId=new Map(clients.map(c=>[String(c.id),c]));
 (data.pipelineStages||[]).filter(s=>folded([s.stage,s.statusNegociacao,s.observacaoNegociacao,s.ordemCompra].join(" ")).includes(q)||
   matchIds.has(String(s.clienteId))).filter(s=>s.stage&&s.stage!=="Contato").slice(0,8).forEach(s=>{
   const c=byId.get(String(s.clienteId));if(c)addItem("Negociação",c.razao||c.codigo,s.stage||"Pipeline",c)
 });
 (data.followups||[]).filter(f=>folded([f.texto,f.tipo,f.resultado].join(" ")).includes(q)||
   matchIds.has(String(f.clienteId))).slice(0,8).forEach(f=>{
    const c=byId.get(String(f.clienteId));if(c)addItem("Atividade",c.razao||c.codigo,
      (f.tipo||"Follow-up")+" • "+dateBR(f.data),c)
   });
 if(!searchMatches.size)showState("v39-search-results","Nenhum resultado encontrado.");
}
function openClient(id){
 const data=storeData();if(!data||!isReady())return;
 const c=(data.clientes||[]).find(x=>String(x.id)===String(id));if(!c)return;
 const dialog=$("v39-client-dialog"),content=$("v39-dialog-content");clear(content);
 $("v39-dialog-title").textContent=(c.codigo?c.codigo+" — ":"")+safeText(c.razao||"Cliente");
 function section(title){const box=node("section","v39-dialog-section");box.appendChild(node("h4","",title));content.appendChild(box);return box}
 function p(box,text){box.appendChild(node("p","",text))}
 const b=section("Cadastro");
 p(b,"CNPJ: "+(c.cnpj||"Não informado"));
 p(b,"Cidade/UF: "+[c.cidade,c.uf].filter(Boolean).join("/")+" • Representante: "+(c.representante||"Não informado"));
 p(b,"Telefones: "+[c.tel1,c.tel2].filter(Boolean).join(" / "));
 const sales=(data.vendas||[]).filter(v=>String(v.clienteId||"")===String(c.id)||
   (c.codigo&&String(v.codigoCliente||"")===String(c.codigo)))
 .sort((x,y)=>safeText(y.data).localeCompare(safeText(x.data)));
 const bought=section("Compras registradas ("+sales.length+")");
 if(!sales.length)p(bought,"Nenhuma venda vinculada ao cliente nesta base.");
 sales.slice(0,8).forEach(v=>p(bought,dateBR(v.data)+" • "+money(v.valorSemImpostos??v.valorLiquido??0)));
 const stages=(data.pipelineStages||[]).filter(v=>String(v.clienteId)===String(c.id));
 const deals=section("Pipeline");
 if(!stages.length)p(deals,"Nenhuma etapa específica registrada.");
 stages.forEach(v=>p(deals,(v.stage||"Contato")+(v.valorNegociado?" • Negociado: "+money(v.valorNegociado):"")+
  (v.statusNegociacao?" • "+v.statusNegociacao:"")));
 const fs=(data.followups||[]).filter(f=>String(f.clienteId)===String(c.id)).sort((x,y)=>safeText(y.data).localeCompare(safeText(x.data)));
 const fbox=section("Atendimentos e retornos ("+fs.length+")");
 if(!fs.length)p(fbox,"Nenhum atendimento registrado.");
 fs.slice(0,8).forEach(f=>p(fbox,dateBR(f.data)+" • "+(f.tipo||"Atividade")+" • "+(f.texto||"")+(f.done?" (Concluído)":"")));
 const actions=node("div","v39-actions");
 const open=node("button","v39-action primary","Abrir no Pipeline");open.type="button";open.addEventListener("click",()=>{dialog.hidden=true;visit("pipeline",c)});
 const follow=node("button","v39-action","Ver follow-ups");follow.type="button";follow.addEventListener("click",()=>{dialog.hidden=true;visit("followups",c)});
 actions.append(open,follow);content.appendChild(actions);
 dialog.hidden=false;$("v39-close-dialog").focus();
}
function notifications(){
 const data=storeData();if(!data||!isReady())return;
 const today=new Date();today.setHours(0,0,0,0);const now=+today;const week=now+7*86400000;
 const pending=(data.followups||[]).filter(f=>!f.done&&f.data&&/^\d{4}-\d{2}-\d{2}$/.test(f.data))
 .map(f=>({f,when:new Date(f.data+"T12:00:00").getTime()})).filter(x=>Number.isFinite(x.when));
 const overdue=pending.filter(x=>x.when<now),soon=pending.filter(x=>x.when>=now&&x.when<=week);
 const stats=$("v39-notice-stats");clear(stats);
 [["Vencidos",overdue.length],["Próximos 7 dias",soon.length],["Pendentes",pending.length]].forEach(([name,count])=>{
  const card=node("div","v39-stat");card.append(node("strong","",count),node("span","",name));stats.appendChild(card)
 });
 $("v39-notice-count").textContent=overdue.length?"🔴 "+overdue.length+" atrasados":"";
 const list=$("v39-notice-list");clear(list);
 const map=new Map((data.clientes||[]).map(c=>[String(c.id),c]));
 const rows=pending.slice().sort((a,b)=>a.when-b.when).slice(0,12);
 if(!rows.length){list.appendChild(node("p","v39-note","Nenhuma atividade pendente com data definida."));return}
 rows.forEach(({f,when})=>{
  const c=map.get(String(f.clienteId)),line=node("div","v39-list-item"),left=node("div");
  left.appendChild(node("b","",c?.razao||"Cliente"));
  left.appendChild(node("small","",dateBR(f.data)+" • "+(f.tipo||"Follow-up")+(when<now?" • Atrasado":"")));
  const btn=node("button","","Abrir");btn.type="button";btn.addEventListener("click",()=>visit("followups",c));
  line.append(left,btn);list.appendChild(line)
 });
}
function monthReports(){
 const data=storeData();if(!data||!isReady())return;
 const d=new Date(),current=isoMonth(d),prior=isoMonth(new Date(d.getFullYear(),d.getMonth()-1,1));
 const arr=(data.vendas||[]),thisMonth=arr.filter(v=>safeText(v.data).startsWith(current)),previous=arr.filter(v=>safeText(v.data).startsWith(prior));
 const total=items=>items.reduce((s,v)=>s+Number(v.valorSemImpostos||0),0),a=total(thisMonth),b=total(previous);
 const el=$("v39-report-kpis");clear(el);
 [[current,money(a)],[prior,money(b)],["Variação",b?((a-b)/b*100).toFixed(1)+"%":a?"Sem base anterior":"0%"]]
  .forEach(([k,v])=>{let n=node("div","v39-stat");n.append(node("strong","",v),node("span","",k));el.appendChild(n)});
 const map=new Map();
 for(const v of thisMonth){let key=v.representante||"Sem representante",row=map.get(key)||{rep:key,cur:0,old:0};
  row.cur+=Number(v.valorSemImpostos||0);map.set(key,row)}
 for(const v of previous){let key=v.representante||"Sem representante",row=map.get(key)||{rep:key,cur:0,old:0};
  row.old+=Number(v.valorSemImpostos||0);map.set(key,row)}
 const rows=[...map.values()].sort((x,y)=>y.cur-x.cur).slice(0,30),holder=$("v39-report-rows");clear(holder);
 if(!rows.length){holder.appendChild(node("p","v39-note","Sem vendas vinculadas a esses períodos."));return}
 const table=node("table","v39-report-table"),head=node("thead"),tr=node("tr");
 ["Representante","Mês atual","Mês anterior","Variação"].forEach(t=>tr.appendChild(node("th","",t)));head.appendChild(tr);table.appendChild(head);
 const tb=node("tbody");rows.forEach(r=>{const row=node("tr");
  [r.rep,money(r.cur),money(r.old),r.old?((r.cur-r.old)/r.old*100).toFixed(1)+"%":r.cur?"Novo":"—"].forEach(t=>row.appendChild(node("td","",t)));
  tb.appendChild(row)});table.appendChild(tb);holder.appendChild(table)
}
function syncState(){
 const container=$("v39-cloud-status");if(!container)return;
 const dot=container.querySelector(".v39-dot"),msg=container.querySelector("span:last-child");
 const source=$("crm-cloud-status"),notice=safeText(source?.textContent||"");
 if(!isReady()){dot.className="v39-dot warn";msg.textContent="Aguardando autenticação";return}
 if(navigator.onLine===false){dot.className="v39-dot bad";msg.textContent="Este navegador informa que está sem internet.";return}
 if(window.CRMCloud?.busy){dot.className="v39-dot warn";msg.textContent="Salvamento em andamento. Não feche a página.";return}
 if(/erro|falha|conflito|desconect|pendente|atualiza.cão dispon.vel|aguarde|interrompida|bloqueado/i.test(notice)){
  dot.className="v39-dot warn";msg.textContent=notice;return}
 if(/salvo|sincronizad/i.test(notice)){dot.className="v39-dot good";msg.textContent=notice;return}
 dot.className="v39-dot warn";msg.textContent=notice||"Aguardando confirmação do Supabase.";
}
async function audit(){
 const list=$("v39-audit-results");clear(list);
 if(window.CRMCloud?.role!=="administrador"){showState("v39-audit-results","Acesso restrito ao Administrador.");return}
 if(!window.CRMCloud.fetchAuditEvents){showState("v39-audit-results","Recurso indisponível na versão atual.");return}
 showState("v39-audit-results","Consultando eventos...");
 try{
  lastAudit=await window.CRMCloud.fetchAuditEvents(80);clear(list);
  if(!lastAudit.length){showState("v39-audit-results","Nenhuma alteração registrada desde a ativação da auditoria.");return}
  for(const row of lastAudit){
   const line=node("div","v39-list-item"),left=node("div");
   const action=({INSERT:"Inclusão",UPDATE:"Alteração",DELETE:"Exclusão"})[row.action]||row.action;
   left.appendChild(node("b","",(action||"Evento")+" • "+(row.kind||"Registro")));
   left.appendChild(node("small","",safeText(row.record_id)+" • "+new Date(row.occurred_at).toLocaleString("pt-BR")+
     " • ID usuário: "+safeText(row.actor_id||"não identificado").slice(0,8)));
   line.appendChild(left);list.appendChild(line);
  }
 }catch(e){
  showState("v39-audit-results","Auditoria ainda não disponível. Instale primeiro o SQL da etapa de auditoria no Supabase e confira as permissões. "+safeText(e.message||""))
 }
}
function refreshCentral(){
 const auditPanel=$("v39-audit-panel");if(auditPanel)auditPanel.hidden=window.CRMCloud?.role!=="administrador";
 syncState();
 if(!$("central")?.classList.contains("active"))return;
 notifications();monthReports();
 if($("v39-search")?.value.trim().length>1)search()
}
function init(){
 const root=$("crm-v39-root");if(!root||root.dataset.initialized)return;root.dataset.initialized="1";root.innerHTML=shell;
 document.querySelectorAll("aside .nav").forEach(nav=>{
  nav.dataset.v39Icon=nav.textContent.trim().split(/\s+/)[0];
  nav.setAttribute("title",nav.textContent.trim())
 });
 const toggle=$("crm-menu-toggle");if(toggle)toggle.addEventListener("click",()=>{prefs.collapse=!prefs.collapse;savePrefs()});
 $("v39-theme").addEventListener("change",e=>{prefs.theme=e.target.value==="dark"?"dark":"light";savePrefs()});
 $("v39-density").addEventListener("change",e=>{prefs.compact=e.target.value==="compact";savePrefs()});
 $("v39-logo").addEventListener("input",e=>{prefs.logo=Math.max(0,Math.min(35,Number(e.target.value)||0));savePrefs()});
 $("v39-reset-pref").addEventListener("click",()=>{prefs={collapse:false,compact:false,theme:"light",logo:14};savePrefs()});
 $("v39-search").addEventListener("input",()=>{clearTimeout(searchTimer);searchTimer=setTimeout(search,160)});
 $("v39-search-results").addEventListener("click",event=>{
  const btn=event.target.closest("[data-match-key]"),found=btn&&searchMatches.get(btn.dataset.matchKey);
  if(!found?.client)return;
  if(found.type==="Cliente")openClient(found.client.id);
  else visit(found.type==="Negociação"?"pipeline":"followups",found.client);
 });
 $("v39-refresh-cloud").addEventListener("click",()=>{
  const btn=$("crm-refresh-btn");if(!btn){alert("Primeiro, entre com sua conta do Panamby.");return}
  btn.click();setTimeout(syncState,1300)
 });
 $("v39-load-audit").addEventListener("click",audit);
 $("v39-close-dialog").addEventListener("click",()=>$("v39-client-dialog").hidden=true);
 $("v39-client-dialog").addEventListener("click",e=>{if(e.target===$("v39-client-dialog"))e.target.hidden=true});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("v39-client-dialog").hidden)$("v39-client-dialog").hidden=true});
 document.querySelector('.nav[data-tab="central"]')?.addEventListener("click",()=>setTimeout(refreshCentral,50));
 document.addEventListener("crm:data-updated",refreshCentral);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshCentral()});
 window.addEventListener("online",syncState);window.addEventListener("offline",syncState);
 applyPrefs();refreshCentral();setInterval(()=>{if(!document.hidden)syncState()},5000);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
