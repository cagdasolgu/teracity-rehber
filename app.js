"use strict";
const $=id=>document.getElementById(id), AY=window.REHBER_AYAR||{};
let db=null, BEN=null, RO=true, D={nodes:[],guides:[]}, UYE=[], BIL=[], GOR=[], sel=null, open=new Set(), kirli=false, sonYuk=0;

const uid=()=>crypto.randomUUID();
const fold=s=>s.toLocaleLowerCase("tr").replace(/ı/g,"i").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
function el(t,p,...c){const e=document.createElement(t);for(const k in p||{}){if(k==="on")e.onclick=p[k];else if(k in e)e[k]=p[k];else e.setAttribute(k,p[k])}e.append(...c.filter(x=>x!=null));return e}
let tt;function toast(m){$("toast").textContent=m;$("toast").hidden=false;clearTimeout(tt);tt=setTimeout(()=>$("toast").hidden=true,6000)}
// 10 ve daha uzun rakam dizileri (T.C. no, telefon, IBAN) ile e-postalar
const mask=s=>s.replace(/[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/g,"[gizlendi]").replace(/(?:TR ?)?\d(?:[ .\-()]{0,2}\d){9,}/gi,"[gizlendi]");
const tarih=t=>new Date(t).toLocaleString("tr-TR",{dateStyle:"medium",timeStyle:"short"});

function hata(e){
  const m=(e&&e.message)||String(e),c=e&&e.code;
  if(/^(KISISEL|SURUM):/.test(m))return m.replace(/^\w+: /,"");
  if(c==="invalid_credentials"||/Invalid login/i.test(m))return"E-posta veya parola yanlış.";
  if(c==="weak_password")return"Parola yeterince güçlü değil. Daha uzun bir parola seçin.";
  if(c==="same_password")return"Yeni parola eskisinden farklı olmalı.";
  if(c==="over_request_rate_limit")return"Çok fazla deneme yapıldı. Birkaç dakika sonra yeniden deneyin.";
  if(c==="23505")return"Aynı yerde bu adda bir menü zaten var.";
  if(c==="23514")return"Bilgi izin verilenden büyük veya geçersiz.";
  if(c==="42501")return"Bu işlem için yetkiniz yok.";
  if(/JWT|token/i.test(m))return"Oturumunuzun süresi doldu. Yeniden giriş yapın.";
  if(/fetch|network/i.test(m))return"Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.";
  return"İşlem tamamlanamadı: "+m}
async function q(p){const r=await p;if(r.error)throw r.error;return r.data}
// Düğmeyi işlem bitene kadar kilitler, hatayı gösterir.
const is=(f)=>async function(){this.disabled=true;try{await f()}catch(e){toast(hata(e))}finally{this.disabled=false}};
const guard=()=>{if(kirli&&!confirm("Kaydetmediğiniz değişiklikler silinecek. Devam edilsin mi?"))return false;kirli=false;return true};
const git=f=>()=>{if(guard())f()};
addEventListener("beforeunload",e=>{if(kirli)e.preventDefault()});

async function tum(t,c,sira="id"){const out=[];for(let i=0;;i+=1000){const d=await q(db.from(t).select(c).order(sira).range(i,i+999));out.push(...d);if(d.length<1000)return out}}
async function yukle(){
  const [m,y,r,b,u,gr]=await Promise.all([tum("rehber_menuler","id,ust_id,ad,sira,ekran"),tum("rehber_yayinlar","rehber_id,menu_id,baslik,birim,adimlar,sorunlar,tarih","rehber_id"),
    RO?[]:tum("rehber_rehberler","id,menu_id,baslik,birim,adimlar,sorunlar,durum,surum,guncelleme"),RO?[]:tum("rehber_bildirimler","id,rehber_id,mesaj,tarih,cozuldu"),BEN.rol==="yonetici"?tum("rehber_uyeler","user_id,email,ad,rol,aktif","user_id"):[],tum("rehber_gorseller","id,menu_id,noktalar,onayli,guncelleme")]);
  const mp=new Map(m.map(x=>[x.id,{id:x.id,name:x.ad,screen:x.ekran,sira:x.sira,children:[]}])),top=[];
  for(const x of m)(x.ust_id&&mp.get(x.ust_id)?mp.get(x.ust_id).children:top).push(mp.get(x.id));
  const s=a=>{a.sort((p,q)=>p.sira-q.sira||p.name.localeCompare(q.name,"tr"));a.forEach(n=>s(n.children))};s(top);
  const g=(x,id)=>({id,nodeId:x.menu_id,title:x.baslik,unit:x.birim,steps:x.adimlar,errors:x.sorunlar});
  const pub=new Map(y.map(x=>[x.rehber_id,{...g(x,x.rehber_id),tarih:x.tarih}]));
  D={nodes:top,guides:RO?[...pub.values()]:r.map(x=>({...g(x,x.id),durum:x.durum,surum:x.surum,tarih:x.guncelleme,pub:pub.get(x.id)||null}))};
  BIL=b.filter(x=>!x.cozuldu);UYE=u;GOR=gr;sonYuk=Date.now();
  if(sel&&!pathOf(sel))sel=null;render();
  const n=D.guides.filter(x=>x.durum==="onayda").length+BIL.length+(RO?0:GOR.filter(x=>!x.onayli).length);$("bIs").textContent="Onay ve bildirimler"+(n?" ("+n+")":"")}

/* ---------- HTML -> menü ağacı ---------- */
const SKIP=/^(SCRIPT|STYLE|SVG|IMG|INPUT|SELECT|TEXTAREA|NOSCRIPT|TEMPLATE|IFRAME|HEAD)$/i;
const SUB=/sub|child|collapse|dropdown|panel-body|accordion-(body|content)/i;
const clsOf=e=>e.getAttribute("class")||"", idOf=e=>e.getAttribute("id")||"";
const altMi=e=>SUB.test(clsOf(e))||/(Nodes|_children|submenu)$/i.test(idOf(e));
const iconEl=e=>/material-(icons|symbols)|badge/i.test(clsOf(e));
function clean(s){s=mask(s.replace(/[\u00a0\s]+/g," ").replace(/^[\s▸▶►▾▼›»+•\-]+|[\s▸▶►▾▼›»+•]+$/g,"").trim());return /[a-zçğıöşü]/i.test(s)&&s.length<=120?s:""}
function textOf(e,stop){let s="";for(const c of e.childNodes){if(c.nodeType===3)s+=c.data;else if(c.nodeType===1&&!SKIP.test(c.tagName)&&!iconEl(c)&&!(stop&&stop(c)))s+=" "+textOf(c,stop)}return s}
const hint=e=>clean(e.getAttribute("title")||e.getAttribute("aria-label")||"");
function fromLevels(a){const root=[],st=[];for(const [l,name] of a){if(!name)continue;const n={name,children:[]};while(st.length&&st[st.length-1][0]>=l)st.pop();(st.length?st[st.length-1][1].children:root).push(n);st.push([l,n])}return root}
function fromLi(scope){
  const kids=(e,out=[])=>{for(const c of e.children){if(SKIP.test(c.tagName))continue;if(c.tagName==="LI")out.push(c);else kids(c,out)}return out};
  const isList=c=>/^(UL|OL|LI)$/.test(c.tagName)||!!c.querySelector("li");
  const go=e=>{const out=[];for(const li of kids(e)){const ch=go(li),a=li.querySelector("a,button");const name=clean(textOf(li,isList))||(a&&a.closest("li")===li?hint(a):"")||hint(li);
    if(name)out.push({name,children:ch});
    else if(ch.length&&out.length&&!out[out.length-1].children.length)out[out.length-1].children=ch; else out.push(...ch)}return out};
  return go(scope)}
function fromAny(e){
  const out=[];let single=false;
  for(const c of e.childNodes){
    if(c.nodeType===3){const t=clean(c.data);if(t){out.push({name:t,children:[]});single=true}continue}
    if(c.nodeType!==1||SKIP.test(c.tagName)||iconEl(c))continue;
    let r;
    const atom=/^(A|BUTTON|SPAN|LABEL|H[1-6]|SUMMARY)$/.test(c.tagName)&&!c.querySelector("a,button,div,ul,table");
    if(atom){const t=clean(textOf(c))||hint(c);r=t?[{name:t,children:[]}]:[]}else r=fromAny(c);
    if(!r.length)continue;
    if(single&&out.length&&(r.length>1||(!atom&&altMi(c)))){out[out.length-1].children.push(...r);single=false}
    else{out.push(...r);single=r.length===1&&!r[0].children.length}
  }
  return out}
function dedupe(a){const m=new Map();for(const n of a){const k=n.name.toLocaleLowerCase("tr");if(m.has(k))m.get(k).children.push(...n.children);else m.set(k,n)}const r=[...m.values()];r.forEach(n=>n.children=dedupe(n.children));return r}
// Düz listelerde düzey bilgisi: aria-level, data-level, "level-2" sınıfı, ağaç girintisi veya iç boşluk
function duzey(e){
  for(const k of ["aria-level","data-level","data-depth","data-lvl"]){const v=parseInt(e.getAttribute(k),10);if(v>=0)return v}
  const m=clsOf(e).match(/(?:^|[\s_-])(?:level|lvl|depth|seviye|rtLevel)[-_]?(\d{1,2})(?=\s|$)/i);if(m)return+m[1];
  return null}
function fromDuz(b){
  let a=[...b.querySelectorAll("*")].map(e=>[duzey(e),e]).filter(x=>x[0]!==null);
  a=a.filter(x=>!a.some(y=>y!==x&&x[1].contains(y[1])));                       // yalnız en içtekiler
  if(a.length>1&&new Set(a.map(x=>x[0])).size>1)return fromLevels(a.map(([l,e])=>[l,clean(textOf(e))||hint(e)]));
  const el2=[...b.querySelectorAll("tr,li,div")].filter(e=>e.querySelector("[class*=elbow],[class*=indent]")&&!e.querySelector("tr,li"));
  const ic=el2.filter(e=>!el2.some(y=>y!==e&&e.contains(y)&&clean(textOf(y))));
  if(ic.length>1){const t=ic.map(e=>[e.querySelectorAll("[class*=elbow],[class*=indent]").length,clean(textOf(e))||hint(e)]).filter(x=>x[1]);if(new Set(t.map(x=>x[0])).size>1)return fromLevels(t)}
  const px=e=>{const m=(e.getAttribute("style")||"").match(/(?:padding|margin|text-indent)(?:-left)?\s*:\s*([\d.]+)(px|em|rem)/i);return m?+m[1]*(m[2]==="px"?1:16):null};
  let p=[...b.querySelectorAll("a,li,div,td,span")].map(e=>[px(e),e]).filter(x=>x[0]!==null);p=p.filter(x=>!p.some(y=>y!==x&&x[1].contains(y[1])));
  if(p.length>2&&new Set(p.map(x=>x[0])).size>1&&p.length>=b.querySelectorAll("a").length*.8)return fromLevels(p.map(([l,e])=>[l,clean(textOf(e))||hint(e)]));
  return null}
function agac(b){
  const ic=b.querySelector("li li");
  const kutu=document.implementation.createHTMLDocument("").body;kutu.append(b.cloneNode(true));
  return dedupe((!ic&&fromDuz(kutu))||(kutu.querySelector("li")&&/^(UL|OL)$/.test(b.tagName)?fromLi(kutu):karma(kutu)))}
// Liste ve listesiz başlıklar yan yanaysa (akordeon) ikisini birleştirir.
function karma(b){
  if(!b.querySelector("li"))return fromAny(b);
  const go=e=>{const out=[];let son=null;for(const c of e.childNodes){
    if(c.nodeType===3){const t=clean(c.data);if(t){son={name:t,children:[]};out.push(son)}continue}
    if(c.nodeType!==1||SKIP.test(c.tagName)||iconEl(c))continue;
    if(/^(UL|OL)$/.test(c.tagName)){const w=c.ownerDocument.createElement("div");w.append(c.cloneNode(true));const r=fromLi(w);if(son&&!son.children.length)son.children=r;else out.push(...r);son=null;continue}
    if(c.querySelector("ul,ol")){const r=go(c);if(son&&!son.children.length&&r.length&&(altMi(c)||r.length>1)&&!r.some(x=>x.children.length&&r.length===1)){son.children=r;son=null}else{out.push(...r);son=null}continue}
    const r=fromAny((()=>{const w=c.ownerDocument.createElement("div");w.append(c.cloneNode(true));return w})());
    if(r.length===1){son=r[0];out.push(son)}else if(r.length){if(son&&!son.children.length&&altMi(c))son.children=r;else out.push(...r);son=null}}
    return out};
  return go(b)}
const say=a=>{let c=0;walk(a,()=>c++);return c};
// Kopyalanan kodda ayrı duran menüleri bulur: [{ad, liste}]
function bolumler(h){
  const doc=new DOMParser().parseFromString(h,"text/html"),b=doc.body;
  const guclu=e=>e.tagName==="NAV"||/^(navigation|menu|menubar|tree)$/.test(e.getAttribute("role")||"")||(!altMi(e)&&/menu|nav|sidebar|side-bar|tree|accordion|left|(^|[_-])sol|Sol(?=[A-Z_-]|$)/i.test(idOf(e)));
  const yer=e=>{const k=idOf(e)+" "+clsOf(e);return/top|ust|üst|header|horiz|yatay/i.test(k)?"ust":/left|sol|side|vert|tree|dikey/i.test(k)?"sol":""};
  const ipucu=e=>guclu(e)||/(^|[\s_-])(main-?menu|menu|navbar|nav|sidebar|side-?menu|left-?menu|top-?menu|tree(view)?|accordion)(?=$|[\s_-])/i.test(clsOf(e));
  const ad2=e=>[...e.querySelectorAll("a,button,li,td,span")].filter(x=>clean(textOf(x))).length>1;
  const ayrik=a=>a.filter(x=>!a.some(y=>y!==x&&y.contains(x)));
  const bol=e=>{
    if(SKIP.test(e.tagName))return[];
    const liste=/^(UL|OL)$/.test(e.tagName);
    if(liste)return[e];
    if(ipucu(e)&&ad2(e)){const alt=ayrik([...e.querySelectorAll("*")].filter(x=>guclu(x)&&!x.closest("li")&&ad2(x)));if(alt.length<2||(guclu(e)&&new Set(alt.map(yer).filter(Boolean)).size<2))return[e]}
    const ch=[...e.children];
    if(ch.filter(c=>/^(UL|OL)$/.test(c.tagName)&&c.previousElementSibling&&!/^(UL|OL)$/.test(c.previousElementSibling.tagName)&&clean(textOf(c.previousElementSibling))).length>1)return[e];
    return ch.flatMap(bol)};
  const out=[];
  for(const e of bol(b)){const l=agac(e);if(say(l)>1)out.push({l,e})}
  // Aynı içerikli bölümler (ör. mobil kopya) bir kez gösterilir
  const gor=new Set(),tek=out.filter(x=>{const k=toText(x.l);if(gor.has(k))return false;gor.add(k);return true});
  return{b:tek.map(x=>x.l),cerceve:doc.querySelectorAll("iframe,frame").length||/<frame[\s>]/i.test(h)}}
function parseHtml(h){const b=new DOMParser().parseFromString(h,"text/html").body;return agac(b)}
// Yazıları "Metin 1" diye değiştirir; yalnız etiket düzeni kalır. Sorun bildirirken paylaşmak içindir.
function iskelet(h){
  const b=new DOMParser().parseFromString(h,"text/html").body;let n=0,out="";const izin=["role","aria-level","aria-expanded","data-level","data-depth"];
  const kim=s=>s.replace(/[^\w\s-]/g,"").replace(/\d{3,}/g,"#").slice(0,80);
  const go=(e,d)=>{if(out.length>60000||d>40)return;
    if(e.nodeType===3){if(e.data.trim())out+=" ".repeat(d)+"Metin "+(++n)+"\n";return}
    if(e.nodeType!==1||/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|META|LINK)$/i.test(e.tagName))return;
    let a="";if(idOf(e))a+=' id="'+kim(idOf(e))+'"';if(clsOf(e))a+=' class="'+kim(clsOf(e))+'"';for(const k of izin)if(e.hasAttribute(k))a+=" "+k+'="'+kim(e.getAttribute(k))+'"';
    const p=(e.getAttribute("style")||"").match(/(padding-left|margin-left|text-indent|display)\s*:\s*[\w.]+/gi);if(p)a+=' style="'+p.join(";")+'"';
    out+=" ".repeat(d)+"<"+e.tagName.toLowerCase()+a+">\n";if(/^svg$/i.test(e.tagName))return;
    const say2={};for(const c of e.childNodes){if(c.nodeType===1){const k=c.tagName;say2[k]=(say2[k]||0)+1;if(say2[k]>12){if(say2[k]===13)out+=" ".repeat(d+1)+"... aynı türden devam ediyor\n";continue}}go(c,d+1)}};
  for(const c of b.childNodes)go(c,0);return out}
