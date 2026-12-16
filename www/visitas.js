/* ---------- Safrou · Agenda de visitas (beta) ----------
   Para o vendedor / RTV se organizar sozinho: clientes, agenda, check-in com GPS,
   registro da visita com recomendação de produtos da base, próximo passo e relatório em PDF.
   Tudo fica salvo no aparelho (IndexedDB) e funciona sem internet. */
(function(){
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const hojeISO=()=>iso(new Date());
const somaDias=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return iso(d)};
const difDias=(a,b)=>Math.round((new Date(a+'T12:00:00')-new Date(b+'T12:00:00'))/864e5);
const SEM=['dom','seg','ter','qua','qui','sex','sáb'];
const fmtD=s=>{if(!s)return '';const d=new Date(s+'T12:00:00');return `${SEM[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth()+1)}`};
const fmtDL=s=>{if(!s)return '';const d=new Date(s+'T12:00:00');return d.toLocaleDateString('pt-BR')};
const hm=t=>new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
const n2=(v,d=2)=>Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const num=s=>{const v=parseFloat(String(s||'').replace(/\./g,'').replace(',','.'));return isFinite(v)?v:null};
const relDia=s=>{const k=difDias(s,hojeISO());return k===0?'Hoje':k===1?'Amanhã':k===-1?'Ontem':fmtD(s)};

/* ---------- armazenamento ---------- */
const DBN='safrou-visitas';
const open=()=>new Promise((res,rej)=>{const r=indexedDB.open(DBN,1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('cli',{keyPath:'id'});const v=d.createObjectStore('vis',{keyPath:'id'});v.createIndex('cli','cli');const f=d.createObjectStore('fotos',{keyPath:'id'});f.createIndex('vis','vis')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const all=async st=>{const d=await open();return new Promise(res=>{const r=d.transaction(st).objectStore(st).getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>res([])})};
const get=async(st,id)=>{const d=await open();return new Promise(res=>{const r=d.transaction(st).objectStore(st).get(id);r.onsuccess=()=>res(r.result||null);r.onerror=()=>res(null)})};
const put=async(st,o)=>{o.atualizado=Date.now();const d=await open();return new Promise((res,rej)=>{const t=d.transaction(st,'readwrite');t.objectStore(st).put(o);t.oncomplete=()=>res(o);t.onerror=()=>rej(t.error)})};
const del=async(st,ids)=>{const d=await open();return new Promise((res,rej)=>{const t=d.transaction(st,'readwrite');[].concat(ids).forEach(id=>t.objectStore(st).delete(id));t.oncomplete=()=>res();t.onerror=()=>rej(t.error)})};
const byIdx=async(st,idx,key)=>{const d=await open();return new Promise(res=>{const r=d.transaction(st).objectStore(st).index(idx).getAll(key);r.onsuccess=()=>res(r.result||[]);r.onerror=()=>res([])})};

/* ---------- GPS, fotos, links ---------- */
const pos=()=>new Promise((res,rej)=>{if(!navigator.geolocation)return rej(new Error('GPS indisponível'));navigator.geolocation.getCurrentPosition(p=>res({lat:+p.coords.latitude.toFixed(6),lon:+p.coords.longitude.toFixed(6),acc:Math.round(p.coords.accuracy)}),e=>rej(e),{enableHighAccuracy:true,timeout:20000,maximumAge:10000})});
const posLeve=()=>pos().catch(()=>null);
const distKm=(a,b)=>{const R=6371,r=Math.PI/180;const dLa=(b.lat-a.lat)*r,dLo=(b.lon-a.lon)*r;const x=Math.sin(dLa/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLo/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
const comprime=file=>new Promise((res,rej)=>{const url=URL.createObjectURL(file);const img=new Image();img.onload=()=>{const M=1600;let {width:w,height:h}=img;const k=Math.min(1,M/Math.max(w,h));w=Math.round(w*k);h=Math.round(h*k);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);URL.revokeObjectURL(url);c.toBlob(b=>b?res({blob:b,w,h}):rej(new Error('foto')),'image/jpeg',.72)};img.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('foto'))};img.src=url});
const urls=new Map();const fotoURL=f=>{if(!urls.has(f.id))urls.set(f.id,URL.createObjectURL(f.blob));return urls.get(f.id)};
const foneDig=t=>{let d=String(t||'').replace(/\D/g,'');if(!d)return '';if(d.length<=11&&!d.startsWith('55'))d='55'+d;return d};
const waLink=(t,msg)=>{const d=foneDig(t);return d?`https://wa.me/${d}${msg?'?text='+encodeURIComponent(msg):''}`:''};
const mapaLink=p=>p?`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`:'';

/* ---------- estilos ---------- */
const css=`
.vi-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:4px 0 10px}
.vi-top h2{margin:0;font-size:20px}
#vi-nova{white-space:nowrap;flex:none}
.vi-seg{display:flex;gap:4px;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:4px;margin:0 0 12px}
.vi-seg button{flex:1;border:0;background:none;border-radius:10px;padding:9px 4px;font-weight:600;font-size:13.5px;color:var(--muted);min-height:40px;white-space:nowrap}
.vi-seg button[aria-pressed="true"]{background:var(--accent);color:var(--accent-ink)}
.vi-day{font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:14px 0 6px}
.vi-card{display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;font:inherit;color:inherit;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:12px 14px;margin-bottom:8px}
.vi-card .h{flex:none;min-width:52px;font:700 15px/1.2 var(--f-mono);color:var(--accent)}
.vi-card b{display:block;font-size:16px}
.vi-card span{display:block;font-size:13.5px;color:var(--muted)}
.vi-card.feita{opacity:.7}.vi-card.feita .h{color:var(--muted)}
.vi-card.atrasada{border-color:#E0A21B;background:#FFF9EA}
.vi-card .vi-st,.vi-st{display:inline-block;width:auto;font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;border-radius:999px;padding:2px 8px;margin-top:4px;background:var(--surface-2);color:var(--muted)}
.vi-st.ok{background:var(--accent-soft);color:var(--accent)}.vi-st.and{background:#FFF0C2;color:#6B4800}
.vi-alert{background:var(--warn-soft);color:var(--warn-ink);border-radius:14px;padding:10px 12px;font-size:14px;margin-bottom:10px}
.vi-alert button{border:0;background:none;color:inherit;font-weight:700;text-decoration:underline;padding:0;font:inherit}
.vi-f{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.vi-f label,.vi-l{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;color:var(--muted)}
.vi-f input,.vi-f select,.vi-l input,.vi-l textarea,.vi-l select{font:inherit;font-size:16px;color:var(--ink);padding:11px;border:1px solid var(--line);border-radius:12px;background:var(--surface);min-width:0;width:100%}
.vi-l textarea{min-height:84px;resize:vertical}
.vi-full{grid-column:1/-1}
.vi-chips{display:flex;flex-wrap:wrap;gap:6px}
.vi-chip{font:inherit;font-size:14px;font-weight:600;padding:8px 12px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:inherit}
.vi-chip[aria-pressed="true"]{border:2px solid var(--accent);background:var(--accent-soft)}
.vi-kpi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.vi-kpi div{background:var(--surface-2);border-radius:12px;padding:10px}.vi-kpi span{display:block;font-size:12px;color:var(--muted);font-weight:600}.vi-kpi b{font-size:16px}
.vi-ph{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:8px 0}
.vi-ph img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;display:block}
.vi-rec{border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:8px;background:var(--surface)}
.vi-rec b{display:block}.vi-rec small{color:var(--muted)}
.vi-rec .row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:8px}
.vi-rec .row input{font:inherit;font-size:15px;padding:9px;border:1px solid var(--line);border-radius:10px;min-width:0;width:100%}
.vi-sug{display:grid;gap:6px;margin-top:6px}
.vi-sug button{text-align:left;font:inherit;border:1px solid var(--line);background:var(--surface);border-radius:10px;padding:9px 10px;color:inherit}
.vi-sug button span{display:block;font-size:12.5px;color:var(--muted)}
.vi-x{border:0;background:none;font-size:20px;color:var(--muted);width:36px;height:36px;float:right;margin:-6px -6px 0 0}
.vi-bot{position:sticky;bottom:0;background:var(--surface);border-top:1px solid var(--line);padding:10px 0 calc(10px + env(safe-area-inset-bottom,0px));display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:16px}
.vi-hist{border-left:2px solid var(--line);margin-left:6px;padding-left:14px}
.vi-hist button{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:8px}
.vi-hist button span{display:block;font-size:13px;color:var(--muted)}
.vi-item{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px;background:var(--surface)}
.vi-item b{display:block}.vi-item small{display:block;color:var(--muted);font-size:13px}
.vi-item .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.vi-item .acts button{font:inherit;font-size:14px;font-weight:600;border-radius:10px;padding:8px 12px;border:1px solid var(--line);background:var(--surface);color:inherit}
.vi-item .acts .pri{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.vi-bar{height:8px;border-radius:99px;background:var(--surface-2);overflow:hidden;margin-top:6px}.vi-bar i{display:block;height:100%;background:var(--accent);border-radius:99px}
.vi-ok{color:var(--accent);font-weight:700}
.vi-ent-log{font-size:13px;color:var(--muted);margin:6px 0 0;padding-left:16px}
.vi-tot{display:flex;justify-content:space-between;gap:10px;align-items:baseline;border-bottom:1px solid var(--line);padding:8px 0}
.vi-tot b{font-size:15px}.vi-tot span{font:700 15px var(--f-mono);color:var(--accent);white-space:nowrap}
.vi-tot small{display:block;color:var(--muted);font-size:12.5px}
.vi-pend{display:inline-block;width:auto;font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;border-radius:999px;padding:2px 8px;margin-top:4px;background:#E6EEFB;color:#1F4F96}
.vi-search{width:100%;font:inherit;font-size:16px;padding:11px 12px;border:1px solid var(--line);border-radius:12px;background:var(--surface);margin-bottom:10px}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

/* ---------- dados auxiliares ---------- */
const nomeCli=c=>c?[c.nome,c.fazenda].filter(Boolean).join(' · '):'Cliente removido';
const ultimaVisita=(cid,V)=>V.filter(v=>v.cli===cid&&v.status==='feita').map(v=>v.data).sort().pop()||null;
const produtos=()=>{try{const L=window.SAF&&window.SAF.P;return Array.isArray(L)?L:[]}catch(e){return []}};
const buscaProd=q=>{const t=norm(q).split(/\s+/).filter(Boolean);if(!t.length)return [];return produtos().filter(p=>t.every(w=>(p.key||norm(p.nome)).includes(w))).slice(0,8)};
const UNS=['L','kg','sc','bag','t','un'];
const nfmt=v=>Number(v||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
const entregue=it=>(it.entregas||[]).reduce((s,e)=>s+(+e.qtd||0),0);
const saldo=it=>Math.max(0,(+it.qtd||0)-entregue(it));
const pend=c=>((c&&c.itens)||[]).filter(it=>saldo(it)>1e-6);
const itemHTML=(it,opts={})=>{const ent=entregue(it),tot=+it.qtd||0,sd=saldo(it),pc=tot?Math.min(100,ent/tot*100):0;
  return `<div class="vi-item"><b>${esc(it.nome)}</b><small>${sd>1e-6?`Entregue ${nfmt(ent)} de ${nfmt(tot)} ${esc(it.un)} · <b style="display:inline;color:var(--ink)">faltam ${nfmt(sd)} ${esc(it.un)}</b>`:`<span class="vi-ok">Entregue por completo</span> · ${nfmt(tot)} ${esc(it.un)}`}${it.ref?' · '+esc(it.ref):''}</small>
  <div class="vi-bar"><i style="width:${pc.toFixed(0)}%"></i></div>
  ${(it.entregas||[]).length&&opts.log!==false?`<ul class="vi-ent-log">${it.entregas.slice().sort((a,b)=>a.data.localeCompare(b.data)).map(e=>`<li>${esc(fmtDL(e.data))}: ${nfmt(e.qtd)} ${esc(it.un)}${e.nf?' · NF '+esc(e.nf):''}</li>`).join('')}</ul>`:''}
  <div class="acts">${sd>1e-6?`<button class="pri" data-entr="${esc(it.id)}">Registrar entrega</button>`:''}${opts.edit!==false?`<button data-itrm="${esc(it.id)}">Remover</button>`:''}</div></div>`};
const custoHa=r=>{const d=num(r.dose),p=num(r.preco);return d!=null&&p!=null?d*p:null};

/* ---------- tela principal ---------- */
let VIEW=null,SUB='hoje',QC='';
async function render(v){
  VIEW=v||VIEW;if(!VIEW)return;
  const [C,V]=await Promise.all([all('cli'),all('vis')]);const CM=new Map(C.map(c=>[c.id,c]));
  const seg=`<div class="vi-seg" role="group" aria-label="Agenda"><button data-vsub="hoje" aria-pressed="${SUB==='hoje'}">Hoje</button><button data-vsub="agenda" aria-pressed="${SUB==='agenda'}">Agenda</button><button data-vsub="cli" aria-pressed="${SUB==='cli'}">Clientes</button><button data-vsub="ent" aria-pressed="${SUB==='ent'}">Entregas</button></div>`;
  let body='';
  const H=hojeISO();
  const card=v=>{const c=CM.get(v.cli);const atras=v.status!=='feita'&&v.data<H;const andamento=v.status!=='feita'&&v.checkin&&!v.checkout;
    return `<button class="vi-card ${v.status==='feita'?'feita':''} ${atras?'atrasada':''}" data-vis="${esc(v.id)}"><span class="h">${esc(v.hora||'--:--')}</span><span style="flex:1;min-width:0"><b>${esc(nomeCli(c))}</b><span>${esc([c&&c.cidade,v.motivo].filter(Boolean).join(' · '))}</span>${v.status==='feita'?'<span class="vi-st ok">Feita</span>':andamento?'<span class="vi-st and">Em andamento</span>':atras?`<span class="vi-st and">Atrasada · ${esc(fmtD(v.data))}</span>`:''}</span></button>`};
  if(SUB==='hoje'){
    const hoje=V.filter(v=>v.data===H).sort((a,b)=>(a.hora||'99').localeCompare(b.hora||'99'));
    const atras=V.filter(v=>v.status!=='feita'&&v.data<H).sort((a,b)=>a.data.localeCompare(b.data));
    const esquecidos=C.filter(c=>{const u=ultimaVisita(c.id,V);const fut=V.some(v=>v.cli===c.id&&v.status!=='feita'&&v.data>=H);return !fut&&(u?difDias(H,u)>=30:difDias(H,iso(new Date(c.criado||Date.now())))>=7)});
    body=`${esquecidos.length?`<div class="vi-alert"><b>${esquecidos.length} cliente${esquecidos.length>1?'s':''} sem visita há mais de 30 dias</b> e sem nada agendado: ${esquecidos.slice(0,3).map(c=>`<button data-agcli="${esc(c.id)}">${esc(c.nome)}</button>`).join(', ')}${esquecidos.length>3?'…':''}</div>`:''}
    ${atras.length?`<div class="vi-day">Atrasadas · ${atras.length}</div>${atras.map(card).join('')}`:''}
    <div class="vi-day">Hoje · ${esc(new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit'}))}</div>
    ${hoje.length?hoje.map(card).join(''):`<div class="empty" style="padding:18px"><h2 style="font-size:17px">Nenhuma visita para hoje</h2><p>Toque em "+ Visita" para agendar. Se o cliente ainda não estiver cadastrado, é só digitar o nome: ele é criado na hora.</p></div>`}`;
  }else if(SUB==='agenda'){
    const fut=V.filter(v=>v.data>=H).sort((a,b)=>(a.data+(a.hora||'99')).localeCompare(b.data+(b.hora||'99')));
    const pas=V.filter(v=>v.data<H&&v.status==='feita').sort((a,b)=>b.data.localeCompare(a.data)).slice(0,15);
    const grupos={};fut.forEach(v=>(grupos[v.data]=grupos[v.data]||[]).push(v));
    body=`${Object.keys(grupos).length?Object.entries(grupos).map(([d,L])=>`<div class="vi-day">${esc(relDia(d))}${relDia(d)===fmtD(d)?'':' · '+esc(fmtD(d))}</div>${L.map(card).join('')}`).join(''):'<p class="muted">Nada agendado para os próximos dias.</p>'}
    ${pas.length?`<div class="vi-day">Feitas recentemente</div>${pas.map(v=>card(v).replace('<span class="h">',`<span class="h" style="font-size:12px">${esc(fmtD(v.data))}<br>`)).join('')}`:''}`;
  }else if(SUB==='ent'){
    const tot=new Map();C.forEach(c=>pend(c).forEach(it=>{const k=norm(it.nome)+'|'+it.un;const t=tot.get(k)||{nome:it.nome,un:it.un,sd:0,cli:new Set()};t.sd+=saldo(it);t.cli.add(c.id);tot.set(k,t)}));
    const cl=C.filter(c=>pend(c).length).sort((a,b)=>a.nome.localeCompare(b.nome,'pt'));
    body=tot.size?`<div class="box"><h3>Total a entregar por produto</h3>${[...tot.values()].sort((a,b)=>a.nome.localeCompare(b.nome,'pt')).map(t=>`<div class="vi-tot"><div><b>${esc(t.nome)}</b><small>${t.cli.size} cliente${t.cli.size>1?'s':''}</small></div><span>${nfmt(t.sd)} ${esc(t.un)}</span></div>`).join('')}</div>
    <div class="vi-day">Por cliente · ${cl.length}</div>${cl.map(c=>`<button class="vi-card" data-cli="${esc(c.id)}"><span style="flex:1;min-width:0"><b>${esc(nomeCli(c))}</b>${pend(c).map(it=>`<span>${esc(it.nome)}: faltam ${nfmt(saldo(it))} ${esc(it.un)}</span>`).join('')}</span></button>`).join('')}`
    :`<div class="empty" style="padding:18px"><h2 style="font-size:17px">Nada a entregar</h2><p>Na ficha do cliente, toque em "+ Produto a entregar" para lançar o que foi vendido e ainda vai sair do depósito. Cada entrega desconta do saldo.</p></div>`;
  }else{
    const q=norm(QC);const L=C.filter(c=>!q||norm([c.nome,c.fazenda,c.cidade,c.culturas].join(' ')).includes(q)).sort((a,b)=>a.nome.localeCompare(b.nome,'pt'));
    body=`<input class="vi-search" id="vi-qc" type="search" placeholder="Buscar cliente, fazenda ou cidade" value="${esc(QC)}">
    <div class="btnrow" style="margin-bottom:10px"><button class="btn ghost" id="vi-ncli">+ Novo cliente</button><button class="btn ghost" id="vi-imp">Importar lista</button></div>
    ${L.length?L.map(c=>{const u=ultimaVisita(c.id,V);const prox=V.filter(v=>v.cli===c.id&&v.status!=='feita'&&v.data>=H).map(v=>v.data).sort()[0];return `<button class="vi-card" data-cli="${esc(c.id)}"><span style="flex:1;min-width:0"><b>${esc(nomeCli(c))}</b><span>${esc([c.cidade,c.area&&(c.area+' ha'),c.culturas].filter(Boolean).join(' · '))}</span><span>${u?'Última visita: '+esc(fmtDL(u)):'Ainda sem visita'}${prox?' · próxima '+esc(fmtD(prox)):''}</span>${pend(c).length?`<span class="vi-pend">A entregar · ${pend(c).length}</span>`:''}</span></button>`}).join(''):`<p class="muted">${C.length?'Nenhum cliente encontrado.':'Cadastre só o nome e complete depois, ou importe uma lista colando do Excel ou do bloco de notas.'}</p>`}
    <div class="box" style="margin-top:14px"><h3>Backup</h3><p class="muted" style="margin-top:0">Os dados ficam só neste celular. Exporte um backup para guardar ou levar para outro aparelho.</p><div class="btnrow"><button class="btn ghost" id="vi-exp">Exportar backup</button><label class="btn ghost">Restaurar backup<input type="file" id="vi-res" accept=".json,application/json" hidden></label></div></div>`;
  }
  VIEW.innerHTML=`<div class="vi-top"><h2>Agenda de visitas <span class="ens-beta">Beta · grátis durante o teste</span></h2><button class="btn" id="vi-nova">+ Visita</button></div>${seg}${body}`;
  VIEW.querySelectorAll('[data-vsub]').forEach(b=>b.onclick=()=>{SUB=b.dataset.vsub;render()});
  VIEW.querySelector('#vi-nova').onclick=()=>novaVisita({});
  VIEW.querySelectorAll('[data-vis]').forEach(b=>b.onclick=()=>abrirVisita(b.dataset.vis));
  VIEW.querySelectorAll('[data-cli]').forEach(b=>b.onclick=()=>abrirCli(b.dataset.cli));
  VIEW.querySelectorAll('[data-agcli]').forEach(b=>b.onclick=()=>novaVisita({cli:b.dataset.agcli}));
  const qc=VIEW.querySelector('#vi-qc');if(qc){let t;qc.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{QC=qc.value;render().then(()=>{const n=VIEW.querySelector('#vi-qc');n.focus();n.setSelectionRange(n.value.length,n.value.length)})},250)}}
  VIEW.querySelector('#vi-ncli')?.addEventListener('click',()=>formCli(null));
  VIEW.querySelector('#vi-imp')?.addEventListener('click',importar);
  VIEW.querySelector('#vi-exp')?.addEventListener('click',exportar);
  VIEW.querySelector('#vi-res')?.addEventListener('change',restaurar);
}

/* ---------- folha ---------- */
const sheet=(titulo,html,voltar)=>{const sh=$('#sheet');sh.innerHTML=`<div class="bar"><div class="wrap"><button class="back" id="vi-back">← Voltar</button><span class="t">${esc(titulo)}</span></div></div><div class="wrap content">${html}</div>`;sh.hidden=false;sh.scrollTop=0;document.body.style.overflow='hidden';$('#vi-back').onclick=voltar||fechar;return sh};
const fechar=()=>{const sh=$('#sheet');sh.hidden=true;document.body.style.overflow='';render()};

/* ---------- cliente ---------- */
async function formCli(id,depois){
  const c=id?await get('cli',id):{id:uid(),nome:'',criado:Date.now()};
  const sh=sheet(id?'Editar cliente':'Novo cliente',`
  <div class="box"><div class="vi-f">
   <label class="vi-full">Nome do produtor *<input id="c-nome" value="${esc(c.nome)}" autocomplete="off"></label>
   <label>Fazenda<input id="c-fazenda" value="${esc(c.fazenda||'')}"></label>
   <label>Município/UF<input id="c-cidade" value="${esc(c.cidade||'')}" placeholder="Ex.: Sorriso/MT"></label>
   <label>WhatsApp<input id="c-tel" value="${esc(c.tel||'')}" inputmode="tel" placeholder="(66) 99999-9999"></label>
   <label>Área (ha)<input id="c-area" value="${esc(c.area||'')}" inputmode="decimal"></label>
   <label class="vi-full">Culturas<input id="c-culturas" value="${esc(c.culturas||'')}" placeholder="Ex.: Soja, milho safrinha"></label>
   <label class="vi-full vi-l">Observações<textarea id="c-obs" placeholder="Ex.: decide junto com o filho; prefere visita de manhã">${esc(c.obs||'')}</textarea></label>
  </div><p class="muted">Só o nome é obrigatório. O resto você completa quando quiser.</p></div>
  <div class="vi-bot"><button class="btn ghost" id="c-cancel">Cancelar</button><button class="btn" id="c-save">Salvar</button></div>`,()=>id?abrirCli(id):fechar());
  sh.querySelector('#c-cancel').onclick=()=>id?abrirCli(id):fechar();
  sh.querySelector('#c-save').onclick=async()=>{['nome','fazenda','cidade','tel','area','culturas','obs'].forEach(k=>c[k]=sh.querySelector('#c-'+k).value.trim());if(!c.nome){alert('Digite o nome do produtor.');return}await put('cli',c);depois?depois(c):abrirCli(c.id)};
}
async function abrirCli(id){
  const c=await get('cli',id);if(!c){fechar();return}
  const V=(await byIdx('vis','cli',id)).sort((a,b)=>b.data.localeCompare(a.data));
  const H=hojeISO();const prox=V.filter(v=>v.status!=='feita'&&v.data>=H).sort((a,b)=>a.data.localeCompare(b.data))[0];
  const feitas=V.filter(v=>v.status==='feita');
  const sh=sheet(c.nome,`
  <div class="hero"><h2>${esc(c.nome)}</h2><div class="aka">${esc([c.fazenda,c.cidade,c.area&&(c.area+' ha'),c.culturas].filter(Boolean).join(' · '))}</div>
   <div class="btnrow">${c.tel?`<a class="btn" href="${esc(waLink(c.tel))}" target="_blank" rel="noopener">WhatsApp</a>`:''}${c.sede?`<a class="btn ghost" href="${esc(mapaLink(c.sede))}" target="_blank" rel="noopener">Como chegar</a>`:''}<button class="btn ghost" id="c-ag">Agendar visita</button></div></div>
  <div class="box"><div class="vi-kpi"><div><span>Visitas feitas</span><b>${feitas.length}</b></div><div><span>Última visita</span><b>${feitas[0]?esc(fmtDL(feitas[0].data)):'—'}</b></div><div><span>Próxima</span><b>${prox?esc(fmtD(prox.data)):'—'}</b></div><div><span>Sede no mapa</span><b>${c.sede?'Marcada':'—'}</b></div></div>
   ${c.obs?`<p style="margin:10px 0 0">${esc(c.obs)}</p>`:''}
   <div class="btnrow" style="margin-top:10px"><button class="btn ghost" id="c-sede">${c.sede?'Atualizar sede com GPS':'Marcar sede aqui (GPS)'}</button><button class="btn ghost" id="c-edit">Editar dados</button></div></div>
  <div class="box"><h3>A entregar${pend(c).length?' · '+pend(c).length:''}</h3>${pend(c).map(it=>itemHTML(it)).join('')||'<p class="muted" style="margin-top:0">Lance aqui o que foi vendido e ainda vai ser entregue. Cada entrega desconta do saldo.</p>'}
   ${(c.itens||[]).some(it=>saldo(it)<=1e-6)?`<details><summary class="muted">Entregues por completo · ${(c.itens||[]).filter(it=>saldo(it)<=1e-6).length}</summary>${(c.itens||[]).filter(it=>saldo(it)<=1e-6).map(it=>itemHTML(it)).join('')}</details>`:''}
   <button class="btn ghost" id="c-item">+ Produto a entregar</button></div>
  <div class="box"><h3>Histórico · ${V.length}</h3>${V.length?`<div class="vi-hist">${V.map(v=>`<button data-vis="${esc(v.id)}"><b>${esc(fmtDL(v.data))}${v.hora?' · '+esc(v.hora):''}</b><span>${esc(v.status==='feita'?([v.estadio,v.probs].filter(Boolean).join(' · ')||'Visita feita'):'Agendada'+(v.motivo?' · '+v.motivo:''))}</span>${(v.recs||[]).length?`<span>${(v.recs||[]).map(r=>esc(r.nome)).join(', ')}</span>`:''}</button>`).join('')}</div>`:'<p class="muted">Nenhuma visita ainda.</p>'}</div>
  <p><button class="adminlink" id="c-del">Excluir cliente e visitas</button></p>`);
  sh.querySelector('#c-ag').onclick=()=>novaVisita({cli:id},()=>abrirCli(id));
  sh.querySelector('#c-item').onclick=()=>formItem(id,()=>abrirCli(id));
  sh.querySelectorAll('[data-entr]').forEach(b=>b.onclick=()=>registrarEntrega(id,b.dataset.entr,null,()=>abrirCli(id)));
  sh.querySelectorAll('[data-itrm]').forEach(b=>b.onclick=async()=>{const it=(c.itens||[]).find(x=>x.id===b.dataset.itrm);if(!it||!confirm(`Remover "${it.nome}" e o histórico de entregas dele?`))return;c.itens=c.itens.filter(x=>x!==it);await put('cli',c);abrirCli(id)});
  sh.querySelector('#c-edit').onclick=()=>formCli(id);
  sh.querySelector('#c-sede').onclick=async ev=>{const b=ev.currentTarget;b.disabled=true;b.textContent='Buscando GPS…';try{c.sede=await pos();await put('cli',c);abrirCli(id)}catch(e){alert('Não consegui pegar a localização. Confira se o GPS está ligado e se o Safrou tem permissão.');b.disabled=false;b.textContent='Marcar sede aqui (GPS)'}};
  sh.querySelectorAll('[data-vis]').forEach(b=>b.onclick=()=>abrirVisita(b.dataset.vis,()=>abrirCli(id)));
  sh.querySelector('#c-del').onclick=async()=>{if(!confirm(`Excluir ${c.nome} e as ${V.length} visita(s) dele? Não dá para desfazer.`))return;for(const v of V){const fs=await byIdx('fotos','vis',v.id);await del('fotos',fs.map(f=>f.id))}await del('vis',V.map(v=>v.id));await del('cli',id);fechar()};
}

/* ---------- entregas ---------- */
async function formItem(cid,voltar){
  const c=await get('cli',cid);if(!c)return voltar();
  const it={id:uid(),nome:'',un:'L',qtd:'',criado:Date.now(),entregas:[]};
  const sh=sheet('Produto a entregar',`
  <div class="box"><label class="vi-l">Produto<input id="it-nome" placeholder="Busque na base ou digite (semente, adubo, serviço…)" autocomplete="off"></label><div class="vi-sug" id="it-sug"></div></div>
  <div class="box"><div class="vi-f">
   <label>Quantidade vendida<input id="it-qtd" inputmode="decimal" placeholder="Ex.: 200"></label>
   <label>Unidade<select id="it-un">${UNS.map(u=>`<option>${u}</option>`).join('')}</select></label>
   <label class="vi-full">Pedido / observação (opcional)<input id="it-ref" placeholder="Ex.: pedido 1234, safra 26/27"></label></div></div>
  <div class="vi-bot"><button class="btn ghost" id="it-cancel">Cancelar</button><button class="btn" id="it-save">Salvar</button></div>`,voltar);
  const inp=sh.querySelector('#it-nome'),sug=sh.querySelector('#it-sug');let tm;
  inp.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{const L=inp.value.trim().length<2?[]:buscaProd(inp.value);sug.innerHTML=L.map(p=>`<button data-pi="${p.i}">${esc(p.nome)}<span>${esc(p.ia.map(x=>x.nome).join(' + '))}</span></button>`).join('');
    sug.querySelectorAll('[data-pi]').forEach(b=>b.onclick=()=>{const p=produtos().find(x=>x.i===+b.dataset.pi);if(!p)return;inp.value=p.nome;it.reg=p.reg;sh.querySelector('#it-un').value=/kg|WG|WP|GR/i.test(p.form||'')?'kg':'L';sug.innerHTML='';sh.querySelector('#it-qtd').focus()})},200)};
  sh.querySelector('#it-cancel').onclick=voltar;
  sh.querySelector('#it-save').onclick=async()=>{it.nome=inp.value.trim();it.qtd=num(sh.querySelector('#it-qtd').value);it.un=sh.querySelector('#it-un').value;it.ref=sh.querySelector('#it-ref').value.trim();
    if(!it.nome){alert('Informe o produto.');return}if(!it.qtd||it.qtd<=0){alert('Informe a quantidade vendida.');return}
    c.itens=(c.itens||[]).concat(it);await put('cli',c);voltar()};
}
async function registrarEntrega(cid,itid,visId,voltar){
  const c=await get('cli',cid);const it=c&&(c.itens||[]).find(x=>x.id===itid);if(!it)return voltar();
  const sd=saldo(it);
  const sh=sheet('Registrar entrega',`
  <div class="box">${itemHTML(it,{edit:false,log:false}).replace(/<div class="acts">[\s\S]*?<\/div><\/div>$/,'</div>')}</div>
  <div class="box"><div class="vi-f">
   <label>Quantidade entregue (${esc(it.un)})<input id="e-qtd" inputmode="decimal" value="${esc(String(sd).replace('.',','))}"></label>
   <label>Data<input id="e-data" type="date" value="${hojeISO()}"></label>
   <label class="vi-full">Nota fiscal (opcional)<input id="e-nf" inputmode="numeric"></label></div>
   <p class="muted" style="margin-bottom:0">Saldo atual: ${nfmt(sd)} ${esc(it.un)}. A entrega desconta do saldo.</p></div>
  <div class="vi-bot"><button class="btn ghost" id="e-cancel">Cancelar</button><button class="btn" id="e-save">Registrar</button></div>`,voltar);
  sh.querySelector('#e-cancel').onclick=voltar;
  sh.querySelector('#e-save').onclick=async()=>{const q=num(sh.querySelector('#e-qtd').value);if(!q||q<=0){alert('Informe a quantidade entregue.');return}
    if(q>sd+1e-6&&!confirm(`A entrega (${nfmt(q)} ${it.un}) é maior que o saldo (${nfmt(sd)} ${it.un}). Registrar assim mesmo?`))return;
    it.entregas=(it.entregas||[]).concat({id:uid(),data:sh.querySelector('#e-data').value||hojeISO(),qtd:q,nf:sh.querySelector('#e-nf').value.trim(),vis:visId||null});
    await put('cli',c);voltar()};
}

/* ---------- agendar ---------- */
async function novaVisita(pre,voltar){
  const C=(await all('cli')).sort((a,b)=>a.nome.localeCompare(b.nome,'pt'));
  const sel=pre.cli?C.find(c=>c.id===pre.cli):null;
  const v={id:uid(),cli:sel?sel.id:'',data:pre.data||hojeISO(),hora:pre.hora||'',motivo:pre.motivo||'',status:'agendada',criado:Date.now()};
  const sh=sheet('Agendar visita',`
  <div class="box"><label class="vi-l">Cliente<input id="n-cli" list="n-dl" value="${esc(sel?sel.nome:'')}" placeholder="Digite o nome (novo ou já cadastrado)" autocomplete="off"></label>
   <datalist id="n-dl">${C.map(c=>`<option value="${esc(c.nome)}">${esc([c.fazenda,c.cidade].filter(Boolean).join(' · '))}</option>`).join('')}</datalist>
   <p class="muted" id="n-hint" style="margin-bottom:0"></p></div>
  <div class="box"><div class="vi-f">
   <label>Data<input id="n-data" type="date" value="${esc(v.data)}"></label>
   <label>Horário<input id="n-hora" type="time" value="${esc(v.hora)}"></label>
   <label class="vi-full">Motivo (opcional)<input id="n-mot" value="${esc(v.motivo)}" placeholder="Ex.: ver aplicação do fungicida"></label>
   <label class="vi-full">Repetir<select id="n-rep"><option value="0">Não repetir</option><option value="7">Toda semana (4 visitas)</option><option value="15">A cada 15 dias (4 visitas)</option><option value="30">Todo mês (4 visitas)</option></select></label>
  </div>
   <div class="vi-chips" style="margin-top:10px">${[['Hoje',0],['Amanhã',1],['+7 dias',7],['+15 dias',15]].map(([t,n])=>`<button class="vi-chip" data-dd="${n}">${t}</button>`).join('')}</div></div>
  <div class="vi-bot"><button class="btn ghost" id="n-cancel">Cancelar</button><button class="btn" id="n-save">Agendar</button></div>`,voltar||fechar);
  const inp=sh.querySelector('#n-cli'),hint=sh.querySelector('#n-hint');
  const acha=()=>C.find(c=>norm(c.nome)===norm(inp.value));
  const upd=()=>{const c=acha();hint.textContent=!inp.value.trim()?'':c?[c.fazenda,c.cidade].filter(Boolean).join(' · ')||'Cliente cadastrado':'Cliente novo: será cadastrado com este nome. Complete os dados depois.'};
  inp.oninput=upd;upd();
  sh.querySelectorAll('[data-dd]').forEach(b=>b.onclick=()=>{sh.querySelector('#n-data').value=somaDias(hojeISO(),+b.dataset.dd)});
  sh.querySelector('#n-cancel').onclick=voltar||fechar;
  sh.querySelector('#n-save').onclick=async()=>{const nome=inp.value.trim();if(!nome){alert('Digite o nome do cliente.');return}
    let c=acha();if(!c){c={id:uid(),nome,criado:Date.now()};await put('cli',c)}
    v.cli=c.id;v.data=sh.querySelector('#n-data').value||hojeISO();v.hora=sh.querySelector('#n-hora').value;v.motivo=sh.querySelector('#n-mot').value.trim();
    await put('vis',v);const rep=+sh.querySelector('#n-rep').value;
    if(rep)for(let i=1;i<4;i++)await put('vis',{...v,id:uid(),data:somaDias(v.data,rep*i),criado:Date.now()});
    voltar?voltar():(SUB=v.data===hojeISO()?'hoje':'agenda',fechar())};
}

/* ---------- visita ---------- */
async function abrirVisita(id,voltar){
  const v=await get('vis',id);if(!v){fechar();return}
  const c=await get('cli',v.cli)||{nome:'Cliente removido'};
  const fotos=await byIdx('fotos','vis',id);
  v.recs=v.recs||[];
  const back=voltar||fechar;
  const dur=v.checkin&&v.checkout?Math.round((v.checkout.t-v.checkin.t)/60000):null;
  const longe=v.checkin&&v.checkin.gps&&c.sede?distKm(v.checkin.gps,c.sede):null;
  const sh=sheet(c.nome,`
  <div class="hero"><div class="meta"><span class="pill">${v.status==='feita'?'Visita feita':'Visita agendada'}</span></div><h2>${esc(nomeCli(c))}</h2>
   <div class="aka">${esc([fmtDL(v.data)+(v.hora?' às '+v.hora:''),c.cidade,v.motivo].filter(Boolean).join(' · '))}</div>
   <div class="btnrow">${c.tel?`<a class="btn ghost" href="${esc(waLink(c.tel))}" target="_blank" rel="noopener">WhatsApp</a>`:''}${c.sede?`<a class="btn ghost" href="${esc(mapaLink(c.sede))}" target="_blank" rel="noopener">Como chegar</a>`:''}${c.id?`<button class="btn ghost" id="v-cli">Ficha do cliente</button>`:''}</div></div>
  <div class="box"><h3>Presença</h3><div class="vi-kpi"><div><span>Chegada</span><b>${v.checkin?esc(hm(v.checkin.t)):'—'}</b></div><div><span>Saída</span><b>${v.checkout?esc(hm(v.checkout.t)):'—'}</b></div>${dur!=null?`<div><span>Tempo no cliente</span><b>${dur>=60?Math.floor(dur/60)+' h '+pad(dur%60):dur+' min'}</b></div>`:''}${longe!=null?`<div><span>Distância da sede</span><b>${n2(longe,1)} km</b></div>`:''}</div>
   <div class="btnrow" style="margin-top:10px">${!v.checkin?'<button class="btn" id="v-in">Cheguei (check-in)</button>':!v.checkout?'<button class="btn" id="v-out">Saí (check-out)</button>':''}${v.checkin&&!c.sede&&v.checkin.gps?'<button class="btn ghost" id="v-sede">Salvar este local como sede</button>':''}</div>
   <p class="muted" style="margin-bottom:0">O check-in guarda hora e GPS. Serve de comprovante da visita.</p></div>
  <div class="box"><h3>Lavoura</h3><div class="vi-f">
   <label>Cultura<input id="v-cultura" value="${esc(v.cultura||(c.culturas||'').split(/[,;]/)[0]||'')}" placeholder="Ex.: Soja"></label>
   <label>Estádio<input id="v-estadio" value="${esc(v.estadio||'')}" placeholder="Ex.: V6, R1, pendoamento"></label>
   <label class="vi-full">Problemas encontrados<input id="v-probs" value="${esc(v.probs||'')}" placeholder="Ex.: buva na bordadura, percevejo acima do nível"></label>
   <label class="vi-full vi-l">Observações<textarea id="v-obs" placeholder="O que foi conversado, situação da lavoura, concorrência…">${esc(v.obs||'')}</textarea></label></div></div>
  <div class="box"><h3>Fotos</h3><div class="vi-ph">${fotos.map(f=>`<img src="${fotoURL(f)}" alt="Foto da visita">`).join('')}</div>
   <label class="btn ghost" style="display:block;text-align:center">+ Tirar ou escolher fotos<input type="file" id="v-file" accept="image/*" multiple hidden></label></div>
  <div class="box"><h3>Recomendação</h3><div id="v-recs"></div>
   <input class="vi-search" id="v-bp" placeholder="Buscar produto na base (nome ou ingrediente ativo)" autocomplete="off" style="margin:6px 0 0">
   <div class="vi-sug" id="v-sug"></div>
   <button class="adminlink" id="v-livre" style="margin-top:8px">Adicionar item fora da base</button></div>
  ${c.id&&((c.itens||[]).length)?`<div class="box"><h3>Entregas</h3>${(c.itens||[]).flatMap(it=>(it.entregas||[]).filter(e=>e.vis===v.id).map(e=>`<p style="margin:0 0 6px"><span class="vi-ok">✓</span> ${esc(it.nome)}: ${nfmt(e.qtd)} ${esc(it.un)} entregue nesta visita${e.nf?' · NF '+esc(e.nf):''}</p>`)).join('')}${pend(c).map(it=>itemHTML(it,{edit:false,log:false})).join('')||'<p class="muted" style="margin:0">Nada pendente para este cliente.</p>'}</div>`:''}
  <div class="box"><h3>Próximo passo</h3><div class="vi-f">
   <label>Voltar em<input id="v-pdata" type="date" value="${esc(v.prox&&v.prox.data||'')}"></label>
   <label>Motivo<input id="v-pmot" value="${esc(v.prox&&v.prox.motivo||'')}" placeholder="Ex.: ver resultado"></label></div>
   <div class="vi-chips" style="margin-top:8px">${[7,15,30].map(n=>`<button class="vi-chip" data-pd="${n}">+${n} dias</button>`).join('')}</div>
   <p class="muted" style="margin-bottom:0">Ao concluir, a próxima visita entra na agenda sozinha.</p></div>
  <p><button class="adminlink" id="v-del">Excluir esta visita</button>${v.status!=='feita'?' · <button class="adminlink" id="v-remarc">Remarcar</button>':''}</p>
  <div class="vi-bot">${v.status!=='feita'?'<button class="btn" id="v-ok">Concluir visita</button>':'<button class="btn ghost" id="v-salvar">Salvar alterações</button>'}<button class="btn ghost" id="v-pdf">Relatório PDF</button></div>`,back);
  const coleta=()=>{['cultura','estadio','probs','obs'].forEach(k=>v[k]=sh.querySelector('#v-'+k).value.trim());const pd=sh.querySelector('#v-pdata').value;v.prox=pd?{data:pd,motivo:sh.querySelector('#v-pmot').value.trim()}:null;
    sh.querySelectorAll('[data-rf]').forEach(i=>{v.recs[+i.dataset.ri][i.dataset.rf]=i.value.trim()})};
  const salva=async()=>{coleta();await put('vis',v)};
  const drawRecs=()=>{sh.querySelector('#v-recs').innerHTML=v.recs.length?v.recs.map((r,i)=>{const ch=custoHa(r);return `<div class="vi-rec"><button class="vi-x" data-rx="${i}" aria-label="Remover">×</button><b>${esc(r.nome)}</b><small>${esc([r.ia,r.reg&&('Reg. '+r.reg)].filter(Boolean).join(' · '))}</small>
     <div class="row"><input data-ri="${i}" data-rf="dose" value="${esc(r.dose||'')}" placeholder="Dose/ha" inputmode="decimal"><input data-ri="${i}" data-rf="un" value="${esc(r.un||'L')}" placeholder="Unid."><input data-ri="${i}" data-rf="preco" value="${esc(r.preco||'')}" placeholder="R$ por unid." inputmode="decimal"></div>
     <small data-ch="${i}">${ch!=null?`Custo: R$ ${n2(ch)}/ha`:''}</small></div>`}).join(''):'<p class="muted" style="margin:0">Busque o produto na base do Safrou e informe a dose. Se informar o preço, o app calcula o custo por hectare.</p>';
    sh.querySelectorAll('[data-rx]').forEach(b=>b.onclick=()=>{coleta();v.recs.splice(+b.dataset.rx,1);drawRecs()});
    sh.querySelectorAll('[data-rf]').forEach(i=>i.oninput=()=>{const r=v.recs[+i.dataset.ri];r[i.dataset.rf]=i.value.trim();const ch=custoHa(r);sh.querySelector(`[data-ch="${i.dataset.ri}"]`).textContent=ch!=null?`Custo: R$ ${n2(ch)}/ha`:''})};
  drawRecs();
  const bp=sh.querySelector('#v-bp'),sug=sh.querySelector('#v-sug');let tm;
  bp.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{const L=buscaProd(bp.value);sug.innerHTML=bp.value.trim().length<2?'':L.length?L.map(p=>`<button data-pi="${p.i}">${esc(p.nome)}<span>${esc(p.ia.map(x=>x.nome).join(' + '))} · ${esc(p.classe||'')}</span></button>`).join(''):(produtos().length?'<p class="muted">Nada encontrado na base.</p>':'<p class="muted">A base de produtos ainda está carregando.</p>');
    sug.querySelectorAll('[data-pi]').forEach(b=>b.onclick=()=>{const p=produtos().find(x=>x.i===+b.dataset.pi);if(!p)return;coleta();v.recs.push({nome:p.nome,reg:p.reg,ia:p.ia.map(x=>x.nome).join(' + '),un:/kg|WG|WP|GR/i.test(p.form||'')?'kg':'L'});bp.value='';sug.innerHTML='';drawRecs()})},200)};
  sh.querySelectorAll('[data-entr]').forEach(b=>b.onclick=async()=>{await salva();registrarEntrega(c.id,b.dataset.entr,v.id,()=>abrirVisita(id,voltar))});
  sh.querySelector('#v-livre').onclick=()=>{const n=prompt('Nome do produto ou serviço');if(n&&n.trim()){coleta();v.recs.push({nome:n.trim(),un:'L'});drawRecs()}};
  sh.querySelectorAll('[data-pd]').forEach(b=>b.onclick=()=>{sh.querySelector('#v-pdata').value=somaDias(v.data>hojeISO()?v.data:hojeISO(),+b.dataset.pd)});
  sh.querySelector('#v-cli')?.addEventListener('click',async()=>{await salva();abrirCli(c.id)});
  const marca=async(campo,ev)=>{const b=ev.currentTarget;b.disabled=true;b.textContent='Registrando…';await salva();v[campo]={t:Date.now(),gps:await posLeve()};await put('vis',v);abrirVisita(id,voltar)};
  sh.querySelector('#v-in')?.addEventListener('click',ev=>marca('checkin',ev));
  sh.querySelector('#v-out')?.addEventListener('click',ev=>marca('checkout',ev));
  sh.querySelector('#v-sede')?.addEventListener('click',async()=>{await salva();c.sede=v.checkin.gps;await put('cli',c);abrirVisita(id,voltar)});
  sh.querySelector('#v-file').onchange=async ev=>{await salva();const g=await posLeve();for(const file of ev.target.files){try{const f=await comprime(file);await put('fotos',{id:uid(),vis:id,blob:f.blob,w:f.w,h:f.h,quando:Date.now(),gps:g})}catch(e){}}abrirVisita(id,voltar)};
  sh.querySelector('#v-ok')?.addEventListener('click',async()=>{coleta();if(!v.checkin)v.checkin={t:Date.now(),gps:await posLeve(),auto:true};if(!v.checkout)v.checkout={t:Date.now(),gps:v.checkin.auto?v.checkin.gps:await posLeve()};v.status='feita';if(v.data>hojeISO())v.data=hojeISO();await put('vis',v);
    if(v.prox&&v.prox.data&&!v.proxId){const nv={id:uid(),cli:v.cli,data:v.prox.data,hora:'',motivo:v.prox.motivo||'Retorno',status:'agendada',criado:Date.now(),origem:v.id};await put('vis',nv);v.proxId=nv.id;await put('vis',v)}
    if(confirm('Visita concluída. Gerar o relatório em PDF para mandar ao produtor?'))await relatorio(v.id);back()});
  sh.querySelector('#v-salvar')?.addEventListener('click',async()=>{await salva();back()});
  sh.querySelector('#v-pdf').onclick=async()=>{await salva();relatorio(v.id)};
  sh.querySelector('#v-remarc')?.addEventListener('click',async()=>{const d=prompt('Nova data (dd/mm/aaaa)',fmtDL(v.data));if(!d)return;const m=d.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);if(!m){alert('Use o formato dd/mm/aaaa.');return}await salva();v.data=`${m[3]}-${pad(m[2])}-${pad(m[1])}`;await put('vis',v);abrirVisita(id,voltar)});
  sh.querySelector('#v-del').onclick=async()=>{if(!confirm('Excluir esta visita e as fotos dela?'))return;await del('fotos',fotos.map(f=>f.id));await del('vis',id);back()};
  sh.querySelectorAll('#v-cultura,#v-estadio,#v-probs,#v-obs,#v-pdata,#v-pmot').forEach(el=>el.addEventListener('change',salva));
}

/* ---------- importar lista ---------- */
function importar(){
  const sh=sheet('Importar clientes',`
  <div class="box"><p style="margin-top:0">Cole uma linha por cliente. Pode copiar direto de uma planilha do Excel ou do bloco de notas, na ordem:</p>
   <p style="font-family:var(--f-mono);font-size:13px;background:var(--surface-2);padding:8px;border-radius:8px">Nome; Fazenda; Município; WhatsApp; Área; Culturas</p>
   <p class="muted">Só o nome é obrigatório. Separe por ponto e vírgula, tabulação (Excel) ou vírgula. Clientes com o mesmo nome não são duplicados.</p>
   <label class="vi-l"><textarea id="i-txt" style="min-height:180px" placeholder="João da Silva; Faz. Boa Vista; Sorriso/MT; 66999999999; 1200; Soja e milho"></textarea></label>
   <p class="muted" id="i-prev"></p></div>
  <div class="vi-bot"><button class="btn ghost" id="i-cancel">Cancelar</button><button class="btn" id="i-ok">Importar</button></div>`,()=>{SUB='cli';fechar()});
  const parse=()=>sh.querySelector('#i-txt').value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>{const sep=l.includes('\t')?'\t':l.includes(';')?';':',';const f=l.split(sep).map(x=>x.trim());return {nome:f[0]||'',fazenda:f[1]||'',cidade:f[2]||'',tel:f[3]||'',area:f[4]||'',culturas:f.slice(5).join(', ')}}).filter(c=>c.nome&&!/^nome$/i.test(c.nome));
  sh.querySelector('#i-txt').oninput=()=>{const L=parse();sh.querySelector('#i-prev').textContent=L.length?`${L.length} cliente(s) encontrados. Primeiro: ${L[0].nome}${L[0].cidade?' · '+L[0].cidade:''}`:''};
  sh.querySelector('#i-cancel').onclick=()=>{SUB='cli';fechar()};
  sh.querySelector('#i-ok').onclick=async()=>{const L=parse();if(!L.length){alert('Cole pelo menos uma linha com o nome do cliente.');return}const C=await all('cli');const tem=new Set(C.map(c=>norm(c.nome)));let n=0;
    for(const c of L){if(tem.has(norm(c.nome)))continue;tem.add(norm(c.nome));await put('cli',{id:uid(),...c,criado:Date.now()});n++}
    alert(`${n} cliente(s) importado(s)${L.length-n?`, ${L.length-n} já existiam`:''}.`);SUB='cli';fechar()};
}

/* ---------- backup ---------- */
const b64=async blob=>{const u=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
const unb64=s=>{const b=atob(s);const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new Blob([u],{type:'image/jpeg'})};
async function salvarArquivo(nome,data,tipo,titulo){
  const Cap=window.Capacitor,FS=Cap&&Cap.Plugins&&Cap.Plugins.Filesystem,SH=Cap&&Cap.Plugins&&Cap.Plugins.Share;
  if(FS&&SH&&Cap.isNativePlatform&&Cap.isNativePlatform()){let b64s;if(typeof data==='string')b64s=btoa(unescape(encodeURIComponent(data)));else{let s='';for(let i=0;i<data.length;i+=0x8000)s+=String.fromCharCode.apply(null,data.subarray(i,i+0x8000));b64s=btoa(s)}
    const r=await FS.writeFile({path:nome,data:b64s,directory:'CACHE'});await SH.share({title:titulo,files:[r.uri],dialogTitle:titulo})}
  else{const u=URL.createObjectURL(new Blob([data],{type:tipo}));const a=document.createElement('a');a.href=u;a.download=nome;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
}
async function exportar(){
  try{const [C,V,F]=await Promise.all([all('cli'),all('vis'),all('fotos')]);const fotos=[];for(const f of F)fotos.push({...f,blob:await b64(f.blob)});
    const json=JSON.stringify({app:'safrou-visitas',versao:1,em:new Date().toISOString(),clientes:C,visitas:V,fotos});
    await salvarArquivo(`safrou-visitas-${hojeISO()}.json`,json,'application/json','Backup da agenda de visitas')}
  catch(e){if(!/cancel/i.test(String(e&&e.message)))alert('Não consegui exportar: '+(e&&e.message||e))}
}
async function restaurar(ev){
  const file=ev.target.files[0];ev.target.value='';if(!file)return;
  try{const d=JSON.parse(await file.text());if(d.app!=='safrou-visitas')throw new Error('arquivo não é um backup da agenda do Safrou');
    if(!confirm(`Restaurar ${d.clientes.length} cliente(s) e ${d.visitas.length} visita(s)? Itens com o mesmo código serão substituídos; os demais continuam.`))return;
    for(const c of d.clientes)await put('cli',c);for(const v of d.visitas)await put('vis',v);for(const f of (d.fotos||[]))await put('fotos',{...f,blob:unb64(f.blob)});
    alert('Backup restaurado.');render()}
  catch(e){alert('Não consegui restaurar: '+(e&&e.message||e))}
}

/* ---------- relatório PDF da visita (gerado no aparelho) ---------- */
const CP={'€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159};
const enc=s=>{const o=[];for(const ch of String(s)){const c=ch.codePointAt(0);if(c<128)o.push(c);else if(CP[ch])o.push(CP[ch]);else if(c>=160&&c<256)o.push(c);else o.push(63)}return o};
const pstr=s=>{let o='(';for(const c of enc(s)){if(c===40||c===41||c===92)o+='\\'+String.fromCharCode(c);else o+=String.fromCharCode(c)}return o+')'};
const wrap=(t,size,maxW)=>{const lim=Math.max(8,Math.floor(maxW/(size*.5)));const out=[];String(t||'').split('\n').forEach(par=>{let l='';par.split(/\s+/).forEach(w=>{if((l+' '+w).trim().length>lim){if(l)out.push(l);l=w}else l=(l+' '+w).trim()});out.push(l)});return out};
const hex=c=>{const n=parseInt(c.slice(1),16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255].map(x=>x.toFixed(3)).join(' ')};
async function gerarPDF(v,c,fotos){
  const W=595,H=842,M=40;const pages=[];let ops=[],y=H-M;const imgs=[];
  const agoraTxt=new Date().toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
  const page=()=>{if(ops.length)pages.push(ops.join('\n'));ops=[];y=H-M;ops.push(`0.12 0.48 0.24 rg 0 ${H-6} ${W} 6 re f`);ops.push(`BT /F1 8 Tf 0.4 0.45 0.42 rg ${M} 24 Td ${pstr('Relatório gerado pelo Safrou · '+agoraTxt+' · Recomendação de apoio: siga a bula e o receituário agronômico')} Tj ET`)};
  const need=h=>{if(y-h<M+20)page()};
  const text=(t,{size=10,bold=false,cor='#17251B',x=M,maxW=W-2*M,gap=1.35}={})=>{wrap(t,size,maxW).forEach(l=>{need(size*gap);y-=size*gap;ops.push(`BT /${bold?'F2':'F1'} ${size} Tf ${hex(cor)} rg ${x} ${y.toFixed(1)} Td ${pstr(l)} Tj ET`)})};
  const linha=()=>{need(10);y-=6;ops.push(`0.85 0.88 0.85 RG 0.8 w ${M} ${y} m ${W-M} ${y} l S`);y-=6};
  const titulo=t=>{need(30);y-=8;text(t,{size:13,bold:true,cor:'#1E7A3E'});y-=2};
  const campo=(k,val)=>{if(!val)return;text(k,{size:8.5,cor:'#5B6B5F',bold:true});text(val,{size:11})};
  page();
  text('Relatório de visita técnica',{size:20,bold:true});
  text(nomeCli(c),{size:12,cor:'#1E7A3E',bold:true});
  y-=6;linha();
  campo('Data',fmtDL(v.data)+(v.checkin&&!v.checkin.auto?` · chegada ${hm(v.checkin.t)}`:'')+(v.checkout&&!v.checkin.auto?` · saída ${hm(v.checkout.t)}`:''));
  campo('Município',c.cidade);campo('Cultura / estádio',[v.cultura,v.estadio].filter(Boolean).join(' · '));
  if(v.checkin&&v.checkin.gps)campo('Local (GPS)',`${v.checkin.gps.lat.toFixed(5)}, ${v.checkin.gps.lon.toFixed(5)}`);
  if(v.probs||v.obs){titulo('Situação da lavoura');campo('Problemas encontrados',v.probs);campo('Observações',v.obs)}
  if((v.recs||[]).length){titulo('Recomendação');let tot=0,temTot=false;
    v.recs.forEach((r,i)=>{const ch=custoHa(r);if(ch!=null){tot+=ch;temTot=true}text(`${i+1}. ${r.nome}`,{size:11,bold:true});const det=[r.ia,r.dose&&`dose ${r.dose} ${r.un||''}/ha`,ch!=null&&`R$ ${n2(ch)}/ha`].filter(Boolean).join(' · ');if(det)text(det,{size:10,cor:'#3E4F43'});y-=3});
    if(temTot)text(`Custo estimado dos itens com preço: R$ ${n2(tot)}/ha`,{size:11,bold:true,cor:'#1E7A3E'});
    text('Confira dose, registro para a cultura e intervalo de segurança na bula. Recomendação sujeita ao receituário agronômico.',{size:8.5,cor:'#5B6B5F'})}
  const entV=(c.itens||[]).flatMap(it=>(it.entregas||[]).filter(e=>e.vis===v.id).map(e=>({it,e})));
  if(entV.length||pend(c).length){titulo('Entregas');entV.forEach(({it,e})=>text(`Entregue nesta visita: ${it.nome} · ${nfmt(e.qtd)} ${it.un}${e.nf?' · NF '+e.nf:''}`,{size:10.5}));
    if(pend(c).length){y-=2;text('Saldo a entregar',{size:8.5,cor:'#5B6B5F',bold:true});pend(c).forEach(it=>text(`${it.nome}: faltam ${nfmt(saldo(it))} ${it.un} (de ${nfmt(it.qtd)} ${it.un})`,{size:10.5}))}}
  if(v.prox&&v.prox.data){titulo('Próximo passo');text(`${fmtDL(v.prox.data)}${v.prox.motivo?' · '+v.prox.motivo:''}`,{size:11})}
  if(fotos.length){titulo('Fotos');const colW=(W-2*M-12)/2;let col=0,rowH=0;
    for(const f of fotos){const bytes=new Uint8Array(await f.blob.arrayBuffer());const name='Im'+imgs.length;imgs.push({name,bytes,w:f.w,h:f.h});
      const h=Math.min(colW*f.h/f.w,280);const w=h*f.w/f.h;if(col===0){need(h+14);rowH=h}else rowH=Math.max(rowH,h);
      const x=M+col*(colW+12);ops.push(`q ${w.toFixed(1)} 0 0 ${h.toFixed(1)} ${x.toFixed(1)} ${(y-h).toFixed(1)} cm /${name} Do Q`);col++;if(col===2){col=0;y-=rowH+12}}
    if(col)y-=rowH+12}
  pages.push(ops.join('\n'));
  const parts=[];let len=0;const offs=[];const push=b=>{const u=typeof b==='string'?Uint8Array.from(b,ch=>ch.charCodeAt(0)&255):b;parts.push(u);len+=u.length};
  const catalog=1,pagesId=2,f1=3,f2=4;const imgIds={};let next=5;imgs.forEach(im=>imgIds[im.name]=next++);const pageIds=pages.map(()=>{const p=next++;const ci=next++;return [p,ci]});
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const obj=(id,body)=>{offs[id]=len;push(`${id} 0 obj\n`);if(typeof body==='string')push(body);else body.forEach(push);push('\nendobj\n')};
  obj(catalog,`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  obj(pagesId,`<< /Type /Pages /Count ${pages.length} /Kids [${pageIds.map(p=>p[0]+' 0 R').join(' ')}] >>`);
  obj(f1,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(f2,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  imgs.forEach(im=>obj(imgIds[im.name],[`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`,im.bytes,'\nendstream']));
  const xo='<< '+imgs.map(im=>`/${im.name} ${imgIds[im.name]} 0 R`).join(' ')+' >>';
  pages.forEach((cnt,i)=>{const [p,cid]=pageIds[i];const bytes=Uint8Array.from(cnt,ch=>ch.charCodeAt(0)&255);
    obj(p,`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> /XObject ${xo} >> /Contents ${cid} 0 R >>`);
    obj(cid,[`<< /Length ${bytes.length} >>\nstream\n`,bytes,'\nendstream'])});
  const xref=len;let xr=`xref\n0 ${next}\n0000000000 65535 f \n`;for(let i=1;i<next;i++)xr+=String(offs[i]||0).padStart(10,'0')+' 00000 n \n';
  push(xr+`trailer\n<< /Size ${next} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const out=new Uint8Array(len);let o=0;parts.forEach(p=>{out.set(p,o);o+=p.length});return out;
}
async function relatorio(id){
  const v=await get('vis',id);const c=await get('cli',v.cli)||{nome:'Cliente'};const fotos=await byIdx('fotos','vis',id);
  const btn=$('#v-pdf');if(btn){btn.disabled=true;btn.textContent='Gerando PDF…'}
  try{const pdf=await gerarPDF(v,c,fotos);const nome=('Visita '+[c.nome,fmtDL(v.data)].join(' ')).replace(/[^\wÀ-ú -]/g,'').replace(/\s+/g,'_').slice(0,60)+'.pdf';
    await salvarArquivo(nome,pdf,'application/pdf','Relatório da visita')}
  catch(e){if(!/cancel/i.test(String(e&&e.message)))alert('Não consegui gerar o PDF: '+(e&&e.message||e))}
  finally{if(btn){btn.disabled=false;btn.textContent='Relatório PDF'}}
}

window.VISITAS={render,_gerarPDF:gerarPDF};
})();
