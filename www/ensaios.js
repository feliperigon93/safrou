/* ---------- Safrou · Ensaios de campo (beta) ----------
   Para RTV e AT: cadastro do ensaio, tratamentos, ponto GPS e perímetro caminhando,
   avaliações com fotos e comentários, e relatório em PDF gerado no próprio celular.
   Tudo fica salvo no aparelho (IndexedDB) e funciona sem internet. */
(function(){
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hoje=()=>new Date().toLocaleDateString('pt-BR');
const agora=()=>new Date().toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const n2=(v,d=2)=>Number(v).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const TIPOS=[['hib','Híbrido / cultivar'],['def','Defensivo lado a lado'],['fol','Foliar / nutrição'],['out','Outro']];
const tipoNome=t=>(TIPOS.find(x=>x[0]===t)||TIPOS[3])[1];
const CORES=['#1E7A3E','#E0A21B','#1F5FA8','#B0473A','#6B4FA0','#5B6B5F'];

/* ---------- armazenamento ---------- */
const DBN='safrou-ensaios';
const open=()=>new Promise((res,rej)=>{const r=indexedDB.open(DBN,1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('ens',{keyPath:'id'});const f=d.createObjectStore('fotos',{keyPath:'id'});f.createIndex('ens','ens')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const tx=async(store,mode,fn)=>{const d=await open();return new Promise((res,rej)=>{const t=d.transaction(store,mode);const out=fn(t.objectStore(store));t.oncomplete=()=>res(out&&out.result!==undefined?out.result:out);t.onerror=()=>rej(t.error)})};
const all=async store=>{const d=await open();return new Promise(res=>{const r=d.transaction(store).objectStore(store).getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>res([])})};
const getE=async id=>{const d=await open();return new Promise(res=>{const r=d.transaction('ens').objectStore('ens').get(id);r.onsuccess=()=>res(r.result);r.onerror=()=>res(null)})};
const putE=e=>{e.atualizado=Date.now();return tx('ens','readwrite',s=>s.put(e))};
const fotosDe=async id=>{const d=await open();return new Promise(res=>{const r=d.transaction('fotos').objectStore('fotos').index('ens').getAll(id);r.onsuccess=()=>res(r.result||[]);r.onerror=()=>res([])})};
const putF=f=>tx('fotos','readwrite',s=>s.put(f));
const delE=async id=>{const fs=await fotosDe(id);await tx('fotos','readwrite',s=>fs.forEach(f=>s.delete(f.id)));await tx('ens','readwrite',s=>s.delete(id))};

/* ---------- GPS ---------- */
const pos=()=>new Promise((res,rej)=>{if(!navigator.geolocation)return rej(new Error('GPS indisponível'));navigator.geolocation.getCurrentPosition(p=>res({lat:p.coords.latitude,lon:p.coords.longitude,acc:Math.round(p.coords.accuracy)}),e=>rej(e),{enableHighAccuracy:true,timeout:20000,maximumAge:5000})});
const posLeve=()=>pos().catch(()=>null);
// distância e área em projeção local (suficiente para talhões de ensaio)
const proj=(pts)=>{const la0=pts[0].lat*Math.PI/180;return pts.map(p=>[p.lon*111320*Math.cos(la0),p.lat*110540])};
const dist=(a,b)=>{const [p,q]=proj([a,b]);return Math.hypot(p[0]-q[0],p[1]-q[1])};
const areaHa=pts=>{if(pts.length<3)return 0;const P=proj(pts);let s=0;for(let i=0;i<P.length;i++){const [x1,y1]=P[i],[x2,y2]=P[(i+1)%P.length];s+=x1*y2-x2*y1}return Math.abs(s)/2/10000};
const svgPoly=(pts,w=320,h=200,cor='#1E7A3E')=>{if(!pts||pts.length<2)return '';const P=proj(pts);const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]);const mx=Math.min(...xs),Mx=Math.max(...xs),my=Math.min(...ys),My=Math.max(...ys);const k=Math.min((w-24)/((Mx-mx)||1),(h-24)/((My-my)||1));const c=P.map(([x,y])=>[(12+(x-mx)*k).toFixed(1),(h-12-(y-my)*k).toFixed(1)]);
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Perímetro do ensaio" style="background:#E4F0DE;border-radius:12px"><polygon points="${c.map(p=>p.join(',')).join(' ')}" fill="rgba(30,122,62,.22)" stroke="${cor}" stroke-width="3" stroke-linejoin="round"/></svg>`};

/* ---------- fotos: comprime no aparelho ---------- */
const comprime=file=>new Promise((res,rej)=>{const url=URL.createObjectURL(file);const img=new Image();img.onload=()=>{const M=1600;let {width:w,height:h}=img;const k=Math.min(1,M/Math.max(w,h));w=Math.round(w*k);h=Math.round(h*k);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);URL.revokeObjectURL(url);c.toBlob(b=>b?res({blob:b,w,h}):rej(new Error('foto')),'image/jpeg',.72)};img.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('Não consegui abrir a foto'))};img.src=url});
const urls=new Map();const fotoURL=f=>{if(!urls.has(f.id))urls.set(f.id,URL.createObjectURL(f.blob));return urls.get(f.id)};

/* ---------- estilos próprios ---------- */
const css=`
.ens-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:4px 0 12px}
.ens-top h2{margin:0;font-size:20px}
.ens-beta{display:inline-block;white-space:nowrap;vertical-align:middle;font-size:11px;font-weight:800;letter-spacing:.06em;background:var(--accent-soft);color:var(--accent);padding:4px 8px;border-radius:999px}
.ens-card{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:14px;margin-bottom:10px}
.ens-card small{display:block;font-weight:700;font-size:11.5px;letter-spacing:.05em;color:var(--accent);text-transform:uppercase}
.ens-card b{display:block;font-size:16px;margin:3px 0}
.ens-card span{display:block;font-size:13.5px;color:var(--muted)}
.ens-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.ens-chip{font:inherit;font-size:14px;font-weight:600;padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:inherit}
.ens-chip[aria-pressed="true"]{border:2px solid var(--accent);background:var(--accent-soft)}
.ens-f{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ens-f label,.ens-l{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;color:var(--muted)}
.ens-f input,.ens-l input,.ens-l textarea{font:inherit;font-size:16px;color:var(--ink);padding:11px;border:1px solid var(--line);border-radius:12px;background:var(--surface);min-width:0}
.ens-l textarea{min-height:84px;resize:vertical}
.ens-full{grid-column:1/-1}
.ens-trat{display:flex;gap:8px;align-items:center;margin-bottom:8px}
.ens-trat i{flex:none;width:26px;height:26px;border-radius:8px;color:#fff;font-style:normal;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center}
.ens-trat input{flex:1;min-width:0;font:inherit;font-size:15px;padding:10px;border:1px solid var(--line);border-radius:10px}
.ens-x{border:0;background:none;font-size:20px;color:var(--muted);width:36px;height:36px}
.ens-tl{border-left:2px solid var(--line);margin-left:7px;padding-left:16px}
.ens-av{position:relative;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px;margin-bottom:12px}
.ens-av:before{content:"";position:absolute;left:-24px;top:16px;width:12px;height:12px;border-radius:50%;background:var(--accent)}
.ens-av h4{margin:0;font-size:15px;display:flex;justify-content:space-between;gap:8px}.ens-av h4 span{font-weight:500;color:var(--muted);font-size:13px}
.ens-ph{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:8px 0}
.ens-ph img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;display:block}
.ens-notas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;font-size:13px}
.ens-notas div{background:var(--surface-2);border-radius:8px;padding:6px 8px}
.ens-kpi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.ens-kpi div{background:var(--surface-2);border-radius:12px;padding:10px}.ens-kpi span{display:block;font-size:12px;color:var(--muted);font-weight:600}.ens-kpi b{font-size:17px}
.ens-walk{background:#FFF7E0;border:1px solid #E8C55A;border-radius:12px;padding:10px;font-size:14px}
.ens-bot{position:sticky;bottom:0;background:var(--surface);border-top:1px solid var(--line);padding:10px 0 calc(10px + env(safe-area-inset-bottom,0px));display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:16px}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

/* ---------- lista ---------- */
let VIEW=null;
async function render(v){
  VIEW=v||VIEW;const L=(await all('ens')).sort((a,b)=>(b.atualizado||0)-(a.atualizado||0));
  VIEW.innerHTML=`<div class="ens-top"><h2>Ensaios de campo <span class="ens-beta">Beta · grátis durante o teste</span></h2><button class="btn" id="ens-novo">+ Novo ensaio</button></div>
  ${L.length?L.map(e=>`<button class="ens-card" data-ens="${esc(e.id)}"><small>${esc(tipoNome(e.tipo))}</small><b>${esc([e.fazenda,e.talhao&&('Talhão '+e.talhao)].filter(Boolean).join(' · ')||'Ensaio sem nome')}</b><span>${esc([e.produtor,e.cidade].filter(Boolean).join(' · '))}</span><span>${(e.trats||[]).length} tratamento(s) · ${(e.avs||[]).length} avaliação(ões)${e.area?' · '+n2(e.area)+' ha':''} · implantado ${esc(e.data||'')}</span></button>`).join('')
  :`<div class="empty"><h2>Registre seus ensaios no campo</h2><p>Híbrido, defensivo lado a lado ou foliar: marque o local com GPS, registre as avaliações com fotos e gere o relatório em PDF para o produtor. Tudo fica salvo no celular e funciona sem sinal.</p></div>`}
  <p class="muted">Função em teste. Os ensaios ficam salvos só neste aparelho: se trocar de celular ou apagar o app, eles se perdem. Gere o PDF para guardar uma cópia.</p>`;
  VIEW.querySelector('#ens-novo').onclick=()=>form(null);
  VIEW.querySelectorAll('[data-ens]').forEach(b=>b.onclick=()=>abrir(b.dataset.ens));
}

/* ---------- folha (sheet) ---------- */
const sheet=(titulo,html,voltar)=>{const sh=$('#sheet');sh.innerHTML=`<div class="bar"><div class="wrap"><button class="back" id="ens-back">← Voltar</button><span class="t">${esc(titulo)}</span></div></div><div class="wrap content">${html}</div>`;sh.hidden=false;sh.scrollTop=0;document.body.style.overflow='hidden';$('#ens-back').onclick=voltar||fechar;return sh};
const fechar=()=>{const sh=$('#sheet');sh.hidden=true;document.body.style.overflow='';render()};

/* ---------- criar / editar ---------- */
async function form(id){
  const e=id?await getE(id):{id:uid(),tipo:'hib',data:hoje(),trats:[{nome:''},{nome:''},{nome:'Testemunha'}],avs:[],criado:Date.now()};
  const sh=sheet(id?'Editar ensaio':'Novo ensaio',`
  <div class="box"><h3>Tipo de ensaio</h3><div class="ens-chips">${TIPOS.map(([k,n])=>`<button class="ens-chip" data-tipo="${k}" aria-pressed="${e.tipo===k}">${n}</button>`).join('')}</div></div>
  <div class="box"><div class="ens-f">
    <label class="ens-full">Produtor<input id="f-produtor" value="${esc(e.produtor||'')}" autocomplete="off"></label>
    <label>Fazenda<input id="f-fazenda" value="${esc(e.fazenda||'')}"></label>
    <label>Talhão / área<input id="f-talhao" value="${esc(e.talhao||'')}"></label>
    <label>Município/UF<input id="f-cidade" value="${esc(e.cidade||'')}"></label>
    <label>Cultura<input id="f-cultura" value="${esc(e.cultura||'')}" placeholder="Ex.: Soja"></label>
    <label>Implantação<input id="f-data" value="${esc(e.data||'')}" inputmode="numeric" placeholder="dd/mm/aaaa"></label>
    <label>Responsável<input id="f-resp" value="${esc(e.resp||'')}" placeholder="Seu nome"></label>
    <label class="ens-full">Objetivo (opcional)<input id="f-obj" value="${esc(e.obj||'')}" placeholder="Ex.: comparar produtividade de 2 híbridos"></label>
  </div></div>
  <div class="box"><h3>Tratamentos</h3><div id="f-trats"></div><button class="btn ghost" id="f-add">+ Adicionar tratamento</button><p class="muted">Ex.: "Híbrido A · 65 mil sem/ha", "Fungicida X · 0,5 L/ha" ou "Testemunha".</p></div>
  <div class="ens-bot"><button class="btn ghost" id="f-cancel">Cancelar</button><button class="btn" id="f-save">Salvar</button></div>`,()=>id?abrir(id):fechar());
  const drawT=()=>{sh.querySelector('#f-trats').innerHTML=e.trats.map((t,i)=>`<div class="ens-trat"><i style="background:${CORES[i%CORES.length]}">${String.fromCharCode(65+i)}</i><input data-t="${i}" value="${esc(t.nome)}" placeholder="Tratamento ${String.fromCharCode(65+i)}">${e.trats.length>1?`<button class="ens-x" data-tx="${i}" aria-label="Remover tratamento">×</button>`:''}</div>`).join('');
    sh.querySelectorAll('[data-t]').forEach(inp=>inp.oninput=()=>e.trats[+inp.dataset.t].nome=inp.value);
    sh.querySelectorAll('[data-tx]').forEach(b=>b.onclick=()=>{e.trats.splice(+b.dataset.tx,1);drawT()})};
  drawT();
  sh.querySelectorAll('[data-tipo]').forEach(b=>b.onclick=()=>{e.tipo=b.dataset.tipo;sh.querySelectorAll('[data-tipo]').forEach(x=>x.setAttribute('aria-pressed',x===b))});
  sh.querySelector('#f-add').onclick=()=>{if(e.trats.length<8){e.trats.push({nome:''});drawT()}};
  sh.querySelector('#f-cancel').onclick=()=>id?abrir(id):fechar();
  sh.querySelector('#f-save').onclick=async()=>{['produtor','fazenda','talhao','cidade','cultura','data','resp','obj'].forEach(k=>e[k]=sh.querySelector('#f-'+k).value.trim());
    e.trats=e.trats.map((t,i)=>({nome:t.nome.trim()||('Tratamento '+String.fromCharCode(65+i))}));
    if(!e.produtor&&!e.fazenda){alert('Preencha pelo menos o produtor ou a fazenda.');return}
    await putE(e);abrir(e.id)};
}

/* ---------- ficha do ensaio ---------- */
let WATCH=null;
async function abrir(id){
  const e=await getE(id);if(!e){fechar();return}
  const fotos=await fotosDe(id);const fotosAv=k=>fotos.filter(f=>f.av===k);
  const sh=sheet(e.fazenda||e.produtor||'Ensaio',`
  <div class="hero"><div class="meta"><span class="pill">${esc(tipoNome(e.tipo))}</span></div><h2>${esc([e.fazenda,e.talhao&&('Talhão '+e.talhao)].filter(Boolean).join(' · ')||'Ensaio')}</h2>
    <div class="aka">${esc([e.produtor,e.cidade,e.cultura,e.data&&('implantado '+e.data)].filter(Boolean).join(' · '))}</div></div>
  <div class="box"><h3>Tratamentos</h3>${(e.trats||[]).map((t,i)=>`<div class="ens-trat"><i style="background:${CORES[i%CORES.length]}">${String.fromCharCode(65+i)}</i><span>${esc(t.nome)}</span></div>`).join('')}
    <button class="btn ghost" id="e-edit">Editar dados do ensaio</button></div>
  <div class="box"><h3>Local</h3>
    ${e.ponto?`<div class="ens-kpi"><div><span>Coordenada</span><b style="font-family:var(--f-mono);font-size:14px">${e.ponto.lat.toFixed(5)}, ${e.ponto.lon.toFixed(5)}</b></div><div><span>Área do perímetro</span><b>${e.area?n2(e.area)+' ha':'—'}</b></div></div>`:'<p class="muted">Marque o ponto do ensaio ou caminhe a borda da área com o celular.</p>'}
    ${e.perim&&e.perim.length>2?`<div style="margin-top:10px">${svgPoly(e.perim)}</div>`:''}
    <div id="e-walk"></div>
    <div class="btnrow"><button class="btn ghost" id="e-ponto">${e.ponto?'Atualizar ponto':'Marcar ponto atual'}</button><button class="btn ghost" id="e-borda">${e.perim?'Refazer perímetro':'Caminhar a borda'}</button></div></div>
  <div class="box"><h3>Avaliações · ${(e.avs||[]).length}</h3>
    ${(e.avs||[]).length?`<div class="ens-tl">${[...e.avs].reverse().map(a=>`<div class="ens-av"><h4>${esc(a.titulo)}<span>${esc(a.quando)}</span></h4>
      ${fotosAv(a.id).length?`<div class="ens-ph">${fotosAv(a.id).map(f=>`<img src="${fotoURL(f)}" alt="Foto da avaliação">`).join('')}</div>`:''}
      ${(a.notas||[]).some(x=>x)?`<div class="ens-notas">${a.notas.map((x,i)=>x?`<div><b>${esc(String.fromCharCode(65+i))}:</b> ${esc(x)}</div>`:'').join('')}</div>`:''}
      ${a.obs?`<p style="margin:8px 0 0;font-size:14px">${esc(a.obs)}</p>`:''}
      <button class="adminlink" data-avdel="${esc(a.id)}">remover avaliação</button></div>`).join('')}</div>`
    :'<p class="muted">Registre a implantação e cada visita com fotos, notas por tratamento e comentários.</p>'}</div>
  <div class="box"><h3>Resultado final (opcional)</h3><p class="muted">Ex.: produtividade em sc/ha de cada tratamento, para o relatório.</p>
    ${(e.trats||[]).map((t,i)=>`<label class="ens-l" style="margin-bottom:8px">${esc(String.fromCharCode(65+i)+' · '+t.nome)}<input data-res="${i}" value="${esc((e.res||[])[i]||'')}" placeholder="Ex.: 72 sc/ha"></label>`).join('')}
    <label class="ens-l">Conclusão do técnico<textarea id="e-conc" placeholder="Resumo do que o ensaio mostrou">${esc(e.conc||'')}</textarea></label></div>
  <p><button class="adminlink" id="e-del">Excluir este ensaio</button></p>
  <div class="ens-bot"><button class="btn" id="e-av">+ Nova avaliação</button><button class="btn ghost" id="e-pdf">Gerar relatório PDF</button></div>`);
  const salvaRes=async()=>{e.res=(e.trats||[]).map((_,i)=>sh.querySelector(`[data-res="${i}"]`).value.trim());e.conc=sh.querySelector('#e-conc').value.trim();await putE(e)};
  sh.querySelectorAll('[data-res],#e-conc').forEach(el=>el.addEventListener('change',salvaRes));
  sh.querySelector('#e-edit').onclick=()=>form(id);
  sh.querySelector('#e-av').onclick=()=>avaliar(id);
  sh.querySelector('#e-pdf').onclick=async()=>{await salvaRes();relatorio(id)};
  sh.querySelector('#e-del').onclick=async()=>{if(confirm('Excluir este ensaio e todas as fotos? Não dá para desfazer.')){await delE(id);fechar()}};
  sh.querySelectorAll('[data-avdel]').forEach(b=>b.onclick=async()=>{if(!confirm('Remover esta avaliação e as fotos dela?'))return;const k=b.dataset.avdel;e.avs=e.avs.filter(a=>a.id!==k);const fs=fotos.filter(f=>f.av===k);await tx('fotos','readwrite',s=>fs.forEach(f=>s.delete(f.id)));await putE(e);abrir(id)});
  sh.querySelector('#e-ponto').onclick=async ev=>{const b=ev.currentTarget;b.disabled=true;b.textContent='Buscando GPS…';try{e.ponto=await pos();await putE(e);abrir(id)}catch(err){alert('Não consegui pegar a localização. Confira se o GPS está ligado e se o Safrou tem permissão de localização.');b.disabled=false;b.textContent='Marcar ponto atual'}};
  sh.querySelector('#e-borda').onclick=()=>caminhar(e,sh);
}

/* ---------- perímetro caminhando ---------- */
function caminhar(e,sh){
  if(!navigator.geolocation){alert('GPS indisponível neste aparelho.');return}
  const box=sh.querySelector('#e-walk');const pts=[];let best=null;
  const draw=()=>{box.innerHTML=`<div class="ens-walk"><b>Gravando o perímetro…</b><br>Caminhe pela borda da área e volte ao ponto de início. Pontos: ${pts.length}${best?` · precisão ±${best} m`:''}${pts.length>2?` · área parcial ${n2(areaHa(pts))} ha`:''}
    ${pts.length>2?`<div style="margin-top:8px">${svgPoly(pts,320,160)}</div>`:''}
    <div class="btnrow"><button class="btn" id="w-ok" ${pts.length<3?'disabled':''}>Concluir</button><button class="btn ghost" id="w-cancel">Cancelar</button></div></div>`;
    box.querySelector('#w-ok').onclick=async()=>{parar();e.perim=pts.slice();e.area=+areaHa(pts).toFixed(3);if(!e.ponto){const P=proj(pts);e.ponto={lat:pts.reduce((s,p)=>s+p.lat,0)/pts.length,lon:pts.reduce((s,p)=>s+p.lon,0)/pts.length,acc:best}}await putE(e);abrir(e.id)};
    box.querySelector('#w-cancel').onclick=()=>{parar();box.innerHTML=''}};
  const parar=()=>{if(WATCH!==null){navigator.geolocation.clearWatch(WATCH);WATCH=null}};
  parar();draw();
  WATCH=navigator.geolocation.watchPosition(p=>{const c=p.coords;best=Math.round(c.accuracy);if(c.accuracy>30)return draw();const q={lat:c.latitude,lon:c.longitude};if(!pts.length||dist(pts[pts.length-1],q)>=4)pts.push(q);draw()},()=>{box.innerHTML='<p class="muted">Não consegui acessar o GPS. Confira a permissão de localização do Safrou.</p>'},{enableHighAccuracy:true,maximumAge:0,timeout:30000});
}

/* ---------- nova avaliação ---------- */
async function avaliar(id){
  const e=await getE(id);const novas=[];
  const sugest=(e.avs||[]).length?'':'Implantação';
  const sh=sheet('Nova avaliação',`
  <div class="box"><label class="ens-l">Título<input id="a-tit" value="${esc(sugest)}" placeholder="Ex.: Emergência, V4, R1, colheita"></label></div>
  <div class="box"><h3>Fotos</h3><div class="ens-ph" id="a-fotos"></div>
    <label class="btn ghost" style="display:block;text-align:center">+ Tirar ou escolher fotos<input type="file" id="a-file" accept="image/*" multiple hidden></label>
    <p class="muted">As fotos ficam com data, hora e GPS do momento em que a avaliação é salva.</p></div>
  <div class="box"><h3>Notas por tratamento (opcional)</h3>${(e.trats||[]).map((t,i)=>`<label class="ens-l" style="margin-bottom:8px">${esc(String.fromCharCode(65+i)+' · '+t.nome)}<input data-nota="${i}" placeholder="Ex.: vigor 8, controle 90%, estande 62 mil"></label>`).join('')}</div>
  <div class="box"><label class="ens-l">Comentários<textarea id="a-obs" placeholder="O que você observou nesta visita"></textarea></label></div>
  <div class="ens-bot"><button class="btn ghost" id="a-cancel">Cancelar</button><button class="btn" id="a-save">Salvar avaliação</button></div>`,()=>abrir(id));
  const drawF=()=>{sh.querySelector('#a-fotos').innerHTML=novas.map((f,i)=>`<div style="position:relative"><img src="${f.url}" alt="Foto ${i+1}"><button class="ens-x" data-fx="${i}" aria-label="Remover foto" style="position:absolute;top:2px;right:2px;background:rgba(255,255,255,.85);border-radius:50%;width:30px;height:30px">×</button></div>`).join('');
    sh.querySelectorAll('[data-fx]').forEach(b=>b.onclick=()=>{const [f]=novas.splice(+b.dataset.fx,1);URL.revokeObjectURL(f.url);drawF()})};
  sh.querySelector('#a-file').onchange=async ev=>{for(const file of ev.target.files){try{const c=await comprime(file);novas.push({...c,url:URL.createObjectURL(c.blob)})}catch(err){}}ev.target.value='';drawF()};
  sh.querySelector('#a-cancel').onclick=()=>abrir(id);
  sh.querySelector('#a-save').onclick=async ev=>{const b=ev.currentTarget;b.disabled=true;b.textContent='Salvando…';
    const g=await posLeve();const a={id:uid(),titulo:sh.querySelector('#a-tit').value.trim()||('Avaliação '+((e.avs||[]).length+1)),quando:agora(),gps:g,notas:(e.trats||[]).map((_,i)=>sh.querySelector(`[data-nota="${i}"]`).value.trim()),obs:sh.querySelector('#a-obs').value.trim()};
    for(const f of novas){await putF({id:uid(),ens:id,av:a.id,blob:f.blob,w:f.w,h:f.h,quando:a.quando,gps:g});URL.revokeObjectURL(f.url)}
    e.avs=(e.avs||[]).concat(a);await putE(e);abrir(id)};
}

/* ---------- relatório PDF (gerado no aparelho, sem internet) ---------- */
const CP={'€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159};
const enc=s=>{const o=[];for(const ch of String(s)){const c=ch.codePointAt(0);if(c<128)o.push(c);else if(CP[ch])o.push(CP[ch]);else if(c>=160&&c<256)o.push(c);else if(ch==='±')o.push(177);else o.push(63)}return o};
const pstr=s=>{const b=enc(s);let o='(';for(const c of b){if(c===40||c===41||c===92)o+='\\'+String.fromCharCode(c);else o+=String.fromCharCode(c)}return o+')'};
const wrap=(t,size,maxW)=>{const lim=Math.max(8,Math.floor(maxW/(size*.5)));const out=[];String(t||'').split('\n').forEach(par=>{let l='';par.split(/\s+/).forEach(w=>{if((l+' '+w).trim().length>lim){if(l)out.push(l);l=w}else l=(l+' '+w).trim()});out.push(l)});return out};
const hex=c=>{const n=parseInt(c.slice(1),16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255].map(x=>x.toFixed(3)).join(' ')};
async function gerarPDF(e,fotos){
  const W=595,H=842,M=40;const pages=[];let ops=[],y=H-M;const imgs=[];
  const page=()=>{if(ops.length)pages.push(ops.join('\n'));ops=[];y=H-M;ops.push(`0.12 0.48 0.24 rg 0 ${H-6} ${W} 6 re f`);rodape()};
  const rodape=()=>{ops.push(`BT /F1 8 Tf 0.4 0.45 0.42 rg ${M} 24 Td ${pstr('Relatório gerado pelo Safrou · '+agora()+' · Fotos com data, hora e GPS registrados no aparelho')} Tj ET`)};
  const need=h=>{if(y-h<M+20)page()};
  const text=(t,{size=10,bold=false,cor='#17251B',x=M,maxW=W-2*M,gap=1.35}={})=>{wrap(t,size,maxW).forEach(l=>{need(size*gap);y-=size*gap;ops.push(`BT /${bold?'F2':'F1'} ${size} Tf ${hex(cor)} rg ${x} ${y.toFixed(1)} Td ${pstr(l)} Tj ET`)})};
  const linha=()=>{need(10);y-=6;ops.push(`0.85 0.88 0.85 RG 0.8 w ${M} ${y} m ${W-M} ${y} l S`);y-=6};
  const titulo=t=>{need(30);y-=8;text(t,{size:13,bold:true,cor:'#1E7A3E'});y-=2};
  page();
  text('Relatório de ensaio de campo',{size:20,bold:true});
  text(tipoNome(e.tipo)+(e.cultura?' · '+e.cultura:''),{size:12,cor:'#1E7A3E',bold:true});
  y-=6;linha();
  [['Produtor',e.produtor],['Fazenda / talhão',[e.fazenda,e.talhao].filter(Boolean).join(' · ')],['Município',e.cidade],['Implantação',e.data],['Responsável',e.resp],['Objetivo',e.obj],
   ['Local',e.ponto?`${e.ponto.lat.toFixed(5)}, ${e.ponto.lon.toFixed(5)}`:''],['Área do perímetro',e.area?n2(e.area)+' ha':'']].filter(r=>r[1]).forEach(([k,v])=>{text(k,{size:8.5,cor:'#5B6B5F',bold:true});text(v,{size:11})});
  titulo('Tratamentos');(e.trats||[]).forEach((t,i)=>{need(16);y-=15;ops.push(`${hex(CORES[i%CORES.length])} rg ${M} ${y-2} 11 11 re f`);ops.push(`BT /F2 10 Tf 1 1 1 rg ${M+2.6} ${y} Td ${pstr(String.fromCharCode(65+i))} Tj ET`);ops.push(`BT /F1 11 Tf 0.09 0.15 0.11 rg ${M+18} ${y} Td ${pstr(t.nome)} Tj ET`)});
  if(e.perim&&e.perim.length>2){titulo('Perímetro');need(150);const P=proj(e.perim);const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]);const mx=Math.min(...xs),Mx=Math.max(...xs),my=Math.min(...ys),My=Math.max(...ys);const bw=240,bh=140;const k=Math.min(bw/((Mx-mx)||1),bh/((My-my)||1));y-=bh+6;
    ops.push(`0.89 0.94 0.87 rg ${M} ${y-4} ${bw+8} ${bh+8} re f`);ops.push('0.12 0.48 0.24 RG 2 w 0.12 0.48 0.24 rg');ops.push(P.map(([px,py],i)=>`${(M+4+(px-mx)*k).toFixed(1)} ${(y+(py-my)*k).toFixed(1)} ${i?'l':'m'}`).join(' ')+' h S');}
  const temRes=(e.res||[]).some(x=>x);if(temRes||e.conc){titulo('Resultado');if(temRes)(e.trats||[]).forEach((t,i)=>{if((e.res||[])[i])text(`${String.fromCharCode(65+i)} · ${t.nome}: ${e.res[i]}`,{size:11})});if(e.conc){y-=4;text('Conclusão do técnico',{size:8.5,cor:'#5B6B5F',bold:true});text(e.conc,{size:11})}}
  for(const a of (e.avs||[])){
    page();text(a.titulo,{size:16,bold:true,cor:'#1E7A3E'});text(a.quando+(a.gps?` · GPS ${a.gps.lat.toFixed(5)}, ${a.gps.lon.toFixed(5)}`:''),{size:9,cor:'#5B6B5F'});linha();
    if((a.notas||[]).some(x=>x)){text('Notas por tratamento',{size:8.5,cor:'#5B6B5F',bold:true});a.notas.forEach((n,i)=>{if(n)text(`${String.fromCharCode(65+i)} · ${(e.trats[i]||{}).nome||''}: ${n}`,{size:10.5})});y-=4}
    if(a.obs){text('Comentários',{size:8.5,cor:'#5B6B5F',bold:true});text(a.obs,{size:10.5});y-=4}
    const fs=fotos.filter(f=>f.av===a.id);const colW=(W-2*M-12)/2;let col=0,rowH=0;
    for(const f of fs){const bytes=new Uint8Array(await f.blob.arrayBuffer());const name='Im'+imgs.length;imgs.push({name,bytes,w:f.w,h:f.h});
      const h=Math.min(colW*f.h/f.w,300);const w=h*f.w/f.h;if(col===0){need(h+14);rowH=h}else rowH=Math.max(rowH,h);
      const x=M+col*(colW+12);ops.push(`q ${w.toFixed(1)} 0 0 ${h.toFixed(1)} ${x.toFixed(1)} ${(y-h).toFixed(1)} cm /${name} Do Q`);
      col++;if(col===2){col=0;y-=rowH+12}}
    if(col)y-=rowH+12;
  }
  pages.push(ops.join('\n'));
  // montagem do arquivo
  const parts=[];let len=0;const offs=[];const push=b=>{const u=typeof b==='string'?Uint8Array.from(b,c=>c.charCodeAt(0)&255):b;parts.push(u);len+=u.length};
  const objs=[];const add=fn=>{objs.push(fn);return objs.length};
  const nPages=pages.length;const catalog=1,pagesId=2,f1=3,f2=4;const imgIds={};let next=5;imgs.forEach(im=>imgIds[im.name]=next++);const pageIds=pages.map(()=>{const p=next++;const c=next++;return [p,c]});
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const obj=(id,body)=>{offs[id]=len;push(`${id} 0 obj\n`);if(typeof body==='string')push(body);else body.forEach(push);push('\nendobj\n')};
  obj(catalog,`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  obj(pagesId,`<< /Type /Pages /Count ${nPages} /Kids [${pageIds.map(p=>p[0]+' 0 R').join(' ')}] >>`);
  obj(f1,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(f2,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  imgs.forEach(im=>obj(imgIds[im.name],[`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`,im.bytes,'\nendstream']));
  const xo='<< '+imgs.map(im=>`/${im.name} ${imgIds[im.name]} 0 R`).join(' ')+' >>';
  pages.forEach((c,i)=>{const [p,cid]=pageIds[i];const bytes=Uint8Array.from(c,ch=>ch.charCodeAt(0)&255);
    obj(p,`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> /XObject ${xo} >> /Contents ${cid} 0 R >>`);
    obj(cid,[`<< /Length ${bytes.length} >>\nstream\n`,bytes,'\nendstream'])});
  const xref=len;const total=next;let xr=`xref\n0 ${total}\n0000000000 65535 f \n`;for(let i=1;i<total;i++)xr+=String(offs[i]||0).padStart(10,'0')+' 00000 n \n';
  push(xr+`trailer\n<< /Size ${total} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const out=new Uint8Array(len);let o=0;parts.forEach(p=>{out.set(p,o);o+=p.length});return out;
}
async function relatorio(id){
  const e=await getE(id);const fotos=await fotosDe(id);
  const btn=$('#e-pdf');if(btn){btn.disabled=true;btn.textContent='Gerando PDF…'}
  try{
    const pdf=await gerarPDF(e,fotos);
    const nome=('Ensaio '+[e.fazenda,e.talhao,e.data].filter(Boolean).join(' ')).replace(/[^\wÀ-ú -]/g,'').replace(/\s+/g,'_').slice(0,60)+'.pdf';
    const Cap=window.Capacitor,FS=Cap&&Cap.Plugins&&Cap.Plugins.Filesystem,SH=Cap&&Cap.Plugins&&Cap.Plugins.Share;
    if(FS&&SH&&Cap.isNativePlatform&&Cap.isNativePlatform()){
      let b='';for(let i=0;i<pdf.length;i+=0x8000)b+=String.fromCharCode.apply(null,pdf.subarray(i,i+0x8000));
      const r=await FS.writeFile({path:nome,data:btoa(b),directory:'CACHE'});
      await SH.share({title:'Relatório do ensaio',files:[r.uri],dialogTitle:'Enviar relatório'});
    }else{const u=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));const a=document.createElement('a');a.href=u;a.download=nome;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
  }catch(err){if(!/cancel/i.test(String(err&&err.message)))alert('Não consegui gerar o PDF: '+(err&&err.message||err))}
  finally{if(btn){btn.disabled=false;btn.textContent='Gerar relatório PDF'}}
}

window.ENSAIOS={render,stop:()=>{if(WATCH!==null){navigator.geolocation.clearWatch(WATCH);WATCH=null}},_gerarPDF:gerarPDF};
})();