const toText=(a,d=0)=>a.map(n=>"  ".repeat(d)+n.name+"\n"+toText(n.children,d+1)).join("");
function parseText(t){return dedupe(fromLevels(t.split(/\r?\n/).filter(l=>l.trim()).map(l=>{const w=l.replace(/\t/g,"  ").match(/^ */)[0].length;return[w,mask(l.trim())]})))}
/* ---------- ekran taslağı: yalnız alan, düğme, sekme ve sütun adları ---------- */
const TYPES={Alan:"f",Liste:"l",Kutu:"c","Düğme":"b",Sekme:"t","Sütun":"h"};
function parseScreen(h){
  const b=new DOMParser().parseFromString(h,"text/html").body,out=[],seen=new Set(),used=new Set();
  const grids=[...b.querySelectorAll("table")].filter(t=>[...t.rows].some(r=>r.cells.length>1&&[...r.cells].every(c=>c.tagName==="TH")&&!r.querySelector("input,select,textarea")));
  const headRow=t=>[...t.rows].find(r=>r.cells.length>1&&[...r.cells].every(c=>c.tagName==="TH"));
  const ctl="input,select,textarea,button";
  const add=(t,n)=>{n=clean(n||"").replace(/[\s:*]+$/,"");if(n&&n.length<=60&&!seen.has(t+n)){seen.add(t+n);out.push({t,n})}};
  const lab=(e,after)=>{
    if(e.id){const l=[...b.querySelectorAll("label")].find(x=>x.htmlFor===e.id);if(l&&clean(textOf(l)))return textOf(l)}
    const w=e.closest("label");if(w&&clean(textOf(w)))return textOf(w);
    if(e.getAttribute("aria-label"))return e.getAttribute("aria-label");
    let x=e;for(let i=0;i<4&&x&&x!==b;i++,x=x.parentElement)for(const dir of after?["nextSibling","previousSibling"]:["previousSibling"]){
      let q=x[dir];while(q&&!(q.nodeType===3?clean(q.data):q.nodeType===1&&(q.matches(ctl)||q.querySelector(ctl)||clean(textOf(q)))))q=q[dir];
      if(q){if(after)used.add(q);else if(used.has(q))return e.title||e.placeholder||"";if(q.nodeType===1&&(q.matches(ctl)||q.querySelector(ctl)))return e.title||e.placeholder||"";return q.nodeType===3?q.data:textOf(q)}}
    return e.title||e.placeholder||""};
  for(const e of b.querySelectorAll(ctl+",[role=button],[role=tab],a[class*=btn],a[class*=button],th")){
    const g=grids.find(t=>t.contains(e));
    if(g){if(e.tagName==="TH"&&e.parentElement===headRow(g))add("h",textOf(e));continue}
    if(e.tagName==="TH")continue;
    const ty=(e.getAttribute("type")||"").toLowerCase();
    if(e.getAttribute("role")==="tab")add("t",textOf(e));
    else if(e.tagName==="INPUT"&&/^(button|submit|reset)$/.test(ty))add("b",e.getAttribute("value")||e.title);
    else if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)){if(ty==="hidden")continue;if(/^(checkbox|radio)$/.test(ty))add("c",lab(e,true));else add(e.tagName==="SELECT"||e.getAttribute("role")==="combobox"?"l":"f",lab(e))}
    else add("b",textOf(e)||hint(e))}
  return out}
