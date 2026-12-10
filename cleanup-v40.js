/* Panamby V40: interface de limpeza segura. Não executa nada automaticamente. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const kinds = Object.freeze({
    vendas:["vendas"],
    apuracao:["apuracaoLinhas","apuracaoMetas"],
    followups:["followups"],
    pipelineStages:["pipelineStages"],
    clientes:["clientes"]
  });
  let preview=null,validated=false,backupGenerated=false,processing=false;
  function cloud(){return window.CRMCloud}
  function message(text,error=false){
    const area=$("cleanup-feedback");if(!area)return;
    area.textContent=text||"";
    area.dataset.error=String(error);
  }
  function canProceed(){
    return !!preview && !preview.blocked && preview.count>0 && validated &&
      $("cleanup-backup-verified").checked &&
      $("cleanup-phrase").value.trim()===preview.confirmation &&
      !cloud()?.busy && !cloud()?.hasPendingChanges;
  }
  function update(){
    const btn=$("cleanup-execute");
    if(btn)btn.disabled=processing||!canProceed();
  }
  function clearPreview(){
    preview=null;validated=false;backupGenerated=false;
    $("cleanup-backup-verified").checked=false;
    $("cleanup-backup-verified").disabled=true;
    $("cleanup-backup-file").value="";
    $("cleanup-backup-file").disabled=true;
    $("cleanup-phrase").value="";
    $("cleanup-phrase").disabled=true;
    $("cleanup-backup").disabled=true;
    $("cleanup-preview-result").textContent="Selecione uma categoria e faça a consulta antes de continuar.";
    message("");update();
  }
  function setWorking(working){
    processing=working;
    ["cleanup-category","cleanup-preview","cleanup-close","cleanup-cancel","cleanup-backup","cleanup-backup-file"].forEach(id=>{
      const el=$(id);if(!el)return;
      if(id==="cleanup-backup" || id==="cleanup-backup-file")el.disabled=working||!preview||!!preview.blocked||preview.count===0||
        (id==="cleanup-backup-file"&&!backupGenerated);
      else el.disabled=working;
    });
    update();
  }
  function categoryCount(state,category){
    return kinds[category].reduce((total,kind)=>total+(Array.isArray(state?.[kind])?state[kind].length:0),0);
  }
  async function open(){
    if(cloud()?.role!=="administrador"){
      alert("Somente Administradores podem acessar a limpeza segura.");return;
    }
    try{await cloud().requireAdmin()}
    catch(e){alert(e.message||"Não foi possível confirmar a permissão de Administrador.");return}
    const panel=$("crm-cleanup-overlay");
    if(!panel)return;
    clearPreview();$("cleanup-category").value="";
    panel.hidden=false;panel.setAttribute("aria-hidden","false");
    $("cleanup-category").focus();
  }
  function close(){
    if(processing)return;
    const panel=$("crm-cleanup-overlay");if(panel){panel.hidden=true;panel.setAttribute("aria-hidden","true")}
    clearPreview();
  }
  async function fetchPreview(){
    if(processing)return;
    const category=$("cleanup-category").value;
    if(!kinds[category])return message("Selecione uma categoria antes de consultar.",true);
    clearPreview();setWorking(true);
    $("cleanup-preview-result").textContent="Consultando o Supabase e atualizando os dados da tela...";
    try{
      if(cloud()?.hasPendingChanges)throw new Error("Há alterações pendentes de sincronização. Resolva-as antes de continuar.");
      const p=await cloud().previewAdminCleanup(category);
      if(!p || p.category!==category || !Number.isSafeInteger(Number(p.count))||
          !/^[a-f0-9]{32}$/i.test(String(p.signature||"")))throw new Error("Resposta inválida do Supabase.");
      preview={
        category, count:Number(p.count), signature:p.signature, blocked:p.blocked===true,
        linked_count:Number(p.linked_count||0), confirmation:String(p.confirmation||"")
      };
      if(preview.confirmation!=="EXCLUIR "+category+" "+preview.count)throw new Error("Frase de confirmação inesperada.");
      const localCount=categoryCount((typeof db!=="undefined" ? db : null),category);
      if(localCount!==preview.count)throw new Error("A lista local não corresponde ao Supabase. Atualize os dados e consulte novamente.");
      const result=$("cleanup-preview-result");
      if(preview.blocked){
        result.textContent="Operação bloqueada: "+preview.count.toLocaleString("pt-BR")+
          " registros nesta categoria, mas existem "+preview.linked_count.toLocaleString("pt-BR")+
          " registros relacionados. Resolva os vínculos antes de qualquer exclusão.";
      }else if(preview.count===0){
        result.textContent="Nenhum registro encontrado nesta categoria. Nada pode ser apagado.";
      }else{
        result.textContent="Prévia confirmada pelo Supabase: "+preview.count.toLocaleString("pt-BR")+
          " registros. Esta operação afetará TODA A EQUIPE. Frase exigida: "+preview.confirmation;
        $("cleanup-phrase").placeholder=preview.confirmation;
        $("cleanup-phrase").disabled=false;
      }
    }catch(e){
      preview=null;
      $("cleanup-preview-result").textContent="Não foi possível consultar a limpeza: "+
        String(e.message||e)+". Nenhum registro foi excluído.";
      message("Se a integração V40 ainda não foi instalada no Supabase, o botão permanecerá bloqueado.",true);
    }finally{setWorking(false)}
  }
  async function generateBackup(){
    if(processing||!preview||preview.blocked||!preview.count)return;
    if(cloud()?.hasPendingChanges)return message("Existem alterações pendentes. Faça a sincronização antes do backup.",true);
    try{
      await cloud().requireAdmin();
      if(typeof backupDados!=="function")throw new Error("Função de backup indisponível.");
      await backupDados();
      backupGenerated=true;
      $("cleanup-backup-file").disabled=false;
      message("Agora selecione o JSON que acabou de baixar para verificar a integridade básica do arquivo. A confirmação não é automática.");
    }catch(e){message("Falha ao gerar backup: "+(e.message||e),true)}
  }
  async function validateBackup(){
    validated=false;$("cleanup-backup-verified").disabled=true;
    $("cleanup-backup-verified").checked=false;update();
    if(!preview||!backupGenerated)return message("Gere um backup novo antes de validar o arquivo.",true);
    const file=$("cleanup-backup-file").files[0];if(!file)return;
    if(file.size>75*1024*1024)return message("Arquivo muito grande para esta verificação. Solicite revisão do backup.",true);
    try{
      const payload=JSON.parse(await file.text()),snapshot=payload?.dados||payload;
      if(!payload.data || Math.abs(Date.now()-new Date(payload.data).getTime())>20*60*1000){
        throw new Error("O backup não foi gerado nesta sessão de conferência (limite de 20 minutos).");
      }
      for(const key of ["clientes","vendas","followups","apuracaoLinhas","apuracaoMetas","pipelineStages"]){
        if(!Array.isArray(snapshot?.[key]))throw new Error("O arquivo não contém a lista "+key+".");
        const live=(typeof db!=="undefined"&&db&&Array.isArray(db[key]))?db[key]:[];
        if(snapshot[key].length!==live.length)throw new Error("Quantidade de "+key+" diferente da base carregada.");
        if(JSON.stringify(snapshot[key])!==JSON.stringify(live))throw new Error("O conteúdo de "+key+" é diferente do que está carregado. Gere um novo backup.");
      }
      if(categoryCount(snapshot,preview.category)!==preview.count)throw new Error("Os totais não batem com a prévia do Supabase.");
      if(cloud()?.hasPendingChanges)throw new Error("Há alterações pendentes; refaça o procedimento.");
      validated=true;$("cleanup-backup-verified").disabled=false;
      message("Arquivo JSON conferido quanto à estrutura e às quantidades. Confirme somente se o guardou em local seguro. Isso não equivale a testar uma restauração.");
    }catch(e){message("Backup não validado: "+(e.message||e),true)}
    update();
  }
  async function execute(){
    if(!canProceed())return message("Prévia, backup, confirmação e sincronização devem estar válidos.",true);
    const requested={...preview};
    if(!confirm("ÚLTIMA CONFIRMAÇÃO: excluir "+requested.count.toLocaleString("pt-BR")+
        " registros de "+requested.category+" no Supabase? TODOS os funcionários serão afetados. Esta operação não será desfeita automaticamente."))return;
    setWorking(true);
    try{
      const result=await cloud().executeAdminCleanup(requested.category,requested.count,
        requested.signature,requested.confirmation);
      message("Operação concluída pelo servidor: "+Number(result?.deleted||0).toLocaleString("pt-BR")+
        " registros. Faça uma conferência antes de novas operações.");
      $("cleanup-preview-result").textContent="A limpeza foi processada. Os dados foram recarregados.";
      preview=null;validated=false;backupGenerated=false;
      $("cleanup-backup-verified").checked=false;
      $("cleanup-backup-verified").disabled=true;
      $("cleanup-phrase").value="";
      $("cleanup-phrase").disabled=true;
    }catch(e){
      preview=null;validated=false;backupGenerated=false;
      message("A exclusão NÃO foi confirmada. Não repita a ação sem conferir os registros no Supabase. Detalhe: "+
        (e.message||e),true);
      $("cleanup-preview-result").textContent="Estado da limpeza incerto ou rejeitado. Faça uma nova consulta antes de qualquer ação.";
      $("cleanup-phrase").value="";
      $("cleanup-phrase").disabled=true;
    }finally{setWorking(false)}
  }
  function init(){
    if(!$("crm-cleanup-overlay"))return;
    $("cleanup-category").addEventListener("change",clearPreview);
    $("cleanup-preview").addEventListener("click",fetchPreview);
    $("cleanup-backup").addEventListener("click",generateBackup);
    $("cleanup-backup-file").addEventListener("change",validateBackup);
    $("cleanup-backup-verified").addEventListener("change",update);
    $("cleanup-phrase").addEventListener("input",update);
    $("cleanup-close").addEventListener("click",close);
    $("cleanup-cancel").addEventListener("click",close);
    $("cleanup-execute").addEventListener("click",execute);
    $("crm-cleanup-overlay").addEventListener("click",e=>{
      if(e.target===$("crm-cleanup-overlay"))close();
    });
    document.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&!$("crm-cleanup-overlay").hidden)close();
    });
    clearPreview();
  }
  window.openSafeCleanup=open;
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
