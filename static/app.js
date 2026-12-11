const screen=document.querySelector("#screen");
const nav=document.querySelector("#bottom-nav");
const toastNode=document.querySelector("#toast");
const materials=["Celulares","Computadores","Notebooks","Tablets","Carregadores","Pilhas e baterias","Cabos e acessórios","Outros eletrônicos"];
let token=localStorage.getItem("rr_token")||"",me=null,chosenDate="",calendarMonth=new Date();
const api=async(path,options={})=>{
  const headers={"Content-Type":"application/json",...(options.headers||{})};
  if(token)headers.Authorization=`Bearer ${token}`;
  const response=await fetch(path,{...options,headers});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.detail||"Não foi possível concluir a solicitação.");
  return data;
};
function toast(message){toastNode.textContent=message;toastNode.classList.add("show");setTimeout(()=>toastNode.classList.remove("show"),3200)}
function render(html,{withNav=true,green=false}={}){
  screen.className=`screen ${withNav?"":"no-nav"} ${green?"green-screen":""}`;
  screen.innerHTML=html;nav.classList.toggle("hidden",!withNav);
}
function img(name,cls,alt=""){return `<img class="logo-img ${cls||""}" src="/static/img/${name}.png" alt="${alt}" onerror="this.onerror=null;this.src='/static/img/${name}.svg'">`}
function mark(){return `${img("logo","","Logo Reboot Recycle")}<div class="brand-name">REBOOT RECYCLE</div>`}
function splash(){
  render(`<section class="splash">${mark()}<p>Dê um novo lar aos seus eletrônicos.</p><button class="primary" id="start">Iniciar</button></section>`,{withNav:false});
  document.querySelector("#start").onclick=login;
}
function login(){
  const eye=`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;
  render(`<section class="login-screen"><div class="login-headline">Marque uma coleta com apenas alguns toques.</div><div class="login-illustration" aria-hidden="true">${img("bin")}</div><form class="login-form" id="login-form"><input name="email" type="email" placeholder="E-mail" aria-label="E-mail" autocomplete="email" required><div class="pw-wrap"><input name="password" id="password" type="password" placeholder="Senha" aria-label="Senha" autocomplete="current-password" required><button type="button" class="pw-toggle" id="toggle-password" aria-label="Mostrar senha">${eye}</button></div><button class="primary">Entrar</button></form><a class="text-link" id="forgot">Esqueci a senha</a><a class="text-link" id="register">Cadastre-se</a></section>`,{withNav:false,green:true});
  document.querySelector("#toggle-password").onclick=()=>{const i=document.querySelector("#password");i.type=i.type==="password"?"text":"password"};
  document.querySelector("#login-form").onsubmit=async e=>{e.preventDefault();const body=Object.fromEntries(new FormData(e.target));try{const result=await api("/api/login",{method:"POST",body:JSON.stringify(body)});token=result.token;localStorage.setItem("rr_token",token);me=result.user;home()}catch(err){toast(err.message)}};
  document.querySelector("#register").onclick=register;
  document.querySelector("#forgot").onclick=recovery;
}
function field(label,name,type="text",placeholder=""){
  return `<div class="field"><label class="sr-only" for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" placeholder="${label}" required></div>`;
}
function register(){
  render(`<div class="top-green"></div><section class="panel auth-panel"><h1>CADASTRO</h1><form id="register-form">${field("Nome Completo","name","text","Nome completo")}${field("E-mail","email","email","E-mail")}${field("Telefone Celular","phone","tel","Telefone")}${field("CEP","cep","text","CEP")}${field("Endereço","address","text","Endereço completo")}${field("Senha","password","password","Mínimo de 8 caracteres")}<button class="primary">Confirmar</button></form><a class="text-link" id="back">Voltar para login</a></section>`,{withNav:false});
  document.querySelector("#register-form").onsubmit=async e=>{e.preventDefault();try{const result=await api("/api/register",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});toast(result.message);login()}catch(err){toast(err.message)}};
  document.querySelector("#back").onclick=login;
}
function recovery(){
  render(`<div class="top-green"></div><section class="panel auth-panel"><h1>REDEFINIR SENHA</h1><p><b>Preencha o campo abaixo para solicitar a recuperação de sua senha.</b></p><form id="recovery-form">${field("Seu E-mail de acesso","email","email","E-mail cadastrado")}<button class="primary">Enviar link de recuperação</button></form><p class="helper">Você receberá instruções no endereço informado, caso exista uma conta vinculada.</p><a class="text-link" id="back">Voltar para login</a></section>`,{withNav:false});
  document.querySelector("#recovery-form").onsubmit=async e=>{e.preventDefault();try{const result=await api("/api/password-recovery",{method:"POST",body:JSON.stringify({email:new FormData(e.target).get("email")})});if(result.development_token){const tokenInput=prompt("Ambiente de desenvolvimento: token de recuperação",result.development_token);if(tokenInput)resetPassword(tokenInput)}else toast(result.message)}catch(err){toast(err.message)}};
  document.querySelector("#back").onclick=login;
}
async function resetPassword(resetToken){
  const password=prompt("Digite sua nova senha (mínimo de 8 caracteres):");
  if(!password)return;
  try{const result=await api("/api/password-reset",{method:"POST",body:JSON.stringify({token:resetToken,password})});toast(result.message);login()}catch(err){toast(err.message)}
}
function topBar(title){return `<div class="top-green" aria-hidden="true"></div>`}
function home(){
  render(`${topBar()}<section class="panel"><div class="about" style="margin-bottom:6px">${img("logo","","Reboot Recycle")}</div><h2>Olá, ${escapeHtml((me?.name||"").split(" ")[0]||"")}</h2><p>Dê um destino correto aos seus resíduos eletrônicos. Agende sua coleta e acompanhe o andamento pelo aplicativo.</p><div class="info-card"><strong>♻ Descarte consciente</strong><p>O descarte correto ajuda a reduzir os impactos ambientais e permite o reaproveitamento de materiais.</p></div><button class="primary" id="new-schedule">Agendar coleta</button><button class="secondary" id="my-schedules">Meus agendamentos</button>${me?.role!=="citizen"?`<button class="secondary" id="management">Área da cooperativa / administração</button>`:""}</section>`);
  document.querySelector("#new-schedule").onclick=schedule;
  document.querySelector("#my-schedules").onclick=showHistory;
  document.querySelector("#management")?.addEventListener("click",management);
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function schedule(){
  chosenDate="";calendarMonth=new Date();calendarMonth.setDate(1);
  render(`${topBar("Agendamento")}<section class="panel"><h3>Quando será sua coleta?</h3><div class="calendar"><div class="calendar-head"><button class="month-button" id="previous">‹</button><strong id="month-name"></strong><button class="month-button" id="following">›</button></div><div class="calendar-grid" id="calendar-grid"></div></div><h3>Quais materiais serão coletados?</h3><div class="material-grid">${materials.map(m=>`<label class="material-option"><input type="checkbox" value="${m}">${m}</label>`).join("")}</div><h3>Quantidades de objetos?</h3><div id="quantities"><p class="helper">Selecione os materiais para informar as quantidades.</p></div><h3>Observações</h3><textarea id="notes" placeholder="Observações"></textarea><button class="primary" id="request">Solicitar coleta</button></section>`);
  await drawCalendar();
  document.querySelector("#previous").onclick=async()=>{calendarMonth.setMonth(calendarMonth.getMonth()-1);await drawCalendar()};
  document.querySelector("#following").onclick=async()=>{calendarMonth.setMonth(calendarMonth.getMonth()+1);await drawCalendar()};
  document.querySelectorAll(".material-option input").forEach(x=>x.onchange=drawQuantities);
  document.querySelector("#request").onclick=async()=>{
    const chosen=[...document.querySelectorAll(".material-option input:checked")].map(x=>x.value);
    const quantities={};document.querySelectorAll("[data-qty]").forEach(x=>quantities[x.dataset.qty]=Number(x.value));
    if(!chosenDate)return toast("Selecione uma data disponível no calendário.");
    if(!chosen.length)return toast("Selecione os materiais que serão coletados.");
    if(chosen.some(m=>!quantities[m]||quantities[m]<1))return toast("Informe a quantidade de cada material selecionado.");
    try{await api("/api/schedules",{method:"POST",body:JSON.stringify({pickup_date:chosenDate,materials:chosen,quantities,notes:document.querySelector("#notes").value})});confirmation()}catch(err){toast(err.message)}
  };
}
function drawQuantities(){
  const chosen=[...document.querySelectorAll(".material-option input:checked")].map(x=>x.value);
  document.querySelector("#quantities").innerHTML=chosen.length?chosen.map(m=>`<div class="quantity-row"><label>${m}</label><input type="number" min="1" max="999" step="1" data-qty="${m}" placeholder="Digite aqui" aria-label="Quantidade de ${m}"></div>`).join(""):`<p class="helper">Selecione os materiais para informar as quantidades.</p>`;
}
async function drawCalendar(){
  const y=calendarMonth.getFullYear(),m=calendarMonth.getMonth();
  document.querySelector("#month-name").textContent=new Intl.DateTimeFormat("pt-BR",{month:"long"}).format(calendarMonth)+" "+y;
  const grid=document.querySelector("#calendar-grid");
  const headers=["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
  grid.innerHTML=headers.map(x=>`<span>${x}</span>`).join("");
  const first=new Date(y,m,1),last=new Date(y,m+1,0);
  for(let i=0;i<first.getDay();i++)grid.innerHTML+="<span></span>";
  let available=[];
  try{available=(await api(`/api/available-dates?month=${y}-${String(m+1).padStart(2,"0")}`)).dates}catch(err){}
  for(let day=1;day<=last.getDate();day++){
    const value=`${y}-${String(m+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
    grid.innerHTML+=available.includes(value)?`<button class="available ${chosenDate===value?"selected":""}" data-date="${value}">${day}</button>`:`<span>${day}</span>`;
  }
  grid.querySelectorAll("[data-date]").forEach(b=>b.onclick=async()=>{chosenDate=b.dataset.date;await drawCalendar()});
}
function badge(){
  let dots="";for(let i=0;i<12;i++){const a=i*Math.PI/6;dots+=`<circle cx="${(60+37*Math.cos(a)).toFixed(1)}" cy="${(60+37*Math.sin(a)).toFixed(1)}" r="17"/>`}
  return `<svg class="success-badge" width="120" height="120" viewBox="0 0 120 120" aria-hidden="true"><g fill="#94dc4f">${dots}<circle cx="60" cy="60" r="42"/></g><path d="M36 61l17 17 32-34" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function confirmation(){
  render(`${topBar()}<section class="panel success-panel"><h2>Sua coleta foi agendada!</h2>${badge()}<p class="success-ask">Deseja cancelar sua coleta?</p><button class="primary" id="cancel-latest">Cancelar</button></section>`);
  document.querySelector("#cancel-latest").onclick=async()=>{try{const rows=await api("/api/schedules");const row=rows.find(x=>x.status==="Agendado");if(!row)return toast("Não há coleta pendente para cancelar.");await api(`/api/schedules/${row.id}/cancel`,{method:"POST"});toast("Agendamento cancelado.");showHistory()}catch(err){toast(err.message)}};
}
async function showHistory(){
  try{
    const rows=await api("/api/schedules");
    render(`${topBar("Meus descartes")}<section class="panel"><h2>Histórico de descartes</h2>${rows.length?rows.map(x=>`<article class="schedule-card"><strong>Coleta #${x.id}</strong><p>Data: ${formatDate(x.pickup_date)}</p><p>Materiais: ${x.materials.map(escapeHtml).join(", ")}</p><p>Quantidades: ${Object.entries(x.quantities).map(([k,v])=>`${escapeHtml(k)}: ${v}`).join(" · ")}</p><span class="pill">${escapeHtml(x.status)}</span>${x.status==="Agendado"?`<button class="inline-button" data-cancel="${x.id}">Cancelar coleta</button>`:""}</article>`).join(""):`<p class="helper">Você ainda não possui agendamentos.</p>`}<h3>Notificações de status</h3><div id="notifications"></div><button class="primary" id="new">Agendar nova coleta</button></section>`);
    document.querySelector("#new").onclick=schedule;
    document.querySelectorAll("[data-cancel]").forEach(b=>b.onclick=async()=>{try{await api(`/api/schedules/${b.dataset.cancel}/cancel`,{method:"POST"});toast("Coleta cancelada.");showHistory()}catch(err){toast(err.message)}});
    const notifications=await api("/api/notifications");
    document.querySelector("#notifications").innerHTML=notifications.length?notifications.map(n=>`<div class="info-card"><strong>${escapeHtml(n.status)}</strong><p>${escapeHtml(n.message)} · ${new Date(n.created_at).toLocaleString("pt-BR")}</p></div>`).join(""):`<p class="helper">As atualizações dos seus agendamentos aparecerão aqui.</p>`;
  }catch(err){toast(err.message)}
}
function formatDate(value){return new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR")}
function about(){
  render(`${topBar()}<section class="panel about">${img("logo","","Reboot Recycle")}<h1>REBOOT RECYCLE</h1><p>Nosso projeto extensionista, desenvolvido pelo curso de Engenharia de Software! O aplicativo Reboot Recycle incentiva a comunidade a descartar eletrônicos de forma correta e sem sair de casa. Agende sua coleta diretamente pelo aplicativo e nós entraremos em contato para mais detalhes.</p><p class="why">Por que escolher o Reboot Recycle?</p><p class="bullets">• <b>Facilidade de uso:</b> agende sua coleta de maneira simples e rápida, diretamente pelo app.</p><p class="bullets">• <b>Compromisso ambiental:</b> garantimos o descarte responsável e ecológico dos seus eletrônicos.</p><p class="bullets">• <b>Impacto positivo:</b> contribua para a preservação do meio ambiente e para um futuro mais sustentável.</p><p class="why">Faça parte dessa iniciativa de mudança!</p><p class="helper">Alinhado aos ODS 12 (Consumo e produção responsáveis) e 13 (Ação contra a mudança global do clima).</p><div class="team"><b>EQUIPE</b>JOSIVAN RIBEIRO DOS SANTOS · 4370035<br>TIAGO DA SILVA MOREIRA · 4322055</div></section>`);
}
async function search(){
  render(`${topBar("Busca")}<section class="panel"><h2>Materiais aceitos</h2><p>Consulte os materiais que podem ser selecionados no agendamento de coleta.</p><input id="search-material" placeholder="Digite o nome do material"><div id="search-results"></div></section>`);
  const draw=()=>{const q=document.querySelector("#search-material").value.toLowerCase();const filtered=materials.filter(x=>x.toLowerCase().includes(q));document.querySelector("#search-results").innerHTML=filtered.map(x=>`<div class="info-card"><strong>${x}</strong><p>Este material pode ser incluído na solicitação de coleta.</p></div>`).join("")||`<p class="helper">Nenhum material encontrado.</p>`};
  document.querySelector("#search-material").oninput=draw;draw();
}
async function management(){
  try{
    const rows=await api("/api/schedules");
    render(`${topBar("Gestão de coletas")}<section class="panel"><h2>Coletas agendadas</h2>${rows.length?rows.map(x=>`<article class="schedule-card"><strong>#${x.id} · ${escapeHtml(x.customer_name)}</strong><p>${formatDate(x.pickup_date)} · ${x.materials.map(escapeHtml).join(", ")}</p><p>Status: <span class="pill">${escapeHtml(x.status)}</span></p><select data-status="${x.id}"><option>Agendado</option><option>Confirmado</option><option>Em andamento</option><option>Concluído</option><option>Cancelado</option></select><button class="inline-button" data-update="${x.id}">Atualizar status</button></article>`).join(""):`<p class="helper">Ainda não existem coletas cadastradas.</p>`}${me.role==="admin"?`<h3>Agenda de coleta</h3><form id="pickup-date-form"><div class="field"><label>Data disponível</label><input type="date" name="pickup_date" required></div><div class="field"><label>Observação</label><input name="note" placeholder="Ex.: rota do bairro"></div><button class="primary">Salvar disponibilidade</button></form><h3>Usuários</h3><button class="secondary" id="users">Consultar usuários</button><button class="secondary" id="create-coop">Cadastrar cooperativa</button><div id="report"></div>`:""}</section>`);
    rows.forEach(x=>{const select=document.querySelector(`[data-status="${x.id}"]`);if(select)select.value=x.status});
    document.querySelectorAll("[data-update]").forEach(b=>b.onclick=async()=>{const id=b.dataset.update;const status=document.querySelector(`[data-status="${id}"]`).value;try{await api(`/api/schedules/${id}/status`,{method:"PATCH",body:JSON.stringify({status})});toast("Status atualizado.");management()}catch(err){toast(err.message)}});
    if(me.role==="admin"){
      document.querySelector("#pickup-date-form").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await api("/api/cooperative/pickup-dates",{method:"POST",body:JSON.stringify({pickup_date:f.get("pickup_date"),active:true,note:f.get("note")})});toast("Data disponível cadastrada.");management()}catch(err){toast(err.message)}};
      document.querySelector("#users").onclick=users;
      document.querySelector("#create-coop").onclick=createCoop;
      const report=await api("/api/admin/report");
      document.querySelector("#report").innerHTML=`<h3>Relatório gerencial</h3><div class="info-card"><strong>Total de coletas: ${report.total}</strong>${report.status.map(x=>`<p>${x.status}: ${x.total}</p>`).join("")}${report.materials.map(x=>`<p>${x.material}: ${x.total} registro(s)</p>`).join("")}</div>`;
    }
  }catch(err){toast(err.message)}
}
async function users(){
  try{const rows=await api("/api/admin/users");render(`${topBar("Usuários cadastrados")}<section class="panel"><h2>Gerenciamento de usuários</h2>${rows.map(x=>`<article class="info-card"><strong>${escapeHtml(x.name)}</strong><p>${escapeHtml(x.email)}</p><p>${escapeHtml(x.phone)} · ${escapeHtml(x.role)}</p></article>`).join("")}<button class="secondary" id="back">Voltar</button></section>`);document.querySelector("#back").onclick=management}catch(err){toast(err.message)}
}
function createCoop(){
  render(`${topBar("Cadastro de acesso")}<section class="panel"><h2>Novo usuário de gestão</h2><form id="managed-user">${field("Nome","name","text","Nome completo")}${field("E-mail","email","email","E-mail")}${field("Telefone","phone","tel","Telefone")}${field("Senha","password","password","Mínimo de 8 caracteres")}<button class="primary">Criar acesso da cooperativa</button></form><button class="secondary" id="back">Voltar</button></section>`);
  document.querySelector("#managed-user").onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));data.role="cooperative";data.cep="-";data.address="-";try{await api("/api/admin/users",{method:"POST",body:JSON.stringify(data)});toast("Acesso da cooperativa criado.");management()}catch(err){toast(err.message)}};
  document.querySelector("#back").onclick=management;
}
document.querySelector(".nav-logo-slot").innerHTML=img("logo","");
nav.addEventListener("click",e=>{
  const button=e.target.closest("[data-page]");if(!button)return;
  const pages={home,search,about,schedule};pages[button.dataset.page]();
});
document.querySelector("#logout").onclick=async()=>{try{await api("/api/logout",{method:"POST"})}catch(e){}token="";me=null;localStorage.removeItem("rr_token");splash()};
async function start(){
  const params=new URLSearchParams(location.search);const reset=params.get("reset");
  if(reset){await resetPassword(reset);window.history.replaceState({},"",location.pathname);return}
  if(token){try{me=await api("/api/me");home();return}catch(err){token="";localStorage.removeItem("rr_token")}}
  splash();
  if("serviceWorker" in navigator)navigator.serviceWorker.register("/service-worker.js").catch(()=>{});
}
start();