const tyName=t=>Object.keys(TYPES).find(k=>TYPES[k]===t);
const scrText=a=>(a||[]).map(x=>tyName(x.t)+": "+x.n).join("\n");
const scrParse=t=>t.split("\n").filter(l=>l.trim()).map(l=>{const m=l.match(/^\s*([^:]+):\s*(.+)$/),k=m&&Object.keys(TYPES).find(k=>fold(k)===fold(m[1].trim()));return k?{t:TYPES[k],n:mask(m[2].trim())}:{t:"f",n:mask(l.trim())}});
function findItem(step,scr){
  const s=fold(step);let best=-1;(scr||[]).forEach((x,i)=>{const f=fold(x.n);let k=s.indexOf(f);while(k>0&&/[a-z0-9]/.test(s[k-1]))k=s.indexOf(f,k+1);if(k>=0&&(best<0||f.length>scr[best].n.length||(f.length===scr[best].n.length&&x.t==="b"&&/bas|tikla/.test(s))))best=i});return best}


/* ---------- animasyon ---------- */
function play(n,g){
  const path=pathOf(n.id),scr=n.screen||[],steps=g.steps.split("\n").map(s=>s.trim()).filter(Boolean),hits=steps.map(s=>findItem(s,scr));
  const frames=[...path.map(x=>"Menüden “"+x.name+"” seçeneğine tıklayın."),...steps],M=path.length;
  let i=0,on=true,speed=1,timers=[],pos=[300,200];
  // Gerçek ekran görüntüsü varsa kullanılır: menü adımları üst menülerin veya ana ekranın görüntüsünde aranır.
  const nokta=(gs,ad,tam)=>{for(const g of gs){let j;if(tam){j=g.noktalar.findIndex(x=>fold(x.n)===fold(ad))}else j=findItem(ad,g.noktalar);if(j>=0)return{g,j}}return null};
  const kg=GOR.filter(g=>g.menu_id===n.id),ust=[...path.slice().reverse().flatMap(x=>GOR.filter(g=>g.menu_id===x.id)),...GOR.filter(g=>!g.menu_id)];
  const kare=path.map(x=>nokta(ust,x.name,true));let sonG=kg[0]||null;
  steps.forEach(t=>{const k=nokta(sonG?[sonG,...kg.filter(g=>g!==sonG)]:[],t);if(k)sonG=k.g;kare.push(k||(sonG?{g:sonG,j:-1}:null))});
  const im=el("img",{alt:""}),ig=el("div",{className:"ig",hidden:true},im);
  const wm=el("div",{className:"wm"}),ws=el("div",{className:"ws"}),cur=el("div",{id:"cur"});
  cur.innerHTML='<svg viewBox="0 0 26 26" width="26" height="26" aria-hidden="true"><path d="M1 1v19l5-4.6 3.4 7.6 3.6-1.6-3.4-7.4H17z" fill="#17231f" stroke="#fff" stroke-width="1.6"/></svg>';
  const win=el("div",{className:"win","aria-hidden":"true"},el("div",{className:"bar"},kare.some(Boolean)?"TeraCity ekranı, kişisel bilgiler kapatılmıştır":"Temsilî ekran, gerçek veri içermez"),el("div",{className:"wb"},wm,ws),ig,cur);
  const cap=el("div",{className:"cap","aria-live":"polite"}),bp=el("button",{className:"p",on(){if(i===frames.length-1&&!on){i=0;on=true}else on=!on;run()}});
  const sp=el("select",{"aria-label":"Hız",style:"width:auto",onchange(){speed=+sp.value}});for(const [v,t] of [[.6,"Yavaş"],[1,"Normal"],[1.6,"Hızlı"]])sp.append(el("option",{value:v},t));sp.value="1";
  const later=(f,ms)=>timers.push(setTimeout(f,ms/speed)),clear=()=>{timers.forEach(clearTimeout);timers=[]};
  const draw=done=>{ // done: tamamlanan adım sayısı
    const kr=kare[i];ig.hidden=!kr;wm.parentElement.hidden=!!kr;
    if(kr){const v=onbellek.get(kr.g.id+kr.g.guncelleme);if(im.src!==v)im.src=v;ig.querySelectorAll(".nk").forEach(x=>x.remove());let t=null;
      kr.g.noktalar.forEach((x,j)=>{const once=kare.slice(M,Math.max(M,done)).some(y=>y&&y.g===kr.g&&y.j===j),bu=j===kr.j;if(!once&&!bu)return;const dolu=once||(bu&&done>i);
        const e=el("div",{className:"nk"+(dolu&&/[fl]/.test(x.t)?" dolu":"")},dolu?(x.t==="f"?"Örnek":x.t==="l"?"Seçildi":x.t==="c"?"✓":""):"");e.style.cssText="left:"+x.x*100+"%;top:"+x.y*100+"%;width:"+x.w*100+"%;height:"+x.h*100+"%";ig.append(e);if(bu)t=e});
      return t}
    const k=Math.min(done,M);let tgt=null;wm.replaceChildren();ws.replaceChildren();
    const lvl=(a,d)=>{const at=a.indexOf(path[d]);const st=Math.max(0,Math.min(at-2,a.length-5));a.slice(st,st+5).forEach(x=>{const hit=x===path[d],e=el("div",{style:"margin-left:"+Math.min(d,5)*12+"px"},(x.children.length?(hit&&k>d?"▾ ":"▸ "):"")+x.name);wm.append(e);if(hit){if(k>d)e.className="done";if(i===d)tgt=e;if(k>d&&d+1<M)lvl(x.children,d+1)}})};
    lvl(D.nodes,0);
    if(k===M){ws.append(el("h4",{},n.name));const used=new Set(hits.slice(0,done-M)),mk=(t,f)=>scr.map((x,j)=>{if(!t.includes(x.t))return null;const e=f(x,used.has(j));if(i>=M&&hits[i-M]===j)tgt=e.querySelector(".bx")||e;return e}).filter(Boolean);
      const box=(c,a)=>{if(a.length)ws.append(el("div",{className:c},...a))},sp=(x,u)=>el("span",{className:u?"done":""},x.n);
      box("wt",mk("t",sp));
      box("fs",mk("flc",(x,u)=>x.t==="c"?el("div",{className:"fi"},(u?"☑ ":"☐ ")+x.n):el("div",{className:"fi"},el("b",{},x.n),el("div",{className:"bx"+(u?" done":"")},el("span",{},u?(x.t==="l"?"Seçildi":"Örnek"):""),x.t==="l"?"▾":""))));
      box("wbt",mk("b",sp));box("wc",mk("h",sp));
      if(!scr.length&&!RO)ws.append(el("p",{className:"mut"},"Bu ekranın alanları eklenmedi. “Ekran alanlarını ekle” ile ekleyin."))}
    if(tgt)for(const c of [wm,ws])if(c.contains(tgt)){const a=tgt.getBoundingClientRect(),b=c.getBoundingClientRect();if(a.bottom>b.bottom-10||a.top<b.top)c.scrollTop+=a.top-b.top-b.height/2}
    return tgt};
  const run=()=>{clear();cur.className="";win.style.setProperty("--mv",.9/speed+"s");
    bp.textContent=on?"Duraklat":i===frames.length-1?"Baştan oynat":"Oynat";
    cap.replaceChildren(el("strong",{},(i+1)+"/"+frames.length+"  "),frames[i]);
    const t=draw(i);
    if(t){t.classList.add("hot");const a=t.getBoundingClientRect(),b=win.getBoundingClientRect();pos=[a.left-b.left+Math.min(a.width*.5,70),a.top-b.top+a.height*.55]}
    requestAnimationFrame(()=>cur.style.transform="translate("+pos[0]+"px,"+pos[1]+"px)");
    later(()=>{if(t){draw(i+1);cur.className="hit"}},1000);
    if(on)later(()=>{if(i<frames.length-1){i++;run()}else{on=false;bp.textContent="Baştan oynat"}},Math.max(2300,1200+frames[i].length*55))};
  const jump=d=>{on=false;i=Math.max(0,Math.min(frames.length-1,i+d));run()};
  const miss=RO||(!scr.length&&!kg.length)?[]:steps.filter((s,j)=>{const k=kare[M+j];return k?k.j<0:hits[j]<0});
  P(el("h2",{},g.title),win,cap,el("div",{className:"row",style:"align-items:center"},el("button",{on:()=>jump(-1)},"Önceki"),bp,el("button",{on:()=>jump(1)},"Sonraki"),sp,el("button",{on:showNode},"Rehbere dön")),
    miss.length?el("p",{className:"note"},"İmleç şu adımlarda bir yere gitmez, çünkü adımda ekrandaki bir alanın adı geçmiyor: "+miss.join(" / ")):null);
  stopPlay=()=>{bitti=true;clear()};let bitti=false;
  const lazim=[...new Set(kare.filter(Boolean).map(k=>k.g))];if(!lazim.length)return run();
  cap.textContent="Ekran görüntüsü yükleniyor…";
  Promise.all(lazim.map(async g=>{const v=await gorselAl(g),x=new Image();x.src=v;await x.decode()})).then(()=>{if(!bitti)run()}).catch(e=>{if(!bitti){kare.fill(null);toast("Ekran görüntüsü yüklenemedi, temsilî ekran gösteriliyor.");run()}})}

