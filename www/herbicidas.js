/* ---------- Safrou · Guia de herbicidas (mecanismos de ação e plantas daninhas) ----------
   Dados em herbicidas-dados.js (window.HERB_DADOS). A tela principal integra o app via ctx:
   ctx = { sheet(html), closeSheet(), count(code), goProducts({moa,praga}) } */
(function(){
const D=()=>window.HERB_DADOS;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
let CTX=null,SUB='moa',Q='',CULT='',TIPO='';
const css=`
.hg-seg{display:flex;gap:4px;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:4px;margin:4px 0 12px}
.hg-seg button{flex:1;border:0;background:none;border-radius:10px;padding:9px 10px;font-weight:600;font-size:14px;color:var(--muted);min-height:40px}
.hg-seg button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink)}
.hg-intro{font-size:14px;color:var(--muted);margin:0 0 12px}
.hg-list{display:grid;gap:8px}
.hg-card{display:flex;gap:12px;align-items:flex-start;text-align:left;width:100%;background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:12px 14px;color:var(--ink)}
.hg-num{flex:0 0 auto;min-width:44px;height:44px;border-radius:12px;background:var(--accent-soft);color:var(--accent);display:grid;place-items:center;font:700 17px/1 var(--f-display)}
.hg-num small{display:block;font-size:9.5px;font-weight:700;letter-spacing:.05em}
.hg-card b{display:block;font-size:15.5px}
.hg-card .s{display:block;font-size:13.5px;color:var(--muted);margin-top:2px}
.hg-tags{display:flex;gap:4px;flex-wrap:wrap;margin-top:6px}
.hg-tag{font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--surface-2);border:1px solid var(--line);color:var(--muted)}
.hg-tag.r{background:var(--warn-soft);color:var(--warn-ink);border-color:transparent}
.hg-tools{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}
.hg-tools input,.hg-tools select{flex:1 1 160px;padding:9px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surface);font-size:15px;color:var(--ink)}
.hg-dl{display:grid;gap:10px;margin:0}
.hg-dl dt{font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;font-weight:700;color:var(--muted)}
.hg-dl dd{margin:2px 0 0;font-size:15px}
.hg-res{width:100%;border-collapse:collapse;font-size:14px}
.hg-res th,.hg-res td{text-align:left;padding:7px 6px;border-bottom:1px solid var(--line);vertical-align:top}
.hg-res th{font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
.hg-moa{border:0;background:var(--accent-soft);color:var(--accent);font-weight:700;font-size:12.5px;padding:3px 8px;border-radius:999px;margin:1px 2px 1px 0}
.hg-warn{background:var(--warn-soft);color:var(--warn-ink);border-radius:12px;padding:10px 12px;font-size:13.5px}
.hg-src{font-size:12px;color:var(--muted)}
.hg-src li{margin:3px 0}
.hg-mix{display:grid;gap:8px}
.hg-mix div{border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:14px;background:var(--surface)}
.hg-mix b{display:block;margin-bottom:2px}
.hg-gotos{display:flex;gap:8px;flex-wrap:wrap}
.hg-quick{border:1.5px solid var(--accent);border-radius:var(--r);padding:12px 14px;background:var(--accent-soft);display:grid;gap:8px;margin-bottom:12px}
.hg-quick h3{margin:0;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--accent)}
.hg-quick div{font-size:14.5px}
.hg-quick b{display:block;font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
.hg-quick .none{color:var(--muted)}
`;
function injectCss(){if(document.getElementById('hg-css'))return;const s=document.createElement('style');s.id='hg-css';s.textContent=css;document.head.appendChild(s)}
const ORD=k=>+k;
function moaKeys(){return Object.keys(D().moa).sort((a,b)=>ORD(a)-ORD(b))}
const moaBtn=g=>{const m=D().moa[g];return `<button class="hg-moa" data-moa="${g}" title="${esc(m?m.nome:'')}">${g} · ${esc(m?m.sigla:'?')}</button>`};
const resCount=g=>D().daninhas.filter(d=>d.res.some(r=>r.g.includes(g))).length;
const FONTES=()=>`<details class="hg-src"><summary>Fontes do guia</summary><ul>${D().fontes.map(f=>`<li>${esc(f)}</li>`).join('')}</ul></details>`;
const AVISO='<p class="hg-warn">Conteúdo de apoio técnico. A escolha do herbicida, a dose e a mistura dependem da bula e do receituário agronômico. Confirme sempre o registro para a cultura e o alvo.</p>';

function render(view,ctx){
  CTX=ctx||CTX;injectCss();
  if(!D()){view.innerHTML='<p class="muted">Guia indisponível.</p>';return}
  view.innerHTML=`<div class="hg-seg" role="group" aria-label="Guia de herbicidas"><button data-hsub="moa" aria-pressed="${SUB==='moa'}">Mecanismos de ação</button><button data-hsub="dan" aria-pressed="${SUB==='dan'}">Plantas daninhas</button><button data-hsub="mix" aria-pressed="${SUB==='mix'}">Misturas</button></div><div id="hg-body"></div>`;
  view.querySelectorAll('[data-hsub]').forEach(b=>b.onclick=()=>{SUB=b.dataset.hsub;render(view)});
  const body=view.querySelector('#hg-body');
  if(SUB==='moa')renderMoaList(body);else if(SUB==='dan')renderDanList(body);else renderMix(body);
}
function renderMoaList(body){
  body.innerHTML=`<p class="hg-intro">Classificação HRAC (número do grupo). Rotacionar e misturar grupos diferentes é a base para evitar resistência.</p>
  <div class="hg-list">${moaKeys().map(g=>{const m=D().moa[g];const n=CTX&&CTX.count?CTX.count(g):0;const rc=resCount(g);return `<button class="hg-card" data-open-moa="${g}"><span class="hg-num"><span>${g}<small>HRAC</small></span></span><span><b>${esc(m.nome)}</b><span class="s">${esc(m.curto)}</span><span class="hg-tags"><span class="hg-tag">${esc(m.momento.split(' (')[0])}</span><span class="hg-tag">${esc(m.transloc.split(' (')[0].split(' com')[0].split(' apenas')[0])}</span>${n?`<span class="hg-tag">${n} produtos</span>`:''}${rc?`<span class="hg-tag r">${rc} daninha${rc>1?'s':''} com resistência no Brasil</span>`:''}</span></span></button>`}).join('')}</div>
  ${AVISO}${FONTES()}`;
  body.querySelectorAll('[data-open-moa]').forEach(b=>b.onclick=()=>openMoa(b.dataset.openMoa));
}
function renderDanList(body){
  const ds=D().daninhas;
  const q=norm(Q);
  const list=ds.filter(d=>(!q||norm([d.nome,d.sci,...d.outros,d.fam].join(' ')).includes(q))&&(!CULT||d.cult.includes(CULT))&&(!TIPO||(TIPO==='r'?d.res.length:TIPO==='larga'?/larga/i.test(d.tipo):!/larga/i.test(d.tipo))));
  body.innerHTML=`<div class="hg-tools"><input id="hg-q" type="search" placeholder="Buscar daninha (nome comum ou científico)" value="${esc(Q)}" autocomplete="off"><select id="hg-c"><option value="">Todas as culturas</option>${D().cult.map(c=>`<option ${c===CULT?'selected':''}>${c}</option>`).join('')}</select><select id="hg-t"><option value="">Todas</option><option value="r" ${TIPO==='r'?'selected':''}>Com resistência no Brasil</option><option value="larga" ${TIPO==='larga'?'selected':''}>Folhas largas</option><option value="estreita" ${TIPO==='estreita'?'selected':''}>Gramíneas e ciperáceas</option></select></div>
  <div class="hg-list">${list.map(d=>{const gs=[...new Set(d.res.flatMap(r=>r.g))].sort((a,b)=>a-b);return `<button class="hg-card" data-open-dan="${d.id}"><span><b>${esc(d.nome)}</b><span class="s"><i>${esc(d.sci)}</i></span><span class="hg-tags"><span class="hg-tag">${esc(d.tipo.split(' (')[0])}</span>${gs.length?`<span class="hg-tag r">Resistência: ${gs.map(g=>g+' '+D().moa[g].sigla).join(', ')}</span>`:d.tol?'<span class="hg-tag">Tolerância natural ao glifosato</span>':''}</span></span></button>`}).join('')||'<p class="muted">Nenhuma daninha encontrada.</p>'}</div>
  ${AVISO}${FONTES()}`;
  const qi=body.querySelector('#hg-q');let t;qi.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{Q=qi.value;renderDanList(body);const n=body.querySelector('#hg-q');n.focus();n.setSelectionRange(n.value.length,n.value.length)},200)};
  body.querySelector('#hg-c').onchange=e=>{CULT=e.target.value;renderDanList(body)};
  body.querySelector('#hg-t').onchange=e=>{TIPO=e.target.value;renderDanList(body)};
  body.querySelectorAll('[data-open-dan]').forEach(b=>b.onclick=()=>openDan(b.dataset.openDan));
}
function renderMix(body){
  body.innerHTML=`<p class="hg-intro">Interações conhecidas entre mecanismos na mesma calda. O resultado também depende de formulação, adjuvante, dose e condição da planta: siga sempre a bula.</p>
  <div class="hg-mix">
   <div><b>Antagonismo: graminicida (1 ACCase) + latifolicida</b>Auxinas (2,4-D, dicamba), inibidores da ALS, bentazona e alguns PPO podem reduzir o controle das gramíneas. Em áreas com capim-amargoso ou pé-de-galinha resistentes, prefira aplicações separadas ou o intervalo indicado na bula.</div>
   <div><b>Sinergismo: HPPD (27) + FSII (5)</b>Mesotriona, tembotriona ou topramezona com atrazina controlam melhor que cada um sozinho. É a base de muitos programas de pós-emergência no milho.</div>
   <div><b>Sistêmico seguido de contato (dessecação sequencial)</b>Primeiro um herbicida sistêmico (glifosato, 2,4-D, graminicida), e 7 a 15 dias depois um de contato (glufosinato, diquate, saflufenacil) para eliminar rebrotas. É a estratégia mais usada para buva e capim-amargoso.</div>
   <div><b>Pré-emergente no plantio</b>Um residual (grupos 3, 5, 14, 15 ou 29, conforme a cultura) reduz a pressão de seleção sobre os herbicidas de pós-emergência e controla os primeiros fluxos de germinação.</div>
   <div><b>Rotação de mecanismos</b>Use o mesmo grupo HRAC no máximo uma vez por ciclo contra o mesmo alvo sempre que possível, e associe métodos não químicos (cobertura de solo, rotação de culturas, colheita limpa).</div>
  </div>${AVISO}${FONTES()}`;
}
function openMoa(g){
  const m=D().moa[g];if(!m||!CTX)return;
  const rs=D().daninhas.filter(d=>d.res.some(r=>r.g.includes(g)));
  const n=CTX.count?CTX.count(g):0;
  CTX.sheet(`<div class="bar"><div class="wrap"><button class="back" id="back">← Voltar</button><span class="t">Grupo ${g} · ${esc(m.sigla)}</span></div></div>
  <div class="wrap content">
   <div class="hero"><div class="meta" style="display:flex;gap:6px;flex-wrap:wrap"><span class="pill moa">HRAC ${g}</span><span class="pill">Herbicida</span></div><h2>${esc(m.nome)}</h2><div class="aka">${esc(m.curto)}</div>
   ${n?`<div class="btnrow"><button class="btn" id="hg-prod">Ver ${n} produtos deste grupo</button></div>`:''}</div>
   <div class="hg-quick"><h3>Resumo rápido</h3><div><b>Quando usar</b>${esc(m.momento)}</div><div><b>Ação na planta</b>${esc(m.transloc)}</div><div><b>Exemplos</b>${esc(m.ativos.slice(0,4).join(', '))}</div><div><b>Risco de resistência</b>${esc(m.risco)}${rs.length?` · ${rs.length} daninha${rs.length>1?'s':''} resistente${rs.length>1?'s':''} no Brasil`:''}</div></div>
   <div class="box"><dl class="hg-dl"><div><dt>Como age</dt><dd>${esc(m.age)}</dd></div><div><dt>Sintomas na planta</dt><dd>${esc(m.sintomas)}</dd></div><div><dt>Translocação</dt><dd>${esc(m.transloc)}</dd></div><div><dt>Momento de aplicação</dt><dd>${esc(m.momento)}</dd></div><div><dt>Uso principal</dt><dd>${esc(m.uso)}</dd></div><div><dt>Famílias químicas</dt><dd>${esc(m.familias)}</dd></div><div><dt>Principais ingredientes ativos</dt><dd>${esc(m.ativos.join(', '))}</dd></div><div><dt>Risco de resistência</dt><dd>${esc(m.risco)}</dd></div>${m.mistura?`<div><dt>Mistura e cuidados</dt><dd>${esc(m.mistura)}</dd></div>`:''}</dl></div>
   <div class="box"><h3>Daninhas com resistência confirmada no Brasil · ${rs.length}</h3>${rs.length?`<div class="hg-list">${rs.map(d=>`<button class="hg-card" data-open-dan="${d.id}"><span><b>${esc(d.nome)}</b><span class="s"><i>${esc(d.sci)}</i></span></span></button>`).join('')}</div>`:'<p class="muted">Nenhum caso nas daninhas deste guia.</p>'}</div>
   ${AVISO}
  </div>`);
  const s=document.getElementById('sheet');
  s.querySelector('#back').onclick=CTX.closeSheet;
  s.querySelector('#hg-prod')?.addEventListener('click',()=>CTX.goProducts({moa:g}));
  s.querySelectorAll('[data-open-dan]').forEach(b=>b.onclick=()=>openDan(b.dataset.openDan));
}
function openDan(id){
  const d=D().daninhas.find(x=>x.id===id);if(!d||!CTX)return;
  const rows=[...d.res].sort((a,b)=>a.ano-b.ano);
  const resG=new Set(d.res.flatMap(r=>r.g));
  CTX.sheet(`<div class="bar"><div class="wrap"><button class="back" id="back">← Voltar</button><span class="t">${esc(d.nome)}</span></div></div>
  <div class="wrap content">
   <div class="hero"><div class="meta" style="display:flex;gap:6px;flex-wrap:wrap"><span class="pill">${esc(d.tipo)}</span><span class="pill">${esc(d.fam)}</span></div><h2>${esc(d.nome)}</h2><div class="aka"><i>${esc(d.sci)}</i>${d.outros.length?` · também chamada de ${esc(d.outros.join(', '))}`:''}</div>
   <div class="btnrow"><button class="btn" id="hg-prod">Ver herbicidas registrados</button></div></div>
   <div class="hg-quick"><h3>Resumo rápido</h3><div><b>Resistência no Brasil</b>${resG.size?[...resG].sort((a,b)=>a-b).map(moaBtn).join(''):'<span class="none">Nenhum caso confirmado</span>'}</div><div><b>Opções sem resistência registrada nesta espécie</b>${d.manejo.filter(g=>!resG.has(g)).map(moaBtn).join('')||'<span class="none">Todos os grupos indicados já têm casos: use mistura e sequência de mecanismos</span>'}</div>${d.tol?`<div><b>Atenção</b>${esc(d.tol)}</div>`:''}${d.obs?`<div><b>Dica de manejo</b>${esc(d.obs.split('. ')[0].replace(/\.$/,''))}.</div>`:''}</div>
   <div class="box"><dl class="hg-dl"><div><dt>Como identificar</dt><dd>${esc(d.ident)}</dd></div><div><dt>Ciclo</dt><dd>${esc(d.ciclo)}</dd></div><div><dt>Culturas onde é importante</dt><dd>${esc(d.cult.join(', '))}</dd></div></dl></div>
   <div class="box"><h3>Resistência confirmada no Brasil</h3>${rows.length?`<table class="hg-res"><thead><tr><th>Ano</th><th>Grupos</th><th>Detalhe</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r.ano}</td><td>${r.g.map(moaBtn).join('')}</td><td>${r.g.length>1?'<b>Múltipla</b> ':''}${esc(r.sp||'')}${r.uf?` <span class="muted">(${esc(r.uf)})</span>`:''}</td></tr>`).join('')}</tbody></table><p class="note">O ano é o primeiro registro do caso. Nem toda área tem a população resistente: na dúvida, faça teste de resistência com a sua população.</p>`:`<p class="muted">Sem caso de resistência confirmado no Brasil até a base consultada.</p>`}${d.tol?`<p class="hg-warn">${esc(d.tol)}</p>`:''}</div>
   <div class="box"><h3>Mecanismos que podem compor o manejo</h3><p class="muted" style="margin-top:0">Grupos com ação conhecida sobre esta espécie. A escolha depende da cultura, do estádio da daninha e do registro do produto.</p><div>${d.manejo.map(moaBtn).join('')}</div>${d.manejo.some(g=>resG.has(g))?`<p class="note">Atenção: ${(x=>x.length>1?'os grupos '+x.slice(0,-1).join(', ')+' e '+x.at(-1)+' já têm':'o grupo '+x[0]+' já tem')(d.manejo.filter(g=>resG.has(g)))} população resistente desta espécie no Brasil (em alguns casos, só em populações com resistência múltipla). Use em mistura ou sequência com outro mecanismo eficaz, nunca sozinho.</p>`:''}${d.obs?`<p style="margin-bottom:0">${esc(d.obs)}</p>`:''}</div>
   ${AVISO}
  </div>`);
  const s=document.getElementById('sheet');
  s.querySelector('#back').onclick=CTX.closeSheet;
  s.querySelector('#hg-prod').onclick=()=>CTX.goProducts({praga:d.busca});
  s.querySelectorAll('[data-moa]').forEach(b=>b.onclick=()=>openMoa(b.dataset.moa));
}
const fm=document.getElementById('fMoa');if(fm&&D()&&fm.options.length<2)fm.insertAdjacentHTML('beforeend',moaKeys().map(g=>`<option value="${g}">${g} · ${esc(D().moa[g].nome)}</option>`).join(''));
window.HERB={render,openMoa,openDan,nome:g=>D()&&D().moa[g]?D().moa[g].nome:'',keys:()=>D()?moaKeys():[]};
})();