/* ---------- ağaç ---------- */
function walk(a,f,p=[]){for(const n of a){const q=[...p,n];f(n,q);walk(n.children,f,q)}}
function pathOf(id){let r=null;walk(D.nodes,(n,p)=>{if(n.id===id)r=p});return r}
const guidesOf=id=>D.guides.filter(g=>g.nodeId===id);
const pathStr=p=>p.map(n=>n.name).join(" › ");
function render(){
  const words=fold($("q").value.trim()).split(/\s+/).filter(Boolean),only=!RO&&$("only").checked,filt=words.length||only;
  const by=new Map();for(const g of D.guides)by.set(g.nodeId,[...(by.get(g.nodeId)||[]),g]);
  const vis=new Set();let tot=0,done=0;
  walk(D.nodes,(n,p)=>{const g=by.get(n.id)||[],leaf=!n.children.length;if(leaf||g.length){tot++;if(g.length)done++}
    const hay=fold(pathStr(p)+" "+g.map(x=>[x.title,x.unit,x.steps,x.errors].join(" ")).join(" "));
    if(words.every(w=>hay.includes(w))&&(!only||(leaf&&!g.length)))p.forEach(x=>vis.add(x.id))});
  $("stat").textContent=!tot?"Harita henüz boş.":RO?D.guides.length+" işlem rehberi":tot+" ekranın "+done+" tanesinde rehber var";
  const ul=a=>{const u=el("ul");for(const n of a){if(filt&&!vis.has(n.id))continue;const o=filt||open.has(n.id),c=(by.get(n.id)||[]).length;
    u.append(el("li",{},el("div",{className:"n"},
      n.children.length?el("button",{className:"t","aria-label":(o?"Kapat: ":"Aç: ")+n.name,"aria-expanded":String(!!o),on(){open.has(n.id)?open.delete(n.id):open.add(n.id);render()}},o?"▾":"▸"):el("span",{className:"t"}),
      el("button",{className:"b","aria-current":String(sel===n.id),on:git(()=>{sel=n.id;open.add(n.id);render();showNode()})},n.name),
      c?el("span",{className:"k"},c+" rehber"):null),o&&n.children.length?ul(n.children):null))}return u};
  const t=ul(D.nodes);$("tree").replaceChildren(t.children.length?t:el("p",{className:"mut"},D.nodes.length?"Eşleşen menü yok. Daha kısa bir sözcük deneyin.":"Menüler eklenince burada görünür."))}
let stopPlay=()=>{};
const P=(...c)=>{stopPlay();stopPlay=()=>{};$("pane").replaceChildren(...c.filter(Boolean))};
const YON=()=>BEN.rol==="yonetici";
const row=(...c)=>el("div",{className:"row"},...c.filter(Boolean));
const fld=(id,label,node,help)=>{node.id=id;return[el("label",{htmlFor:id},label),help?el("div",{className:"mut"},help):null,node].filter(Boolean)};
const lines=s=>s.split("\n").map(x=>x.trim()).filter(Boolean);
const durumAd=g=>g.durum==="onayda"?"Onay bekliyor":g.durum==="yayinda"?"Yayında":g.pub?"Yayında, yeni taslak var":"Taslak";

function govde(p,g){return[el("ol",{},el("li",{},"Menüden sırasıyla girin: ",el("span",{className:"path"},pathStr(p))),...lines(g.steps).map(s=>el("li",{},s))),
  g.errors?el("div",{className:"note"},el("strong",{},"Sık karşılaşılan sorunlar"),...lines(g.errors).map(s=>el("div",{},s))):null].filter(Boolean)}

function showNode(){
  const p=pathOf(sel);if(!p)return showHome();const n=p[p.length-1];
  const gs=guidesOf(n.id).map(g=>el("article",{className:"g"},el("h3",{},g.title),
    RO?null:el("p",{className:"mut"},el("span",{className:"dr "+g.durum},durumAd(g))," Son değişiklik: "+tarih(g.tarih)),
    g.unit?el("p",{className:"mut"},"Birim: "+g.unit):null,...govde(p,g),
    g.pub&&g.durum!=="yayinda"?el("details",{className:"noprint"},el("summary",{},"Personelin şu an gördüğü sürüm"),el("strong",{},g.pub.title),...govde(p,g.pub)):null,
    row(el("button",{className:"p",on:()=>play(n,g)},"Animasyonu oynat"),
      RO?null:el("button",{on:()=>editGuide(n,g)},"Düzenle"),
      !RO&&g.durum==="taslak"?el("button",{on:is(async()=>{await durum(g,"onayda");toast("Rehber yöneticinin onayına gönderildi.")})},"Onaya gönder"):null,
      !RO&&YON()&&g.durum!=="yayinda"?el("button",{on:is(async()=>{await q(db.rpc("rehber_yayinla",{p_id:g.id,p_surum:g.surum}));await yenile();toast("Rehber yayımlandı. Personel artık bu sürümü görüyor.")})},"Yayımla"):null,
      !RO&&YON()&&g.durum==="onayda"?el("button",{on:is(async()=>{await durum(g,"taslak");toast("Rehber taslağa geri alındı.")})},"Taslağa geri al"):null,
      !RO&&YON()&&g.pub?el("button",{on:is(async()=>{if(!confirm("“"+g.title+"” yayından kaldırılsın mı? Personel göremeyecek, taslak kalacak."))return;await q(db.rpc("rehber_yayindan_kaldir",{p_id:g.id}));await yenile();toast("Yayından kaldırıldı.")})},"Yayından kaldır"):null,
      RO?null:el("button",{on:is(()=>showGecmis(n,g))},"Geçmiş"),
      g.pub||RO?el("button",{on:()=>showBildir(n,g)},"Hata bildir"):null,
      !RO&&YON()?el("button",{className:"d",on:is(async()=>{if(!confirm("“"+g.title+"” rehberi silinsin mi?"))return;await q(db.from("rehber_rehberler").delete().eq("id",g.id));await yenile();toast("Rehber silindi.")})},"Sil"):null)));
  P(el("p",{className:"path",style:"margin:0"},pathStr(p)),el("h2",{},n.name),
    ...(gs.length?gs:[el("p",{className:"mut"},n.children.length?"Bu bir menü grubu. İşlemler alt menülerinde.":RO?"Bu ekran için henüz rehber yayımlanmadı.":"Bu ekran için henüz rehber yazılmadı.")]),
    ...gorselKart(n.id),
    row(RO?null:el("button",{className:"p",on:()=>editGuide(n)},"Rehber ekle"),gs.length?el("button",{on:()=>print()},"Yazdır"):null,
      RO?null:el("button",{on:()=>editGorsel(n)},"Ekran görüntüsü ekle"),
      RO?null:el("button",{on:()=>editScreen(n)},n.screen.length?"Ekran alanlarını düzenle":"Ekran alanlarını ekle"),
      RO?null:el("button",{on:()=>showImport(n.id)},"Altına menü ekle"),
      RO?null:el("button",{on:is(async()=>{const s=prompt("Menünün yeni adı:",n.name);if(s&&s.trim()&&s.trim()!==n.name){await q(db.from("rehber_menuler").update({ad:s.trim()}).eq("id",n.id));await yenile()}})},"Adını değiştir"),
      !RO&&YON()&&n.children.length>1?el("button",{className:"d",on:()=>showTopluSil(n.id)},"Alt menüleri toplu sil"):null,
      !RO&&YON()?el("button",{className:"d",on:is(async()=>{const ids=new Set();walk([n],x=>ids.add(x.id));const c=D.guides.filter(g=>ids.has(g.nodeId)).length;
        if(!confirm("“"+n.name+"” ve altındaki "+(ids.size-1)+" menü ile "+c+" rehber silinsin mi? Bu işlem herkes için geçerli olur."))return;
        await q(db.from("rehber_menuler").delete().eq("id",n.id));sel=null;await yenile();toast("Menü silindi.")})},"Menüyü sil"):null))}
async function yenile(){await yukle();sel?showNode():showHome()}
async function durum(g,d){const r=await q(db.from("rehber_rehberler").update({durum:d}).eq("id",g.id).eq("surum",g.surum).select("id"));if(!r.length){await yenile();throw new Error("SURUM: Rehber bu arada başka biri tarafından değiştirildi. Güncel hali açıldı.")}await yenile()}

function editGuide(n,g,eski){
  const v=eski||g,a=el("input",{value:v?v.title:"",maxLength:200,placeholder:"Örnek: Yeni sicil kaydı açma"}),b=el("input",{value:v?v.unit:"",maxLength:200}),
    c=el("textarea",{rows:9,value:v?v.steps:""}),d=el("textarea",{rows:4,value:v?v.errors:""});
  const kaydet=dr=>is(async()=>{
    if(!a.value.trim()||!c.value.trim())return toast("İşlem adını ve en az bir adım yazın.");
    const raw={baslik:a.value.trim(),birim:b.value.trim(),adimlar:c.value.trim(),sorunlar:d.value.trim()},x={durum:dr};let m=false;for(const k in raw){x[k]=mask(raw[k]);m=m||x[k]!==raw[k]}
    if(g){const r=await q(db.from("rehber_rehberler").update(x).eq("id",g.id).eq("surum",g.surum).select("id"));
      if(!r.length)return toast("Siz yazarken başka biri bu rehberi değiştirdi. Metninizi kopyalayın, sonra rehberi yeniden açıp ekleyin.")}
    else await q(db.from("rehber_rehberler").insert({...x,menu_id:n.id}));
    kirli=false;await yenile();toast((dr==="onayda"?"Rehber onaya gönderildi.":"Taslak kaydedildi.")+(m?" Uzun numara veya e-posta gizlendi.":""))});
  P(el("p",{className:"path",style:"margin:0"},pathStr(pathOf(n.id))),el("h2",{},g?"Rehberi düzenle":"Yeni rehber"),
    g&&g.pub?el("p",{className:"mut"},"Personel, yeni sürüm onaylanana kadar yayındaki sürümü görmeye devam eder."):null,
    ...fld("gA","Personel ne yapmak istiyor?",a),...fld("gB","Birim (isteğe bağlı)",b),
    ...fld("gC","Adımlar",c,"Her satıra bir adım yazın. Menü yolu ilk adım olarak kendiliğinden eklenir."),
    ...fld("gD","Sık karşılaşılan sorunlar (isteğe bağlı)",d,"Her satıra bir sorun ve çözümünü yazın."),
    el("p",{className:"note"},"Ad, adres, sicil no, T.C. kimlik no veya borç bilgisi yazmayın."),
    row(el("button",{className:"p",on:kaydet("onayda")},"Kaydet ve onaya gönder"),el("button",{on:kaydet("taslak")},"Taslak olarak kaydet"),el("button",{on:git(showNode)},"Vazgeç")));
  for(const x of [a,b,c,d])x.oninput=()=>kirli=true;kirli=!!eski;a.focus()}

async function showGecmis(n,g){
  const r=await q(db.from("rehber_gecmis").select("id,tablo,islem,icerik,kisi_ad,tarih").eq("kayit_id",g.id).order("id",{ascending:false}).limit(100));
  const ad=x=>x.tablo==="rehber_yayinlar"?(x.islem==="insert"?"yayımladı":"yayındaki eski kopyayı kaldırdı"):x.islem==="insert"?"oluşturdu":x.icerik.durum==="onayda"?"onaya gönderdi":x.icerik.durum==="yayinda"?"onayladı":"taslak olarak kaydetti";
  P(el("h2",{},"Geçmiş: "+g.title),...r.map(x=>el("details",{className:"gc"},el("summary",{},tarih(x.tarih)+" · "+(x.kisi_ad||"Silinmiş kullanıcı")+" "+ad(x)),
    el("strong",{},x.icerik.baslik),el("ol",{},...lines(x.icerik.adimlar).map(s=>el("li",{},s))),x.icerik.sorunlar?el("p",{},x.icerik.sorunlar):null,
    row(el("button",{on:()=>editGuide(n,g,{title:x.icerik.baslik,unit:x.icerik.birim,steps:x.icerik.adimlar,errors:x.icerik.sorunlar})},"Bu sürümü düzenleyiciye al")))),
    row(el("button",{on:showNode},"Rehbere dön")))}

function showBildir(n,g){const t=el("textarea",{rows:4,maxLength:2000});
  P(el("h2",{},"Hata bildir: "+g.title),...fld("bM","Hangi adımda ne farklı?",t,"Kişisel bilgi yazmayın."),
    row(el("button",{className:"p",on:is(async()=>{if(t.value.trim().length<3)return toast("Sorunu kısaca yazın.");await q(db.from("rehber_bildirimler").insert({rehber_id:g.id,mesaj:mask(t.value.trim())}));kirli=false;if(!RO)await yukle();showNode();toast("Bildiriminiz iletildi.")})},"Gönder"),el("button",{on:git(showNode)},"Vazgeç")));t.oninput=()=>kirli=true;t.focus()}

function showIsler(){
  const ac=id=>git(()=>{const g=D.guides.find(x=>x.id===id);if(!g)return;sel=g.nodeId;pathOf(sel).forEach(x=>open.add(x.id));render();showNode()}),
    yer=g=>{const p=pathOf(g.nodeId);return p?pathStr(p):""},o=D.guides.filter(g=>g.durum==="onayda");
  P(el("h2",{},"Onay bekleyen rehberler"),...(o.length?o.map(g=>el("div",{className:"g"},el("strong",{},g.title),el("div",{className:"mut"},yer(g)),row(el("button",{on:ac(g.id)},"Aç ve incele")))):[el("p",{className:"mut"},"Onay bekleyen rehber yok.")]),
    el("h2",{style:"margin-top:32px"},"Onay bekleyen ekran görüntüleri"),...(GOR.some(x=>!x.onayli)?GOR.filter(x=>!x.onayli).map(x=>{const p=x.menu_id?pathOf(x.menu_id):null;return el("div",{className:"g"},el("strong",{},p?pathStr(p):"TeraCity ana ekranı"),row(el("button",{on:()=>{if(p){sel=x.menu_id;render();showNode()}else{sel=null;render();showHome()}}},"Aç ve incele")))}):[el("p",{className:"mut"},"Onay bekleyen görüntü yok.")]),
    el("h2",{style:"margin-top:32px"},"Hata bildirimleri"),...(BIL.length?BIL.map(b=>{const g=D.guides.find(x=>x.id===b.rehber_id)||{title:"",nodeId:""};return el("div",{className:"g"},el("strong",{},g.title),el("div",{className:"mut"},yer(g)+" · "+tarih(b.tarih)),el("p",{},b.mesaj),
      row(el("button",{on:ac(b.rehber_id)},"Rehberi aç"),el("button",{on:is(async()=>{await q(db.from("rehber_bildirimler").update({cozuldu:true}).eq("id",b.id));await yukle();showIsler()})},"Çözüldü")))}):[el("p",{className:"mut"},"Açık bildirim yok.")]))}

const ROL={okuyucu:"Okuyucu",yazar:"Yazar",yonetici:"Yönetici"};
const rolSec=v=>{const s=el("select");for(const k in ROL)s.append(el("option",{value:k},ROL[k]));s.value=v;return s};
async function kullaniciIslem(b){const r=await db.functions.invoke("kullanici",{body:b});if(r.error){let m;try{m=(await r.error.context.json()).hata}catch(_){}throw new Error(m?"SURUM: "+m:"fetch")}return r.data}
function parolaGoster(ad,parola){P(el("h2",{},"Geçici parola: "+ad),el("p",{className:"parola"},parola),el("p",{className:"note"},"Bu parola yalnız şimdi görünür. Personele elden veya telefonla iletin; ilk girişte yenisini seçmesi istenir."),row(el("button",{className:"p",on:showUye},"Kullanıcılara dön")))}
function showUye(){
  const e=el("input",{type:"email",autocomplete:"off"}),a=el("input",{maxLength:100}),r=rolSec("okuyucu");
  P(el("h2",{},"Kullanıcılar"),...UYE.slice().sort((x,y)=>x.ad.localeCompare(y.ad,"tr")).map(u=>{const ben=u.user_id===BEN.user_id,s=rolSec(u.rol);s.style.width="auto";s.setAttribute("aria-label",u.ad+" rolü");s.disabled=ben;
      const yaz=x=>async()=>{const d=await q(db.from("rehber_uyeler").update(x).eq("user_id",u.user_id).select("user_id"));if(!d.length)throw{code:"42501"};await yukle();showUye();toast("Kullanıcı güncellendi.")};
      s.onchange=is(()=>yaz({rol:s.value})());
      return el("div",{className:"g"},el("strong",{},u.ad+(ben?" (siz)":"")),el("div",{className:"mut"},u.email+(u.aktif?"":" · Erişimi kapalı")),
        row(s,ben?null:el("button",{on:is(async()=>{if(!confirm(u.ad+" için geçici parola oluşturulsun mu? Eski parolası geçersiz olur."))return;parolaGoster(u.ad,(await kullaniciIslem({islem:"parola",user_id:u.user_id})).parola)})},"Geçici parola ver"),
          ben?null:el("button",{className:u.aktif?"d":"",on:is(yaz({aktif:!u.aktif}))},u.aktif?"Erişimi kapat":"Erişimi aç")))}),
    el("h2",{style:"margin-top:32px"},"Kullanıcı ekle"),...fld("uA","Ad soyad",a),...fld("uE","İş e-postası",e),...fld("uR","Rol",r,"Okuyucu yalnız yayımlanan rehberleri görür. Yazar taslak yazar. Yönetici yayımlar ve kullanıcı ekler."),
    row(el("button",{className:"p",on:is(async()=>{const ad=a.value.trim();const d=await kullaniciIslem({islem:"ekle",email:e.value,ad,rol:r.value});await yukle();parolaGoster(ad,d.parola)})},"Kullanıcıyı ekle")))}

/* ---------- menü ve ekran ekleme ---------- */
async function menuYaz(kaynak,ust){ // yeni menüleri ekler, [eklenen sayısı, eski id -> yeni id]
  await yukle();
  const eski=new Set();walk(D.nodes,n=>eski.add(n.id));const es=new Map(),yeni=[];
  const p=ust?pathOf(ust):null;if(ust&&!p)throw new Error("SURUM: Seçtiğiniz üst menü silinmiş. Yeniden seçin.");
  const kat=(dst,src,ustId)=>src.forEach(s=>{let n=dst.find(x=>x.name.toLocaleLowerCase("tr")===s.name.toLocaleLowerCase("tr"));
    if(!n){n={id:uid(),name:s.name,screen:s.screen||[],children:[]};dst.push(n);yeni.push({id:n.id,ust_id:ustId,ad:n.name,sira:dst.length,ekran:n.screen})}
    if(s.id)es.set(s.id,n.id);kat(n.children,s.children,n.id)});
  kat(p?p[p.length-1].children:D.nodes,kaynak,ust||null);
  for(let i=0;i<yeni.length;i+=500)await q(db.from("rehber_menuler").insert(yeni.slice(i,i+500)));
  return[yeni.length,es]}
function showImport(parent){
  let ham="";
  const h=el("textarea",{rows:12,className:"code",spellcheck:false}),t=el("textarea",{rows:12,className:"code",spellcheck:false}),s=el("select"),sec=el("div",{id:"bolum"}),isk=el("div");
  s.append(el("option",{value:""},"En üst düzey"));walk(D.nodes,(n,p)=>s.append(el("option",{value:n.id},pathStr(p))));if(parent)s.value=parent;
  t.onkeydown=e=>{if(e.key==="Tab"&&!e.shiftKey){e.preventDefault();t.setRangeText("  ",t.selectionStart,t.selectionEnd,"end")}};t.oninput=()=>kirli=true;
  const cikar=()=>{
    if(!h.value.trim())return toast("Önce menünün HTML kodunu yapıştırın.");
    ham=h.value;h.value="";isk.replaceChildren();const {b,cerceve}=bolumler(ham),hep=parseHtml(ham);
    const koy=(l,btn)=>{t.value=toText(l);kirli=true;sec.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x===btn)))};
    const dug=(l,ad)=>{const x=el("button",{className:"bs","aria-pressed":"false",on:()=>koy(l,x)},el("strong",{},ad+" ("+say(l)+" menü)"),el("span",{className:"mut"},l.slice(0,4).map(n=>n.name).join(", ")+(l.length>4?"…":"")));return x};
    const liste=b.length>1?[...b.map((l,i)=>dug(l,(i+1)+". bölüm")),dug(hep,"Hepsi birlikte")]:[];
    sec.replaceChildren(...[
      cerceve?el("p",{className:"note"},"Bu kodda ayrı bir çerçeve (frame) var. Çerçevenin içindeki menü bu kopyada yoktur. İstediğiniz menünün tam üstüne sağ tıklayıp “İncele” deyin ve o çerçevenin içindeki satırı kopyalayın."):null,
      ...(liste.length?[el("p",{style:"margin:14px 0 6px"},el("strong",{},"Kodda "+b.length+" ayrı menü bölümü bulundu. "),"Yalnız almak istediğinize basın:"),...liste]:[]),
      row(el("button",{on:()=>{const x=el("textarea",{rows:10,className:"code",readOnly:true,value:iskelet(ham)});isk.replaceChildren(...fld("iK","Yazısız yapı",x,"Menü yanlış çıkıyorsa bu metni destek için paylaşabilirsiniz. Yazılar ve bağlantılar çıkarılmıştır; yine de göndermeden önce göz atın."),row(el("button",{on(){x.select();toast(document.execCommand("copy")?"Yapı kopyalandı.":"Kopyalanamadı. Metni seçip Ctrl+C yapın.")}},"Yapıyı kopyala")))}},"Menü yanlış mı çıktı?"))].filter(Boolean));
    if(liste.length){t.value="";kirli=false;toast("Birden fazla menü bulundu. Almak istediğiniz bölümü seçin.")}
    else{const l=b[0]||hep,c=say(l);t.value=toText(l);kirli=c>0;toast(c?c+" menü adı bulundu. Listeyi kontrol edin.":"Menü adı bulunamadı. Menünün tamamını saran öğeyi kopyalamayı deneyin.")}};
  P(el("h2",{},"Menü ekle"),
    el("ol",{},el("li",{},"TeraCity'de menü grubunu açın, işlem ekranına girmeyin."),el("li",{},"Almak istediğiniz menünün üstüne sağ tıklayıp “İncele”yi seçin."),
      el("li",{},"Açılan panelde fareyi satırların üstünde gezdirin. Sayfada yalnız o menü renklenince satıra sağ tıklayın: Kopyala › outerHTML'yi kopyala (Copy › Copy outerHTML)."),el("li",{},"Aşağıya yapıştırıp “Menü adlarını çıkar”a basın.")),
    el("p",{className:"note"},"Yalnız menü bölümünü kopyalayın. Yapıştırdığınız kod sunucuya gönderilmez; yalnız sağdaki listede kalan adlar kaydedilir."),
    el("div",{className:"two"},el("div",{},...fld("iH","1. Menünün HTML kodu",h),row(el("button",{className:"p",on:cikar},"Menü adlarını çıkar")),sec,isk),
      el("div",{},...fld("iT","2. Menü listesini kontrol edin",t),el("p",{className:"mut"},"Alt menüler iki boşluk içeriden başlar. Yanlış satırı düzeltin, kişi adı kaldıysa silin. Listeyi elle de yazabilirsiniz."))),
    ...fld("iS","3. Nereye eklensin?",s),
    row(el("button",{className:"p",on:is(async()=>{const r=parseText(t.value);if(!r.length)return toast("Önce menü listesini doldurun.");
      const [c]=await menuYaz(r,s.value||null);kirli=false;sel=s.value||null;if(sel)pathOf(sel).forEach(n=>open.add(n.id));await yukle();D.nodes.forEach(n=>open.add(n.id));render();sel?showNode():showHome();toast(c?c+" yeni menü eklendi.":"Bu menülerin hepsi haritada zaten vardı.")})},"Haritaya ekle"),el("button",{on:git(()=>sel?showNode():showHome())},"Vazgeç")))}
function showTopluSil(ust){ // yalnız yönetici; ust yoksa en üst düzey menüler
  const n=ust?pathOf(ust).pop():null,a=n?n.children:D.nodes,sc=new Set(),b=el("button",{className:"d",disabled:true},"Seçilenleri sil");
  const yaz=()=>{b.disabled=!sc.size;b.textContent=sc.size?sc.size+" menüyü sil":"Seçilenleri sil"};
  const kut=a.map(x=>{const c=el("input",{type:"checkbox",onchange(){c.checked?sc.add(x.id):sc.delete(x.id);yaz()}});return[c,x]});
  b.onclick=async()=>{const ids=new Set();walk(a.filter(x=>sc.has(x.id)),x=>ids.add(x.id));const g=D.guides.filter(x=>ids.has(x.nodeId)).length;
    if(!confirm(ids.size+" menü"+(g?" ve içlerindeki "+g+" rehber":"")+" silinecek. Bu işlem geri alınamaz ve herkes için geçerli olur. Devam edilsin mi?"))return;
    b.disabled=true;try{const l=[...sc];for(let i=0;i<l.length;i+=50)await q(db.from("rehber_menuler").delete().in("id",l.slice(i,i+50)));await yenile();toast("Seçilen menüler silindi.")}catch(e){toast(hata(e));yaz()}};
  P(el("h2",{},n?"“"+n.name+"” altındakileri sil":"Menüleri toplu sil"),el("p",{className:"mut"},"Seçtiğiniz menülerin alt menüleri ve rehberleri de silinir. Önce “Yedek indir” ile yedek alın."),
    row(el("button",{on(){kut.forEach(([c,x])=>{c.checked=true;sc.add(x.id)});yaz()}},"Hepsini seç"),el("button",{on(){kut.forEach(([c])=>c.checked=false);sc.clear();yaz()}},"Seçimi kaldır")),
    ...kut.map(([c,x])=>el("label",{className:"chk"},c,x.name+(x.children.length?" ("+say(x.children)+" alt menü)":""))),row(b,el("button",{on:()=>sel?showNode():showHome()},"Vazgeç")))}
function editScreen(n){
  const h=el("textarea",{rows:11,className:"code",spellcheck:false}),t=el("textarea",{rows:11,className:"code",spellcheck:false,value:scrText(n.screen)});t.oninput=()=>kirli=true;
  P(el("p",{className:"path",style:"margin:0"},pathStr(pathOf(n.id))),el("h2",{},"Ekran alanları"),
    el("p",{className:"note"},"Ekranı boşken açın; içinde vatandaş kaydı olmasın. Formu saran satırın HTML'ini kopyalayın. Kod sunucuya gönderilmez; alanlara yazılmış değerler ve tablo satırları alınmaz."),
    el("div",{className:"two"},el("div",{},...fld("sH","1. Ekranın HTML kodu",h),row(el("button",{className:"p",on(){const r=parseScreen(h.value);h.value="";if(r.length){t.value=scrText(r);kirli=true}toast(r.length?r.length+" öğe bulundu. Listeyi kontrol edin.":"Alan bulunamadı. Formun tamamını saran öğeyi kopyalayın veya listeyi elle yazın.")}},"Alanları çıkar"))),
      el("div",{},...fld("sT","2. Listeyi kontrol edin",t),el("p",{className:"mut"},"Her satır “Tür: Ad” biçimindedir. Türler: "+Object.keys(TYPES).join(", ")+". Kişisel bilgi kaldıysa silin."))),
    row(el("button",{className:"p",on:is(async()=>{await q(db.from("rehber_menuler").update({ekran:scrParse(t.value)}).eq("id",n.id));kirli=false;await yenile();toast("Ekran alanları kaydedildi.")})},"Kaydet"),el("button",{on:git(showNode)},"Vazgeç")))}
function showHome(){P(el("h2",{},"Ne yapmak istiyorsunuz?"),el("p",{},D.nodes.length?"Soldan işlemin adını arayın veya menüyü seçin.":RO?"Henüz rehber yayımlanmadı.":"Harita boş. “Menü ekle” ile başlayın veya eski araçtan aldığınız yedeği açın."),!RO&&YON()&&D.nodes.length?row(el("button",{className:"d",on:()=>showTopluSil()},"Menüleri toplu sil")):null,
    ...(RO?[]:[el("h2",{style:"margin-top:32px"},"TeraCity ana ekranı"),el("p",{className:"mut"},"Ana menünün göründüğü ekran görüntüsü. Menü adlarını işaretlerseniz imleç bütün rehberlerde menüye buradan girer."),...gorselKart(null),row(el("button",{on:()=>editGorsel(null)},"Ana ekran görüntüsü ekle"))]))}

/* ---------- ekran görüntüleri ---------- */
const onbellek=new Map(), NT={f:"Alan",l:"Liste",c:"Kutu",b:"Düğme",t:"Sekme",m:"Menü"};
async function gorselAl(g){const k=g.id+g.guncelleme;if(!onbellek.has(k))onbellek.set(k,(await q(db.from("rehber_gorseller").select("veri").eq("id",g.id).single())).veri);return onbellek.get(k)}
function gorselKart(menuId){
  return GOR.filter(g=>g.menu_id===menuId).map(g=>{const im=el("img",{alt:"Ekran görüntüsü",className:"kg"});gorselAl(g).then(v=>im.src=v).catch(()=>im.alt="Görüntü yüklenemedi");
    const n=menuId?pathOf(menuId).pop():null,don=()=>menuId?showNode():showHome();
    return el("figure",{className:"g",style:"margin:16px 0 0"},RO?null:el("p",{className:"mut"},el("span",{className:"dr "+(g.onayli?"yayinda":"onayda")},g.onayli?"Personel görüyor":"Onay bekliyor")," "+g.noktalar.length+" işaretli yer"),im,
      RO?null:row(el("button",{on:is(()=>editGorsel(n,g))},"Görüntüyü düzenle"),
        YON()&&!g.onayli?el("button",{on:is(async()=>{if(!confirm("Görüntüde kişi adı, T.C. kimlik no, adres, sicil veya borç bilgisi kalmadığını kontrol ettiniz mi?"))return;await q(db.from("rehber_gorseller").update({onayli:true}).eq("id",g.id));await yukle();don();toast("Görüntü onaylandı.")})},"Onayla"):null,
        el("button",{className:"d",on:is(async()=>{if(!confirm("Bu ekran görüntüsü silinsin mi?"))return;await q(db.from("rehber_gorseller").delete().eq("id",g.id));await yukle();don();toast("Görüntü silindi.")})},"Görüntüyü sil")))})}
async function editGorsel(n,g){
  const cv=el("canvas",{className:"cv"}),cx=cv.getContext("2d"),kap=el("div",{className:"cvk",hidden:true},cv),liste=el("div"),ar=el("div",{className:"row",hidden:true}),onay=el("input",{type:"checkbox"}),dos=el("input",{type:"file",accept:"image/png,image/jpeg,image/webp",hidden:true});
  let nk=g?g.noktalar.map(x=>({...x})):[],arac="kapat",geri=[],bas=null,var_=false;
  const adlar=el("datalist",{id:"ekAd"}),oner=n?[...n.screen,...n.children.map(c=>({t:"m",n:c.name}))]:D.nodes.map(c=>({t:"m",n:c.name}));for(const x of oner)adlar.append(el("option",{value:x.n}));
  const kutular=()=>{kap.querySelectorAll(".nk").forEach(x=>x.remove());nk.forEach((x,i)=>{const e=el("div",{className:"nk ed2"},String(i+1));e.style.cssText="left:"+x.x*100+"%;top:"+x.y*100+"%;width:"+x.w*100+"%;height:"+x.h*100+"%";kap.append(e)})};
  const ciz=()=>{kutular();liste.replaceChildren(...nk.map((x,i)=>{const a=el("input",{value:x.n,maxLength:60,placeholder:"Ekrandaki adı",oninput(){x.n=a.value;const o=oner.find(y=>y.n===a.value);if(o&&NT[o.t]){x.t=o.t;t.value=o.t}kirli=true}}),t=el("select",{onchange(){x.t=t.value;kirli=true}});a.setAttribute("list","ekAd");a.setAttribute("aria-label",(i+1)+". yerin adı");t.setAttribute("aria-label",(i+1)+". yerin türü");
      for(const k in NT)t.append(el("option",{value:k},NT[k]));t.value=x.t;return el("div",{className:"nl"},el("strong",{},(i+1)+"."),a,t,el("button",{className:"d",on(){nk.splice(i,1);kirli=true;ciz()}},"Sil"))}))};
  const sakla=()=>{geri.push([cx.getImageData(0,0,cv.width,cv.height),nk.map(x=>({...x}))]);if(geri.length>15)geri.shift()};
  const yukleG=async src=>{const im=new Image();im.src=src;await im.decode();const o=Math.min(1,1500/im.naturalWidth,1500/im.naturalHeight);cv.width=Math.round(im.naturalWidth*o);cv.height=Math.round(im.naturalHeight*o);cx.imageSmoothingQuality="high";cx.drawImage(im,0,0,cv.width,cv.height);geri=[];var_=true;kap.hidden=ar.hidden=son.hidden=false;ciz()};
  const dosya=async f=>{if(!f||!/^image\/(png|jpeg|webp)$/.test(f.type))return toast("PNG, JPG veya WEBP biçiminde bir görüntü seçin.");const u=URL.createObjectURL(f);try{nk=[];await yukleG(u);onay.checked=false;kirli=true;toast("Görüntü alındı. Önce kişisel bilgilerin üstünü kapatın.")}catch(e){toast("Görüntü açılamadı.")}finally{URL.revokeObjectURL(u)}};
  dos.onchange=()=>{dosya(dos.files[0]);dos.value=""};
  const yer=e=>{const r=cv.getBoundingClientRect(),s=v=>Math.max(0,Math.min(1,v));return[s((e.clientX-r.left)/r.width),s((e.clientY-r.top)/r.height)]};
  const sec=el("div",{className:"secim",hidden:true});kap.append(sec);
  const kare=e=>{const [x,y]=yer(e);return{x:Math.min(x,bas[0]),y:Math.min(y,bas[1]),w:Math.abs(x-bas[0]),h:Math.abs(y-bas[1])}};
  cv.onpointerdown=e=>{bas=yer(e);cv.setPointerCapture(e.pointerId);e.preventDefault()};
  cv.onpointermove=e=>{if(!bas)return;const k=kare(e);sec.hidden=false;sec.style.cssText="left:"+k.x*100+"%;top:"+k.y*100+"%;width:"+k.w*100+"%;height:"+k.h*100+"%"};
  cv.onpointercancel=()=>{bas=null;sec.hidden=true};
  cv.onpointerup=e=>{if(!bas)return;const k=kare(e);bas=null;sec.hidden=true;if(k.w*cv.width<6||k.h*cv.height<6)return;sakla();kirli=true;
    const X=Math.floor(k.x*cv.width),Y=Math.floor(k.y*cv.height),W=Math.ceil(k.w*cv.width),H=Math.ceil(k.h*cv.height);
    if(arac==="kapat"){cx.fillStyle="#5b6662";cx.fillRect(X,Y,W,H);onay.checked=false}
    else if(arac==="kirp"){if(W<100||H<60){geri.pop();return toast("Kırpılan alan çok küçük.")}const d=cx.getImageData(X,Y,W,H),ew=cv.width,eh=cv.height;cv.width=W;cv.height=H;cx.putImageData(d,0,0);nk=nk.map(p=>({...p,x:(p.x*ew-X)/W,y:(p.y*eh-Y)/H,w:p.w*ew/W,h:p.h*eh/H})).filter(p=>p.x>=0&&p.y>=0&&p.x+p.w<=1.001&&p.y+p.h<=1.001)}
    else nk.push({t:n?"b":"m",n:"",...k});
    ciz();if(arac==="isaret")liste.lastElementChild.querySelector("input").focus()};
  const at=(k,ad)=>{const b=el("button",{"aria-pressed":String(arac===k),className:"at",on(){arac=k;ar.querySelectorAll(".at").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))}},ad);return b};
  ar.append(at("kapat","Bilgiyi kapat"),at("isaret","Yer işaretle"),at("kirp","Kırp"),el("button",{on(){const x=geri.pop();if(!x)return toast("Geri alınacak işlem yok.");cv.width=x[0].width;cv.height=x[0].height;cx.putImageData(x[0],0,0);nk=x[1];ciz()}},"Geri al"));
  const kaydet=is(async()=>{
    if(!var_)return toast("Önce ekran görüntüsünü ekleyin.");if(nk.some(x=>!x.n.trim()))return toast("İşaretlediğiniz her yere ekrandaki adını yazın.");
    if(!onay.checked)return toast("Kişisel bilgi kalmadığını kontrol edip kutuyu işaretleyin.");
    let v="";for(const [t,k] of [["webp",.85],["webp",.7],["webp",.5],["jpeg",.7],["jpeg",.45]]){v=cv.toDataURL("image/"+t,k);if(v.startsWith("data:image/"+t)&&v.length<980000)break;v=""}if(!v)return toast("Görüntü çok büyük. Gereksiz bölümleri kırpıp yeniden deneyin.");
    const o=z=>Math.round(z*1e4)/1e4,x={veri:v,noktalar:nk.map(p=>({t:p.t,n:mask(p.n.trim()),x:o(p.x),y:o(p.y),w:o(p.w),h:o(p.h)})),onayli:YON()};
    if(g)await q(db.from("rehber_gorseller").update(x).eq("id",g.id));else await q(db.from("rehber_gorseller").insert({...x,menu_id:n?n.id:null}));
    kirli=false;await yukle();n?showNode():showHome();toast(YON()?"Ekran görüntüsü kaydedildi.":"Ekran görüntüsü yöneticinin onayına gönderildi.")});
  const son=el("div",{hidden:true},el("h3",{},"İşaretli yerler"),el("p",{className:"mut"},"“Yer işaretle” ile düğme ve alanların çevresini çizin, ekrandaki adını yazın. Rehber adımında bu ad geçince imleç oraya gider."),liste,adlar,
    el("label",{className:"chk",style:"margin-top:18px"},onay,"Görüntüde kişi adı, T.C. kimlik no, adres, sicil veya borç bilgisi kalmadığını kontrol ettim."),row(el("button",{className:"p",on:kaydet},"Görüntüyü kaydet")));
  P(el("h2",{},n?"Ekran görüntüsü: "+n.name:"TeraCity ana ekran görüntüsü"),
    el("ol",{},el("li",{},"TeraCity'de ekranı mümkünse boşken açın."),el("li",{},"Windows + Shift + S ile ekranı seçin."),el("li",{},"Bu sayfaya dönüp Ctrl + V'ye basın.")),
    el("p",{className:"note"},"Kapattığınız yerler tarayıcınızda silinir; sunucuya yalnız kapatılmış görüntü gider. Yöneticinin onayına kadar okuyucular göremez."),
    row(el("button",{on:()=>dos.click()},"Dosyadan seç"),dos,el("button",{on:git(()=>n?showNode():showHome())},"Vazgeç")),ar,kap,son);
  const yap=e=>{const f=[...(e.clipboardData?e.clipboardData.items:[])].find(x=>x.kind==="file"&&x.type.startsWith("image/"));if(f){e.preventDefault();if(var_&&!confirm("Yeni görüntü şu ankinin yerine geçsin mi?"))return;dosya(f.getAsFile())}};
  document.addEventListener("paste",yap);stopPlay=()=>document.removeEventListener("paste",yap);
  if(g)await yukleG(await gorselAl(g))}

/* ---------- yedek ---------- */
function yedekAl(){const s=a=>a.map(n=>({id:n.id,name:n.name,screen:n.screen,children:s(n.children)}));
  const a=el("a",{href:URL.createObjectURL(new Blob([JSON.stringify({nodes:s(D.nodes),guides:D.guides.map(({id,nodeId,title,unit,steps,errors,durum})=>({id,nodeId,title,unit,steps,errors,durum}))},null,1)],{type:"application/json"})),download:"teracity-rehber-yedek.json"});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
async function yedekAc(f){let j;try{j=JSON.parse(await f.text());if(!Array.isArray(j.nodes)||!Array.isArray(j.guides))throw 0}catch(_){return toast("Bu dosya bir harita yedeği değil.")}
  if(!confirm("Yedekteki menüler haritaya eklenecek, rehberler taslak olarak gelecek. Var olanlar silinmez. Devam edilsin mi?"))return;
  const [c,es]=await menuYaz(j.nodes,null);
  const yeni=j.guides.filter(g=>es.has(g.nodeId)&&!D.guides.some(x=>x.nodeId===es.get(g.nodeId)&&x.title===g.title)).map(g=>({menu_id:es.get(g.nodeId),baslik:mask(g.title),birim:mask(g.unit||""),adimlar:mask(g.steps),sorunlar:mask(g.errors||"")}));
  for(let i=0;i<yeni.length;i+=200)await q(db.from("rehber_rehberler").insert(yeni.slice(i,i+200)));
  sel=null;await yenile();toast(c+" menü ve "+yeni.length+" rehber eklendi.")}

/* ---------- giriş ---------- */
function ekran(g){$("giris").hidden=!g;$("ust").hidden=$("ana").hidden=g}
function girisForm(msg){BEN=null;kirli=false;D={nodes:[],guides:[]};stopPlay();ekran(true);
  const e=el("input",{type:"email",autocomplete:"username",required:true}),p=el("input",{type:"password",autocomplete:"current-password",required:true}),b=el("button",{className:"p",type:"submit"},"Giriş yap"),m=el("p",{className:"note",hidden:!msg,role:"alert"},msg||"");
  $("giris").replaceChildren(el("form",{className:"card",async onsubmit(x){x.preventDefault();b.disabled=true;m.hidden=true;try{await q(db.auth.signInWithPassword({email:e.value.trim(),password:p.value}));await basla()}catch(h){m.textContent=hata(h);m.hidden=false}finally{b.disabled=false}}},
    el("h1",{},"TeraCity İşlem Rehberi"),m,...fld("lE","İş e-postası",e),...fld("lP","Parola",p),row(b),el("p",{className:"mut"},"Hesabınız yoksa veya parolanızı unuttuysanız rehber yöneticisine başvurun.")));e.focus()}
function parolaForm(zorunlu){if(zorunlu)ekran(true);
  const a=el("input",{type:"password",autocomplete:"new-password",minLength:10,required:true}),c=el("input",{type:"password",autocomplete:"new-password",required:true}),m=el("p",{className:"note",hidden:true,role:"alert"}),b=el("button",{className:"p",type:"submit"},"Parolayı kaydet");
  const f=el("form",{className:zorunlu?"card":"",async onsubmit(x){x.preventDefault();const h=t=>{m.textContent=t;m.hidden=false};if(a.value!==c.value)return h("İki parola aynı değil.");b.disabled=true;
      try{await q(db.auth.updateUser({password:a.value,data:{parola_degis:false}}));if(zorunlu)await basla();else showHome();toast("Parolanız değişti.")}catch(e){h(hata(e))}finally{b.disabled=false}}},
    el("h2",{},zorunlu?"Yeni parolanızı belirleyin":"Parola değiştir"),m,...fld("pA","Yeni parola",a,"En az 10 karakter."),...fld("pC","Yeni parola (tekrar)",c),row(b,zorunlu?null:el("button",{type:"button",on:showHome},"Vazgeç")));
  zorunlu?$("giris").replaceChildren(f):P(f);a.focus()}
async function basla(){
  const {data}=await db.auth.getUser();if(!data||!data.user)return girisForm();
  if(data.user.user_metadata&&data.user.user_metadata.parola_degis)return parolaForm(true);
  BEN=await q(db.from("rehber_uyeler").select("user_id,ad,rol,aktif").eq("user_id",data.user.id).maybeSingle());
  if(!BEN||!BEN.aktif){await db.auth.signOut({scope:"local"});return girisForm("Hesabınızın erişimi kapalı. Rehber yöneticisine başvurun.")}
  RO=BEN.rol==="okuyucu";document.querySelectorAll(".ed").forEach(x=>x.hidden=RO);document.querySelectorAll(".yo").forEach(x=>x.hidden=!YON());$("ben").textContent=BEN.ad+" · "+ROL[BEN.rol];
  sel=null;open=new Set();$("q").value="";await yukle();D.nodes.forEach(n=>open.add(n.id));render();ekran(false);showHome()}

$("bImport").onclick=git(()=>showImport());$("bIs").onclick=git(is(async()=>{await yukle();showIsler()}).bind($("bIs")));$("bUye").onclick=git(is(async()=>{await yukle();showUye()}).bind($("bUye")));
$("bSave").onclick=yedekAl;$("bLoad").onclick=git(()=>$("file").click());
$("file").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(f)try{await yedekAc(f)}catch(h){toast(hata(h));yukle().catch(()=>{})}};
$("bPar").onclick=git(()=>parolaForm(false));$("bCik").onclick=git(async()=>{await db.auth.signOut({scope:"local"});girisForm()});
$("bYen").onclick=git(is(async()=>{await yenile();toast("Güncellendi.")}).bind($("bYen")));
$("q").oninput=render;$("only").onchange=render;
addEventListener("focus",()=>{if(BEN&&Date.now()-sonYuk>60000)yukle().catch(()=>{})});
if(!AY.url||!AY.key){ekran(true);$("giris").replaceChildren(el("div",{className:"card"},el("h1",{},"Kurulum tamamlanmadı"),el("p",{},"config.js dosyasına Supabase adresini ve açık anahtarı yazın.")))}
else{ // Oturum yalnız bu sekmede tutulur; ortak bilgisayarda sekme kapanınca biter.
  db=supabase.createClient(AY.url,AY.key,{auth:{storage:sessionStorage,detectSessionInUrl:false}});
  db.auth.onAuthStateChange(ev=>{if(ev==="SIGNED_OUT"&&BEN)setTimeout(()=>girisForm("Oturumunuz kapandı."),0)});
  basla().catch(e=>girisForm(hata(e)))}
