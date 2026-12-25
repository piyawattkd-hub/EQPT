(()=>{
'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const nowT=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())};
const addDays=(s,n)=>{const [y,m,d]=s.split('-').map(Number);const t=new Date(y,m-1,d+n);return t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())};
const thD=s=>{if(!s)return'';const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('th-TH-u-ca-buddhist',{day:'numeric',month:'short',year:'numeric'})};
const thLong=s=>{if(!s)return'';const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('th-TH-u-ca-buddhist',{day:'numeric',month:'long',year:'numeric'})};
const be=s=>Number(s.slice(0,4))+543;
const uid=()=>Math.random().toString(36).slice(2,9);

const CFG=window.EQPT_CONFIG||{},LSK='eqpt-state-v1',FB=CFG.firebase&&CFG.firebase.apiKey?CFG.firebase:null,COLS=['items','loans','dmg','bookings','reqs'];
const OWN=(CFG.owners||[]).map(x=>String(x).toLowerCase());
let MYROLE='',ROLES={},NAMES={},rolesOk=false,rolesDenied=false,migrated=false;
let mode=FB?'fb':'local',fb=null,user=null,ACC={emails:[],admins:[]},last={items:{},loans:{},dmg:{},bookings:{},reqs:{}},lastMeta='',unsubs=[];
let S={sample:false,updated:0,version:0,seq:{},items:[],loans:[],dmg:[],bookings:[],reqs:[]};
function normalize(){if(S.master)applyMaster(S.master);S.items=S.items||[];S.loans=S.loans||[];S.bookings=S.bookings||[];S.reqs=S.reqs||[];S.seq=S.seq||{};if(!S.dmg){S.dmg=[];S.loans.forEach(l=>l.ret&&l.lines.forEach(x=>{if(x.cond==='dmg'||x.cond==='lost')S.dmg.push({id:uid(),item:x.item,loan:l.id,type:x.cond==='dmg'?'ชำรุด':'สูญหาย',detail:x.detail||l.ret.note||'',date:l.ret.date,by:l.ret.staff,status:'รอตัดจำหน่าย'})}))}}
normalize();

const IX=()=>{const m={};S.items.forEach(i=>m[i.id]=i);return m};let IM=IX();
const item=id=>IM[id]||{name:'(ลบแล้ว)',asset:'',cat:'',energy:'',status:'',cond:''};
const findItem=raw=>{const a=(raw.match(/^\d{6,}/)||[])[0];if(a)return (S.items.find(i=>i.asset===a)||{}).id;const n=S.items.filter(i=>avail(i.id)>0&&(i.name===raw));return n[0]&&n[0].id};
const out=id=>S.loans.filter(l=>!l.ret).reduce((a,l)=>a+l.lines.filter(x=>x.item===id).reduce((b,x)=>b+x.qty,0),0);
const lost=id=>S.loans.filter(l=>l.ret).reduce((a,l)=>a+l.lines.filter(x=>x.item===id&&x.cond==='lost').reduce((b,x)=>b+x.qty,0),0);
let AVX='';const hold=id=>(S.reqs||[]).filter(r=>r.status==='pending'&&r.id!==AVX).reduce((a,r)=>a+(r.lines||[]).filter(x=>x.item===id).reduce((b,x)=>b+(+x.qty||0),0),0);
const avail=id=>{const i=IM[id];return !i||i.status!=='พร้อมให้ยืม'||i.cond!=='พร้อมใช้'?0:Math.max(0,i.qty-out(id)-lost(id)-hold(id))};
const itemState=i=>out(i.id)?'ถูกยืม':i.status!=='พร้อมให้ยืม'?i.status:i.cond!=='พร้อมใช้'?i.cond:'พร้อมให้ยืม';
const EI={'ไฟฟ้า':'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>','แบตเตอรี่':'<rect x="3" y="7" width="16" height="10" rx="1.5"/><path d="M21 10.5v3M7 10v4M10.5 10v4"/>','น้ำมันเชื้อเพลิง':'<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>','ก๊าซ / แก๊สเชื้อเพลิง':'<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-1.5-2-1.5-3C7 10 6 12.5 6 15a6 6 0 0 0 6 6z"/>','ไม่ต้องใช้พลังงาน':'<path d="M14.5 5.5a4 4 0 0 0-5.3 5.3L3.5 16.5a1.8 1.8 0 0 0 2.5 2.5l5.7-5.7a4 4 0 0 0 5.3-5.3l-2.6 2.6-2.4-.6-.6-2.4z"/>'};
const ico=n=>EI[n]?`<svg class="ei" viewBox="0 0 24 24" aria-hidden="true">${EI[n]}</svg>`:'';
const CAT_TH={Z210:'เครื่องมือและอุปกรณ์ช่าง',Z900:'ทรัพย์สินมูลค่าต่ำ/เครื่องมือย่อย',Z160:'เครื่องใช้สำนักงานและอุปกรณ์ทั่วไป'};
const CAT_DEF={...CAT_TH},EN_DEF=['ไม่ต้องใช้พลังงาน','ไฟฟ้า','แบตเตอรี่','น้ำมันเชื้อเพลิง','ก๊าซ / แก๊สเชื้อเพลิง'],UN_DEF=['เครื่อง','ตัว','อัน','ชุด','เส้น','ถัง','คัน','หลัง'],RM_DEF=[{id:'ws1',name:'ห้อง Workshop',loc:'',cap:0}];
/* หน่วยนับ: เดาจากชื่ออุปกรณ์ (ใช้เติมค่าเริ่มต้น แก้ได้ภายหลัง) */
const UN_RULES=[['ชุด',/^ชุด|ชุดเครื่องมือ|ชุดเชื่อม|ชุด ?\d+ ?ดอก|Socket set|ชุดสาย|ชุดบาน|\/ชุด|เหล็กส่ง|\+อุปกรณ์|พร้อมอุปกรณ์|โครงสร้างบูธ|นั่งร้าน/i],['คัน',/รถเข็น|รถยก/],['หลัง',/เต็นท์/],['ถัง',/ถังดับเพลิง|ถังแก๊ส|ท่อบรรจุก๊าซ/],['เครื่อง',/^เครื่อง|กบไส.*(makita|power)|ปั๊มลม|ปั้มลม|ปั๊มสูบ/i],['เส้น',/ท่อลม|สายไฟ|ปลั๊กพ่วง/],['อัน',/บันได|ค้อน|HAMMER|คีม|กรรไกร|ฉาก|ระดับน้ำ|ประแจ|ปากกาจับ|ชแลง|หน้ากาก|มือจับ|ไม้บรรทัด|ปากกาตัด|สายวัด|เวอร์เนียร์|Vernier|เกจ์|โฮนซอร์|กาพ่น|กบไส|สิ่ว/i],['ตัว',/โต๊ะ|มอเตอร์|พัดลม|ปืน|รอก|สปอร์ตไลท์|โคมไฟ|เตาแก๊ส/i]];
const guessUnit=n=>{n=String(n||'');const r=UN_RULES.find(([,re])=>re.test(n));return r?r[0]:'เครื่อง'};
const uL=i=>(i&&i.unit)||'ชิ้น';
let MASTER={depts:[],staffs:[],cats:{...CAT_DEF},energy:[...EN_DEF],units:[...UN_DEF],rooms:RM_DEF.map(r=>({...r}))},MS_META=null;
function applyMaster(m){m=m||{};MASTER={depts:Array.isArray(m.depts)?m.depts:[],staffs:Array.isArray(m.staffs)?m.staffs:[],cats:m.cats&&typeof m.cats==='object'?m.cats:{...CAT_DEF},energy:Array.isArray(m.energy)&&m.energy.length?m.energy:[...EN_DEF],units:Array.isArray(m.units)&&m.units.length?m.units:[...UN_DEF],rooms:Array.isArray(m.rooms)&&m.rooms.length?m.rooms:RM_DEF.map(r=>({...r})),notify:Array.isArray(m.notify)?m.notify:[]};MS_META=m.updatedBy?{by:m.updatedBy,at:m.updatedAt}:null;Object.keys(CAT_TH).forEach(k=>delete CAT_TH[k]);Object.assign(CAT_TH,MASTER.cats)}
const catL=c=>{const n=CAT_TH[String(c||'').trim().toUpperCase()];return n?`${c} · ${n}`:String(c||'')};
const SP={'จำหน่ายแล้ว':'p-late','งดให้ยืม':'p-dmg','พร้อมให้ยืม':'p-done','ถูกยืม':'p-open','ชำรุด':'p-dmg','ส่งซ่อม':'p-dmg','สูญหาย':'p-late'};
const status=l=>l.ret?(l.lines.some(x=>x.cond==='dmg'||x.cond==='lost')?'dmg':'done'):(l.due<today()?'late':'open');
const ST={open:['ยืมอยู่','p-open'],late:['เกินกำหนด','p-late'],done:['คืนแล้ว','p-done'],dmg:['คืน-มีชำรุด/สูญหาย','p-dmg']};
const pill=l=>{const s=ST[status(l)];return `<span class="pill ${s[1]}">${s[0]}</span>`};
const lineTxt=l=>l.lines.map(x=>`${esc(item(x.item).name)}${x.qty>1?' × '+x.qty+' '+esc(uL(item(x.item))):''} <span class="mono muted" style="font-size:12px">${esc(item(x.item).asset)}</span>`).join('<br>');
const lateDays=l=>{const [y,m,d]=l.due.split('-').map(Number),[a,b,c]=today().split('-').map(Number);return Math.round((new Date(a,b-1,c)-new Date(y,m-1,d))/864e5)};

function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('on'),2600)}

const me=()=>(user&&user.email||'').toLowerCase();
function myRole(){if(mode!=='fb'){try{return localStorage.getItem('eqpt-demo-role')||'admin'}catch(e){return'admin'}}const e=me();if(!e)return'';if(OWN.includes(e))return'admin';if(MYROLE)return MYROLE;
 if(rolesDenied){if((ACC.admins||[]).some(x=>String(x).toLowerCase()===e))return'admin';return'staff'}return''}
function isAdm(){return myRole()==='admin'}
function isStaff(){const r=myRole();return r==='admin'||r==='staff'}
const ROLE_TH={req:'ผู้ขอใช้',manager:'ผู้จัดการ',staff:'เจ้าหน้าที่ส่วนคลังสินค้า',admin:'ผู้ดูแลระบบ'};
function isReq(){return myRole()==='req'}
function reqUI(){return document.body.classList.contains('rqv')}
function isMgr(){return myRole()==='manager'}
function applyRole(){document.body.classList.toggle('ro',isMgr());document.body.classList.toggle('rq',isReq());document.body.classList.toggle('ad',isStaff());if(isMgr()&&['#borrow','#return'].includes(location.hash))location.hash='overview';const st=isStaff();const ia=$('#iAdd');if(ia)ia.hidden=!st;const a=isAdm(),l=document.querySelector('#nav a[href="#design"]');if(l)l.hidden=!a;const ls=document.querySelector('#nav a[href="#settings"]');if(ls)ls.hidden=!st;if(!st&&location.hash==='#settings')location.hash='overview';const p=$('#fbPanel');if(p)p.hidden=!a;if(!a&&location.hash==='#design')location.hash='overview'}
function applyRoleNav(){if(typeof syncNav==='function')syncNav()}
function syncLabel(){applyRole();
 const e=$('#sync');if(e){e.textContent=mode==='fb'?(user?myName():'ยังไม่ได้เข้าสู่ระบบ'):'โหมดสาธิต — ข้อมูลเก็บในเบราว์เซอร์นี้';e.title=mode==='fb'&&user?user.email:''}
 const led=document.querySelector('.led');if(led)led.style.background=mode==='fb'?(user?'#3ddc84':'#ff5c4d'):'#f2b705';
 $('#signOut').hidden=!(mode==='fb'&&user);
 const st=$('#fbState');if(st)st.textContent=mode==='fb'?'Firebase · '+(FB.projectId||''):'โหมดสาธิต (ยังไม่ได้ตั้งค่า Firebase)';
 $('#accBox').hidden=mode!=='fb';{const ub=$('#usrBtn');if(ub)ub.hidden=mode!=='fb'}
}
function localLoad(){try{return JSON.parse(localStorage.getItem(LSK)||'null')}catch(e){return null}}
function localSave(){try{localStorage.setItem(LSK,JSON.stringify(S))}catch(e){}}
const emptyState=()=>({sample:false,updated:0,seq:{},items:[],loans:[],dmg:[],bookings:[],reqs:[]});
let rt=0;function refresh(){clearTimeout(rt);rt=setTimeout(()=>{IM=IX();render();syncLabel()},40)}
const LDR_T0=Date.now();let ldrOff=false;
function loader(show,msg){const l=$('#ldr');if(!l)return;if(msg)$('#ldrMsg').textContent=String(msg).replace(/[…\.]+$/,'');if(show){ldrOff=false;l.hidden=false;l.classList.remove('out');return}if(ldrOff)return;ldrOff=true;setTimeout(()=>{if(!ldrOff)return;l.classList.add('out');setTimeout(()=>{if(ldrOff)l.hidden=true},460)},Math.max(0,900-(Date.now()-LDR_T0)))}
function busy(on){const b=$('#busy');if(b)b.hidden=!on}
function gate(show,msg,canOut){if(show&&/^กำลัง/.test(msg||'')){loader(true,msg);$('#gate').hidden=true;return}loader(false);const g=$('#gate');g.hidden=!show;if(msg)$('#gMsg').textContent=msg;$('#gIn').hidden=!!canOut;$('#gOut').hidden=!canOut}
async function boot(){
 if(!FB){loader(true,'กำลังโหลดข้อมูล');S=localLoad()||await (await fetch('data/demo.json',{cache:'no-store'})).json();normalize();IM=IX();render();syncLabel();loader(false);return}
 gate(true,'กำลังเชื่อมต่อฐานข้อมูล…',false);$('#gIn').hidden=true;
 try{
  const base='https://www.gstatic.com/firebasejs/10.12.2/';
  const [A,AU,FS]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
  const app=A.initializeApp(FB),auth=AU.getAuth(app),db=(()=>{try{return FS.initializeFirestore(app,{localCache:FS.persistentLocalCache({tabManager:FS.persistentMultipleTabManager()})})}catch(e){return FS.getFirestore(app)}})();fb={AU,FS,auth,db};
  AU.getRedirectResult(auth).catch(()=>{});
  AU.onAuthStateChanged(auth,u=>{user=u;unsubs.forEach(f=>f());unsubs=[];S=emptyState();IM=IX();render();syncLabel();
   if(!u){gate(true,'เข้าสู่ระบบด้วยบัญชี Google ที่ได้รับสิทธิ์ใช้งาน',false);return}
   gate(true,'กำลังโหลดข้อมูล…',false);$('#gIn').hidden=true;listen()});
 }catch(e){console.error(e);gate(true,'เชื่อมต่อ Firebase ไม่สำเร็จ: '+(e.message||e),false)}
}
function denied(err){console.error(err);if(err&&err.code==='permission-denied'){gate(true,'บัญชี '+(user&&user.email)+' ยังไม่ได้รับสิทธิ์ใช้งานระบบ'+(CFG.mailUrl?' — ระบบแจ้งผู้ดูแลทางอีเมลแล้ว':' กรุณาติดต่อผู้ดูแล'),true);if(!reqSent){reqSent=true;mail('request');writeReq()}}else toast('อ่านข้อมูลไม่สำเร็จ: '+(err.code||err.message))}
const RECENT_DAYS=90;let LSET={open:{},recent:{},old:{}},oldLoaded=false;
const loanSort=(a,b)=>(a.date+a.no).localeCompare(b.date+b.no);
function applyLoans(){const all=Object.assign({},LSET.old,LSET.recent,LSET.open);S.loans=Object.values(all).sort(loanSort);last.loans={};for(const k in all)last.loans[k]=JSON.stringify(all[k]);refresh();updOld()}
function updOld(){const b=$('#loadOld');if(!b)return;b.hidden=mode!=='fb'||oldLoaded;const n=$('#oldNote');if(n)n.textContent=mode==='fb'&&!oldLoaded?`แสดงใบยืมที่ยังไม่คืน และใบยืมย้อนหลัง ${RECENT_DAYS} วัน`:''}
async function loadOld(){const {FS,db}=fb;const b=$('#loadOld');b.disabled=true;b.textContent='กำลังโหลด…';
 try{const snap=await FS.getDocs(FS.query(FS.collection(db,'loans'),FS.where('date','<',addDays(today(),-RECENT_DAYS))));LSET.old={};snap.forEach(d=>{LSET.old[d.id]=d.data()});oldLoaded=true;applyLoans();renderReport();toast('โหลดใบยืมเก่าแล้ว '+snap.size+' ใบ')}
 catch(e){toast('โหลดไม่สำเร็จ: '+(e.code||e.message))}b.disabled=false;b.textContent='โหลดใบยืมเก่ากว่า '+RECENT_DAYS+' วัน'}
function listen(){
 const {FS,db}=fb;let ok=0;const seen=()=>{if(++ok===COLS.length+2){gate(false);psStart();seenSync()}};LSET={open:{},recent:{},old:{}};
 const sorter={items:(a,b)=>(+a.no||0)-(+b.no||0),loans:(a,b)=>(a.date+a.no).localeCompare(b.date+b.no),dmg:(a,b)=>(a.date||'').localeCompare(b.date||''),bookings:(a,b)=>(a.d1+a.t1).localeCompare(b.d1+b.t1),reqs:(a,b)=>String(a.at).localeCompare(String(b.at))};
 const since=addDays(today(),-RECENT_DAYS);
 [['open',FS.query(FS.collection(db,'loans'),FS.where('ret','==',null))],['recent',FS.query(FS.collection(db,'loans'),FS.where('date','>=',since))]].forEach(([k,q])=>{let first=true;unsubs.push(FS.onSnapshot(q,snap=>{LSET[k]={};snap.forEach(d=>{LSET[k][d.id]=d.data()});applyLoans();if(first){first=false;seen()}},denied))});
 ['items','dmg','bookings','reqs'].forEach(c=>{let first=true;unsubs.push(FS.onSnapshot(FS.collection(db,c),snap=>{const arr=[],m={};snap.forEach(d=>{const v=d.data();arr.push(v);m[d.id]=JSON.stringify(v)});arr.sort(sorter[c]);S[c]=arr;last[c]=m;refresh();if(first){first=false;seen()}},denied))});
 let first=true;unsubs.push(FS.onSnapshot(FS.doc(db,'meta','state'),d=>{const v=d.exists()?d.data():{};S.seq=v.seq||{};lastMeta=JSON.stringify(S.seq);refresh();if(first){first=false;seen()}},denied));
 unsubs.push(FS.onSnapshot(FS.doc(db,'roles',me()),d=>{MYROLE=d.exists()?String(d.data().role||''):'';rolesDenied=false;refresh();renderAccess();route()},e=>{if(e.code==='permission-denied'){rolesDenied=true;refresh();renderAccess();route()}}));
 unsubs.push(FS.onSnapshot(FS.collection(db,'roles'),s=>{ROLES={};NAMES={};s.forEach(d=>{const v=d.data();ROLES[d.id]=v.role||'manager';NAMES[d.id]=String(v.name||'')});rolesOk=true;renderAccess();migrate();try{syncLabel()}catch(e){}},()=>{rolesOk=false}));
 unsubs.push(FS.onSnapshot(FS.collection(db,'presence'),s=>{PRES={};s.forEach(d=>{PRES[d.id]=d.data()});renderPres()},()=>{}));
 unsubs.push(FS.onSnapshot(FS.query(FS.collection(db,'logins'),FS.orderBy('at','desc'),FS.limit(50)),s=>{LOGINS=s.docs.map(d=>d.data());renderLogins()},()=>{}));
 unsubs.push(FS.onSnapshot(FS.doc(db,'master','lists'),d=>{applyMaster(d.exists()?d.data():null);refresh()},()=>{}));
 unsubs.push(FS.onSnapshot(FS.doc(db,'meta','backup'),d=>{LASTBK=d.exists()?d.data():null;bkLoaded=true;renderBk()},()=>{}));
 unsubs.push(FS.onSnapshot(FS.collection(db,'requests'),s=>{REQS={};s.forEach(d=>{REQS[d.id]=d.data()});renderReqs()},()=>{REQS={};renderReqs()}));
 unsubs.push(FS.onSnapshot(FS.doc(db,'config','access'),d=>{ACC=d.exists()?Object.assign({emails:[],admins:[]},d.data()):{emails:[],admins:[]};renderAccess()},()=>{}));
}
async function save(msg){
 if(mode==='fb'&&isMgr()){toast('บัญชีผู้จัดการดูข้อมูลได้อย่างเดียว');return}
 S.updated=Date.now();IM=IX();render();
 if(mode!=='fb'){localSave();toast(msg);return}
 if(!user){toast('กรุณาเข้าสู่ระบบก่อน');return}
 const {FS,db}=fb,ops=[];
 const stamp={updatedBy:me(),updatedAt:new Date().toISOString()};
 for(const c of COLS){const cur={};(S[c]||[]).forEach(o=>{const s=JSON.stringify(o);cur[o.id]=1;if(last[c][o.id]!==s)ops.push([c,o.id,Object.assign(JSON.parse(s),stamp)])});for(const id in last[c])if(!cur[id])ops.push([c,id,null])}
 if(JSON.stringify(S.seq||{})!==lastMeta)ops.push(['meta','state',{seq:S.seq||{}}]);
 if(!ops.length){toast(msg);return}
 $('#sync').textContent='กำลังบันทึก…';busy(true);
 try{for(let i=0;i<ops.length;i+=400){const b=FS.writeBatch(db);ops.slice(i,i+400).forEach(([c,id,v])=>v?b.set(FS.doc(db,c,id),v):b.delete(FS.doc(db,c,id)));await b.commit()}ops.forEach(([c,id,v])=>{if(c==='loans'&&LSET.old[id]){if(v)LSET.old[id]=v;else delete LSET.old[id]}});audit(msg,ops.map(o=>o[0]+'/'+o[1]));toast(msg)}
 catch(e){console.error(e);toast('บันทึกไม่สำเร็จ: '+(e.code==='permission-denied'?'ไม่มีสิทธิ์':e.message))}
 busy(false);syncLabel();
}
/* ---------- users (config/access) ---------- */
function syncNotify(){if(mode!=='fb'||!isAdm()||!rolesOk||!MS_META)return;const L=[...new Set([...OWN,...Object.entries(ROLES).filter(([e,r])=>r==='staff'||r==='admin').map(([e])=>e)])].sort();if(JSON.stringify(L)!==JSON.stringify([...(MASTER.notify||[])].sort())){MASTER.notify=L;saveMaster('ปรับรายชื่อผู้รับแจ้งเตือนคำขอ').catch(()=>{})}}
function renderAccess(){applyRole();applyRoleNav();refreshAccUI();migrate();try{syncNotify()}catch(e){}renderReqs();renderBk();renderPres();if(location.hash==='#design'&&!mqLoaded&&isAdm()&&CFG.mailUrl)loadQuota();
 const box=$('#accList');if(!box)return;
 if(!rolesOk){box.innerHTML='<p class="muted" style="margin:0">ระบบสิทธิ์แบบใหม่ยังไม่เปิดใช้ — กรุณา Publish กฎ Firestore ฉบับล่าสุด (ดู README) จากนั้นรายชื่อเดิมจะถูกย้ายมาให้อัตโนมัติ</p>';return}
 const list=Object.entries(ROLES).filter(([e])=>!OWN.includes(e)).sort((a,b)=>a[0].localeCompare(b[0]));
 box.innerHTML=OWN.map(e=>`<div class="acc"><input class="acc-n" data-accname="${esc(e)}" value="${esc(NAMES[e]||'')}" placeholder="ใส่ชื่อ-สกุล (ภาษาไทย)" aria-label="ชื่อผู้ใช้ ${esc(e)}" maxlength="100" autocomplete="off"><span class="mono acc-e">${esc(e)}</span><span class="pill" style="align-self:center">เจ้าของระบบ</span></div>`).join('')+list.map(([e,r])=>`<div class="acc"><input class="acc-n" data-accname="${esc(e)}" value="${esc(NAMES[e]||'')}" placeholder="ใส่ชื่อ-สกุล" aria-label="ชื่อผู้ใช้ ${esc(e)}" maxlength="100" autocomplete="off"><span class="mono acc-e">${esc(e)}</span><select data-accrole="${esc(e)}" aria-label="บทบาท" style="width:auto;min-height:38px">${['req','manager','staff','admin'].map(k=>`<option value="${k}"${k===r?' selected':''}>${ROLE_TH[k]}</option>`).join('')}</select><button class="btn g s" data-accdel="${esc(e)}" type="button">ลบ</button></div>`).join('')||'<p class="muted" style="margin:0">ยังไม่มีรายชื่อ (เจ้าของโปรเจกต์ใช้งานได้เสมอ)</p>';
}
function refreshAccUI(){const ml=$('#accMailL');if(ml)ml.style.display=CFG.mailUrl?'flex':'none';const s=$('#myRole');if(s)s.textContent=mode==='fb'&&user?`บัญชีนี้: ${NAMES[me()]?NAMES[me()]+' · ':''}${user.email} · ${ROLE_TH[myRole()]||'-'}`:''}
async function mail(action,extra){const url=CFG.mailUrl;if(mode!=='fb'||!url||!user)return {ok:false,skipped:true};
 try{const idToken=await user.getIdToken();const r=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(Object.assign({action,idToken},extra||{}))});return await r.json()}catch(e){return {ok:false,error:e.message}}}
let reqSent=false;
/* ---------- presence (heartbeat 60s) ---------- */
let PRES={},LOGINS=[],psOn=false,psLastInput=Date.now(),psLastWrite=0,psState='',psPage='',psTimer=0;const PS_SINCE=new Date().toISOString();
const VIEW_TH={users:'ผู้มีสิทธิ์ใช้งาน',overview:'ภาพรวม',borrow:'ออกใบยืม',return:'รับคืน',records:'ทะเบียนใบยืม',report:'รายงาน',items:'ทะเบียนอุปกรณ์',damaged:'ชำรุด/รอจำหน่าย',settings:'ตั้งค่าทั่วไป',design:'System Admin'};
function devStr(){const u=navigator.userAgent;const tab=/iPad|Tablet/i.test(u)||(/Android/i.test(u)&&!/Mobile/i.test(u))||(navigator.maxTouchPoints>1&&/Macintosh/.test(u));const mob=!tab&&/Mobi|iPhone|Android/i.test(u);
 const os=/Windows/.test(u)?'Windows':/iPhone|iPad|iOS/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1)?'iOS':/Mac OS X/.test(u)?'macOS':/Android/.test(u)?'Android':/Linux/.test(u)?'Linux':'อื่นๆ';
 const br=/Edg\//.test(u)?'Edge':/OPR\//.test(u)?'Opera':/Chrome\//.test(u)?'Chrome':/Firefox\//.test(u)?'Firefox':/Safari\//.test(u)?'Safari':'เบราว์เซอร์';
 return `${tab?'แท็บเล็ต':mob?'มือถือ':'คอมพิวเตอร์'} · ${os} · ${br}`}
async function psWrite(state,force){if(mode!=='fb'||!user||!psOn)return;const page=(location.hash||'#overview').slice(1);const now=Date.now();
 if(!force&&state===psState&&page===psPage&&now-psLastWrite<55000)return;psState=state;psPage=page;psLastWrite=now;
 try{const {FS,db}=fb;await FS.setDoc(FS.doc(db,'presence',me()),{email:me(),name:String(myName()).slice(0,100),at:new Date().toISOString(),since:PS_SINCE,state,page:String(VIEW_TH[page]||page).slice(0,40),device:devStr().slice(0,80)})}catch(e){console.warn('presence',e.code||e)}}
function psTick(){const st=document.visibilityState==='visible'&&Date.now()-psLastInput<120000?'active':'idle';psWrite(st,false)}
function psStart(){if(psOn||mode!=='fb'||!user)return;psOn=true;
 try{const {FS,db}=fb;FS.addDoc(FS.collection(db,'logins'),{email:me(),name:String(myName()).slice(0,100),at:new Date().toISOString(),device:devStr().slice(0,80)}).catch(()=>{})}catch(e){}
 psWrite('active',true);psTimer=setInterval(psTick,60000);
 ['mousemove','keydown','pointerdown','scroll','touchstart'].forEach(ev=>addEventListener(ev,()=>{const was=Date.now()-psLastInput>=120000;psLastInput=Date.now();if(was||psState==='idle')psWrite('active',true)},{passive:true}));
 document.addEventListener('visibilitychange',()=>psWrite(document.visibilityState==='visible'?'active':'idle',true));
 addEventListener('hashchange',()=>psWrite(psState==='idle'?'idle':'active',true));
 addEventListener('pagehide',()=>psWrite('offline',true))}
function psStatus(p){const age=Date.now()-new Date(p.at);if(p.state==='offline')return 'off';if(p.state==='active'&&age<150000)return 'on';if(p.state==='idle'&&age<30*60000)return 'idle';if(p.state==='active'&&age<30*60000&&age>=150000)return 'off';return 'off'}
function ago(iso){const s=Math.max(0,(Date.now()-new Date(iso))/1000);if(s<60)return 'เมื่อสักครู่';if(s<3600)return Math.floor(s/60)+' นาทีที่แล้ว';if(s<86400)return Math.floor(s/3600)+' ชั่วโมงที่แล้ว';const d=new Date(iso),y=new Date(Date.now()-86400000);if(d.toDateString()===y.toDateString())return 'เมื่อวาน '+thDT(iso).split(' ').slice(1).join(' ');return thDT(iso)}
const PS_TH={on:'ออนไลน์',idle:'ไม่ได้ใช้งานชั่วคราว',off:'ออฟไลน์'};
function renderPres(){const box=$('#psList');if(!box||!isAdm())return;
 const ems=[...new Set([...Object.keys(ROLES),...Object.keys(PRES),...(CFG.owners||[]).map(e=>e.toLowerCase())])];
 const rows=ems.map(e=>{const p=PRES[e],st=p?psStatus(p):'none';return {e,p,st,name:NAMES[e]||(p&&p.name)||'',role:ROLES[e]||((CFG.owners||[]).includes(e)?'admin':'')}});
 const ord={on:0,idle:1,off:2,none:3};rows.sort((a,b)=>ord[a.st]-ord[b.st]||String(b.p&&b.p.at||'').localeCompare(String(a.p&&a.p.at||'')));
 const n=k=>rows.filter(r=>r.st===k).length;
 {const us=$('#usrStat');if(us){const nu=Object.keys(ROLES).length,nr=Object.keys(REQS).filter(e=>!ROLES[e]).length;us.textContent=`ผู้ใช้ ${nu} คน · ออนไลน์ ${n('on')} คน`+(nr?` · คำขอเข้าใช้งาน ${nr} รายการ`:'')+' · เพิ่ม/แก้ไขผู้ใช้และบทบาท'}}
 $('#psSum').innerHTML=`<span class="pc on"><i></i>ออนไลน์ <b>${n('on')}</b></span><span class="pc idle"><i></i>ไม่ได้ใช้งานชั่วคราว <b>${n('idle')}</b></span><span class="pc off"><i></i>ออฟไลน์ <b>${n('off')+n('none')}</b></span><span class="muted" style="font-size:12.5px">อัปเดตอัตโนมัติ · ตรวจสัญญาณทุก 1 นาที</span>`;
 box.innerHTML=`<table class="ps-t stack"><thead><tr><th>สถานะ</th><th>ผู้ใช้</th><th>บทบาท</th><th>หน้าที่ใช้อยู่</th><th>อุปกรณ์</th><th>เห็นล่าสุด</th></tr></thead><tbody>`+rows.map(r=>`<tr class="ps-${r.st}"><td data-l="สถานะ"><span class="pd ${r.st}"><i></i>${r.st==='none'?'ยังไม่เคยเข้า':PS_TH[r.st]}</span></td><td data-l="ผู้ใช้"><b>${esc(r.name||'—')}</b><br><span class="mono muted" style="font-size:12.5px">${esc(r.e)}</span></td><td data-l="บทบาท">${esc(ROLE_TH[r.role]||'—')}</td><td data-l="หน้าที่ใช้อยู่">${r.p&&r.st!=='off'?esc(r.p.page||'—'):'<span class="muted">—</span>'}</td><td data-l="อุปกรณ์">${r.p?esc(r.p.device||'—'):'—'}</td><td data-l="เห็นล่าสุด">${r.p?(r.st==='on'?'ตอนนี้':ago(r.p.at)):'—'}${r.p&&r.st!=='off'&&r.p.since?`<br><small class="muted">เข้าระบบ ${thDT(r.p.since).split(' ').slice(1).join(' ')}</small>`:''}</td></tr>`).join('')+'</tbody></table>';
 document.querySelectorAll('#accList .acc').forEach(a=>{const e=(a.querySelector('.acc-e')||{}).textContent;if(!e)return;let d=a.querySelector('.pd-dot');if(!d){d=document.createElement('span');d.className='pd-dot';a.prepend(d)}const p=PRES[e],st=p?psStatus(p):'none';d.className='pd-dot '+st;d.title=st==='none'?'ยังไม่เคยเข้าระบบ':PS_TH[st]+(p?' · '+(st==='on'?'ตอนนี้':ago(p.at)):'')})}
function renderLogins(){const b=$('#lgList');if(!b)return;$('#lgNum').textContent=LOGINS.length?`(${LOGINS.length} ครั้งล่าสุด)`:'';
 b.innerHTML=LOGINS.length?'<table class="ps-t lg stack"><thead><tr><th>เวลา</th><th>ผู้ใช้</th><th>อุปกรณ์</th></tr></thead><tbody>'+LOGINS.map(l=>`<tr><td data-l="เวลา" class="mono">${thDT(l.at)}</td><td data-l="ผู้ใช้"><b>${esc(NAMES[l.email]||l.name||'')}</b> <span class="mono muted" style="font-size:12.5px">${esc(l.email)}</span></td><td data-l="อุปกรณ์">${esc(l.device||'')}</td></tr>`).join('')+'</tbody></table>':'<p class="muted" style="margin:8px 0 0">ยังไม่มีประวัติ</p>'}
setInterval(()=>{if(location.hash==='#users'||location.hash==='#design')renderPres()},15000);
async function saveMaster(msg){if(!isStaff()){toast('เฉพาะเจ้าหน้าที่ส่วนคลังสินค้าหรือผู้ดูแลระบบ');return false}
 const d={depts:MASTER.depts,staffs:MASTER.staffs,cats:MASTER.cats,energy:MASTER.energy,units:MASTER.units,rooms:MASTER.rooms,notify:MASTER.notify||[]};
 if(mode!=='fb'){S.master={...d,updatedBy:'demo',updatedAt:new Date().toISOString()};applyMaster(S.master);localSave();refresh();toast(msg);return true}
 try{const {FS,db}=fb;await FS.setDoc(FS.doc(db,'master','lists'),{...d,updatedBy:me(),updatedAt:new Date().toISOString()});audit(msg);toast(msg);return true}
 catch(e){toast('บันทึกไม่สำเร็จ: '+(e.code==='permission-denied'?'ไม่มีสิทธิ์':e.message));return false}}
function msField(id,list,dl,ph){const el=$('#'+id);if(!el||document.activeElement===el)return;const cur=el.value,req=el.required;let n;
 if(list.length){const L=[...list].sort((a,b)=>String(a).localeCompare(String(b),'th'));if(cur&&!L.includes(cur))L.unshift(cur);
  const html=`<option value="">— ${ph} —</option>`+L.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');
  if(el.tagName==='SELECT'){if(el.dataset.sig!==html){el.innerHTML=html;el.dataset.sig=html;el.value=cur}return}
  n=document.createElement('select');n.innerHTML=html;n.dataset.sig=html}
 else{if(el.tagName==='INPUT')return;n=document.createElement('input');n.setAttribute('list',dl);n.autocomplete='off'}
 n.id=id;n.required=req;el.replaceWith(n);n.value=cur}
function msOpt(sel,v,lab){const e=$(sel);if(e&&v&&![...e.options].some(o=>o.value===v)){const o=document.createElement('option');o.value=v;o.textContent=lab||v;e.appendChild(o)}}
function fillCatSel(){const e=$('#i_cat');if(!e||document.activeElement===e)return;const cur=e.value,ks=Object.keys(MASTER.cats).sort();const html='<option value="">— เลือกหมวด —</option>'+ks.map(k=>`<option value="${esc(k)}">${esc(catL(k))}</option>`).join('');if(e.dataset.sig!==html){e.innerHTML=html;e.dataset.sig=html}msOpt('#i_cat',cur,cur);e.value=cur}
function renderMaster(){msField('b_dept',MASTER.depts,'depts','เลือกหน่วยงาน');setSelfStaff();fillCatSel();
 if(!$('#msDepts'))return;if(!$('#msDepts'))return;const th=(a,b)=>String(a).localeCompare(String(b),'th');
 const use=(k,v)=>S.items.filter(i=>i[k]===v).length;
 const row=(key,v,extra='')=>`<li><span class="ms-v">${esc(v)}</span>${extra}<button class="ms-del" data-ms-del="${key}" data-v="${esc(v)}" type="button" aria-label="ลบ ${esc(v)}">×</button></li>`;
 const empty=t=>`<li class="ms-empty">${t}</li>`;
 $('#msDepts').innerHTML=[...MASTER.depts].sort(th).map(v=>row('depts',v)).join('')||empty('ยังไม่มีรายชื่อ — ตอนนี้ใบยืมพิมพ์หน่วยงานได้อิสระ');
 $('#msCats').innerHTML=Object.keys(MASTER.cats).sort().map(c=>`<li class="cat"><span class="ms-code mono">${esc(c)}</span><input class="ms-cn" data-ms-cat="${esc(c)}" value="${esc(MASTER.cats[c])}" aria-label="ชื่อหมวด ${esc(c)}"><span class="ms-u">${use('cat',c)} รายการ</span><button class="ms-del" data-ms-del="cats" data-v="${esc(c)}" type="button" aria-label="ลบหมวด ${esc(c)}">×</button></li>`).join('')||empty('ยังไม่มีหมวด');
 $('#msEnergy').innerHTML=MASTER.energy.map(v=>row('energy',v,`<span class="ms-u">${use('energy',v)} รายการ</span>`)).join('')||empty('ยังไม่มีประเภท');
 $('#msUnits').innerHTML=MASTER.units.map(v=>row('units',v,`<span class="ms-u">${S.items.filter(i=>i.unit===v).length} รายการ</span>`)).join('')||empty('ยังไม่มีหน่วยนับ');
 for(const k of ['depts','energy','units'])$('#msN'+k).textContent=MASTER[k].length+' รายการ';$('#msNcats').textContent=Object.keys(MASTER.cats).length+' หมวด';
 $('#msInfo').textContent=MS_META?`แก้ไขล่าสุด ${thDT(MS_META.at)} โดย ${MS_META.by}`:''}
function msAdd(key){if(key==='cats'){const c=$('#msIn_catc').value.trim().toUpperCase(),n=$('#msIn_catn').value.trim();if(!c||!n){toast('กรอกรหัสและชื่อหมวด');return}if(MASTER.cats[c]){toast('มีรหัสหมวดนี้แล้ว');return}MASTER.cats={...MASTER.cats,[c]:n};$('#msIn_catc').value='';$('#msIn_catn').value='';saveMaster('เพิ่มหมวด '+c+' · '+n);return}
 const inp=$('#msIn_'+key),v=inp.value.trim().replace(/\s+/g,' ');if(!v)return;if(MASTER[key].some(x=>x.toLowerCase()===v.toLowerCase())){toast('มีในรายการแล้ว');return}
 MASTER[key]=[...MASTER[key],v];inp.value='';saveMaster('เพิ่ม '+v+' ใน'+({depts:'หน่วยงาน',staffs:'รายชื่อเจ้าหน้าที่',energy:'ประเภทพลังงาน',units:'หน่วยนับ'}[key]))}
let LASTBK=null,bkLoaded=false;const BK_DAYS=7;
function renderBk(){const show=mode==='fb'&&isAdm()&&bkLoaded;const days=LASTBK&&LASTBK.at?Math.floor((Date.now()-new Date(LASTBK.at))/864e5):null;
 const lvl=days==null?'red':days>=BK_DAYS?'red':days>=BK_DAYS-2?'warn':'ok';
 const l=$('#bkLast');if(l){l.hidden=!show;l.className='bk-last '+lvl;l.innerHTML=LASTBK?`สำรองล่าสุด <b>${thDT(LASTBK.at)}</b> โดย ${esc(LASTBK.by||'-')} · ${days===0?'วันนี้':days+' วันที่แล้ว'}${lvl==='red'?' — <b>ควรสำรองใหม่</b>':''}`:'<b>ยังไม่เคยสำรองข้อมูล</b> — ควรสำรองทันที'}
 const w=$('#bkWarn');if(w){const need=show&&(days==null||days>=BK_DAYS);w.hidden=!need;if(need)$('#bkWarnTxt').innerHTML=days==null?'<b>ยังไม่เคยสำรองข้อมูลระบบ</b> — แนะนำให้สำรองทันที แล้วทำทุกสัปดาห์':`<b>ไม่ได้สำรองข้อมูลมา ${days} วัน</b> (ล่าสุด ${thDT(LASTBK.at)}) — แนะนำให้สำรองทุก ${BK_DAYS} วัน`}}
const DN_COL=['#1f6feb','#f2b705','#0f9d58','#e8590c','#8b5cf6','#0ea5a4','#db2777','#64748b'],DN_SIG={};
function renderDonut(sel,key){const el=$(sel);if(!el)return;const g={};S.items.forEach(i=>{const k=i[key]||'ไม่ระบุ';g[k]=g[k]||{n:0,q:0};g[k].n++;g[k].q+=(i.qty||0)});
 const arr=Object.entries(g).sort((a,b)=>b[1].n-a[1].n),tot=arr.reduce((s,[,v])=>s+v.n,0),totQ=arr.reduce((s,[,v])=>s+v.q,0);
 const sig=JSON.stringify(arr);if(DN_SIG[sel]===sig)return;const first=!DN_SIG[sel];DN_SIG[sel]=sig;
 if(!tot){el.innerHTML='<p class="muted">ยังไม่มีอุปกรณ์</p>';return}
 const R=70,C=2*Math.PI*R,gap=arr.length>1?2.2:0;let off=0;
 const lab=k=>key==='cat'?catL(k):k,short=k=>key==='cat'?(CAT_TH[k]||k):k,pct=n=>(n/tot*100).toFixed(n/tot<.1?1:0);
 const segs=arr.map(([k,v],i)=>{const len=v.n/tot*C,d=Math.max(len-gap,.5),s=`<circle class="sg" data-i="${i}" r="${R}" cx="100" cy="100" stroke="${DN_COL[i%DN_COL.length]}" stroke-dasharray="${d} ${C-d}" stroke-dashoffset="${-off}" style="--d:${d}px;--c:${C}px;animation-delay:${i*90}ms"><title>${esc(lab(k))}: ${v.n} รายการ (${pct(v.n)}%)</title></circle>`;off+=len;return s}).join('');
 el.innerHTML=`<div class="dn-wrap"><svg viewBox="0 0 200 200" class="dn-svg${first?' anim':''}" role="img" aria-label="แผนภูมิวงกลม${key==='cat'?'ตามหมวดทรัพย์สิน':'ตามประเภทพลังงาน'}"><circle r="${R}" cx="100" cy="100" class="dn-bg"/><g transform="rotate(-90 100 100)">${segs}</g></svg><div class="dn-c"><b>${tot}</b><span>รายการ</span><small>${totQ} ชิ้น</small></div></div>
 <ul class="dn-lg"><li class="hd" aria-hidden="true"><i></i><span class="t"></span><span class="n">รายการ</span><b class="p">สัดส่วน</b></li>${arr.map(([k,v],i)=>`<li data-i="${i}" data-k="${esc(k)}" tabindex="0"><i style="background:${DN_COL[i%DN_COL.length]}"></i><span class="t">${esc(key==='energy'?k:short(k))}${key==='cat'&&CAT_TH[k]?`<small class="mono">${esc(k)}</small>`:''}</span><span class="n">${v.n}</span><b class="p">${pct(v.n)}%</b></li>`).join('')}</ul>`;
 const c=el.querySelector('.dn-c'),def=c.innerHTML;
 const hi=i=>{el.classList.toggle('hl',i!=null);el.querySelectorAll('[data-i]').forEach(x=>x.classList.toggle('on',x.dataset.i==i));if(i==null){c.innerHTML=def;return}const [k,v]=arr[i];c.innerHTML=`<b style="color:${DN_COL[i%DN_COL.length]}">${pct(v.n)}%</b><span>${esc(short(k))}</span><small>${v.n} รายการ · ${v.q} ชิ้น</small>`};
 el.querySelectorAll('[data-i]').forEach(x=>{x.addEventListener('mouseenter',()=>hi(x.dataset.i));x.addEventListener('focus',()=>hi(x.dataset.i));x.addEventListener('mouseleave',()=>hi(null));x.addEventListener('blur',()=>hi(null));
  x.addEventListener('click',()=>{const k=arr[x.dataset.i][0];$('#iq').value='';$('#isf').value='';$('#icf').value='';$('#ief').value='';location.hash='items';iLim=60;renderItems();const f=$(key==='cat'?'#icf':'#ief');if([...f.options].some(o=>o.value===k)){f.value=k;renderItems()}})});
}
let REQS={};
function writeReq(){try{const {FS,db}=fb;if(!user)return;const em=me();FS.setDoc(FS.doc(db,'requests',em),{email:em,name:String(user.displayName||'').slice(0,100),at:new Date().toISOString(),count:FS.increment(1)},{merge:true}).catch(e=>console.warn('request',e))}catch(e){console.warn(e)}}
function renderReqs(){const c=$('#rqCnt'),box=$('#rqList'),num=$('#rqNum');
 const list=Object.entries(REQS).filter(([e])=>!ROLES[e]).sort((a,b)=>String(b[1].at||'').localeCompare(String(a[1].at||'')));
 if(isAdm()&&rolesOk)Object.keys(REQS).filter(e=>ROLES[e]).forEach(e=>{try{fb.FS.deleteDoc(fb.FS.doc(fb.db,'requests',e)).catch(()=>{})}catch(_){}});
 const rIds=list.map(([e,r])=>e+'|'+(r.at||'')),rb=isAdm()?badge('rq',rIds,location.hash==='#users'):0;{const uc=$('#usrCnt');if(uc){uc.textContent=rb||'';uc.title=c?c.title:''}}if(c){c.textContent=rb||'';c.title=rb?`คำขอใหม่ ${rb} รายการที่ยังไม่ได้เปิดดู`:''}if(typeof syncNav==='function')syncNav();if(num)num.textContent=list.length?`(${list.length} รายการ)`:'';
 if(!box)return;
 box.innerHTML=list.map(([e,r])=>`<div class="acc new"><div class="who"><b>${esc(r.name||'(ไม่ระบุชื่อ)')}${FRESH.rq.has(e+'|'+(r.at||''))?'<span class="new-tag">ใหม่</span>':''}</b><span class="mono">${esc(e)}</span><br><small>ล่าสุด ${thDT(r.at)} · พยายามเข้า ${esc(r.count||1)} ครั้ง</small></div><select data-rqrole="${esc(e)}" aria-label="บทบาท" style="width:auto;min-height:38px">${['req','manager','staff','admin'].map(k=>`<option value="${k}"${k==='manager'?' selected':''}>${ROLE_TH[k]}</option>`).join('')}</select><button class="btn r s" data-rqok="${esc(e)}" type="button">อนุมัติ</button><button class="btn g s" data-rqno="${esc(e)}" type="button">ปฏิเสธ</button></div>`).join('')||'<p class="muted" style="margin:0">ไม่มีคำขอค้างอยู่</p>'}
async function rqDel(em){try{await fb.FS.deleteDoc(fb.FS.doc(fb.db,'requests',em));return true}catch(e){toast('ลบคำขอไม่สำเร็จ: '+(e.code||e.message));return false}}
let mqLoaded=false;
function thDT(iso){if(!iso)return '-';const d=new Date(iso);if(isNaN(d))return '-';const p=n=>String(n).padStart(2,'0');return `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()+543} ${p(d.getHours())}:${p(d.getMinutes())} น.`}
async function loadQuota(){const box=$('#mqBox');if(!box)return;
 if(mode!=='fb'||!CFG.mailUrl){box.innerHTML='<p class="muted" style="margin:0">ยังไม่ได้เชื่อมตัวส่งอีเมล</p>';return}
 mqLoaded=true;box.innerHTML='<p class="muted" style="margin:0">กำลังตรวจสอบ…</p>';
 const r=await mail('quota');
 if(!r||!r.ok){box.innerHTML='<p class="muted" style="margin:0">ตรวจโควตาไม่สำเร็จ: '+esc((r&&r.error)||'ไม่ทราบสาเหตุ')+'</p>';return}
 const lim=r.limit||100,rem=Math.max(0,Number(r.remaining)||0),pct=Math.round(rem/lim*100),low=rem<20;
 box.innerHTML=`<div class="kpi${low?' red':''}">คงเหลือวันนี้<b>${rem}</b>จาก ${lim} ฉบับ<div class="mqbar"><i style="width:${pct}%"></i></div></div>
 <div class="kpi">ส่งแล้ววันนี้<b>${esc(r.sentToday)}</b>ฉบับ</div>
 <div class="kpi">แจ้งผู้ขอเข้าใช้วันนี้<b>${esc(r.requestsToday)}</b>จาก ${esc(r.requestCap)} ฉบับ</div>
 <p class="muted full" style="margin:0">บัญชีส่งเมล: <b>${esc(r.sender||'-')}</b> · ส่งล่าสุด: ${thDT(r.lastSent)} · ตรวจเมื่อ ${thDT(new Date().toISOString())}</p>`}
async function setRole(email,role,msg,name){try{const {FS,db}=fb;if(role){const d={role,by:me(),at:new Date().toISOString()};if(name!=null)d.name=String(name).trim().slice(0,100);await FS.setDoc(FS.doc(db,'roles',email),d,{merge:true})}else await FS.deleteDoc(FS.doc(db,'roles',email));audit(msg);toast(msg);return true}catch(e){toast(e.code==='permission-denied'?'เฉพาะผู้ดูแลระบบเท่านั้นที่จัดการผู้ใช้ได้':'บันทึกไม่สำเร็จ: '+e.message)}}
async function migrate(){if(migrated||!rolesOk||!isAdm())return;const em=(ACC.emails||[]).map(x=>String(x).toLowerCase()).filter(e=>!ROLES[e]);if(!em.length)return;migrated=true;
 const ad=new Set((ACC.admins||[]).map(x=>String(x).toLowerCase()));const {FS,db}=fb,b=FS.writeBatch(db);em.forEach(e=>b.set(FS.doc(db,'roles',e),{role:ad.has(e)?'admin':'staff',by:me(),at:new Date().toISOString()}));
 try{await b.commit();toast('ย้ายรายชื่อผู้ใช้เดิม '+em.length+' คน เข้าระบบสิทธิ์ใหม่แล้ว (ตั้งเป็นเจ้าหน้าที่ส่วนคลังสินค้าไว้ก่อน)')}catch(e){migrated=false}}
function audit(msg,refs){if(mode!=='fb'||!user)return;const {FS,db}=fb;FS.addDoc(FS.collection(db,'audit'),{at:new Date().toISOString(),by:me(),msg:String(msg||''),refs:(refs||[]).slice(0,30)}).catch(()=>{})}
/* ---------- backup / restore ---------- */
async function backup(){const b=$('#bkBtn');b.disabled=true;b.textContent='กำลังรวบรวมข้อมูล…';
 try{let data;if(mode==='fb'){const {FS,db}=fb;const get=async c=>{const s=await FS.getDocs(FS.collection(db,c));const o={};s.forEach(d=>{o[d.id]=d.data()});return o};
   data={items:await get('items'),loans:await get('loans'),dmg:await get('dmg'),bookings:await get('bookings').catch(()=>({})),meta:await get('meta'),roles:rolesOk?await get('roles'):{},master:await get('master').catch(()=>({})),audit:isAdm()?await get('audit').catch(()=>({})):{}}}
  else data={items:Object.fromEntries(S.items.map(x=>[x.id,x])),loans:Object.fromEntries(S.loans.map(x=>[x.id,x])),dmg:Object.fromEntries((S.dmg||[]).map(x=>[x.id,x])),bookings:Object.fromEntries((S.bookings||[]).map(x=>[x.id,x])),meta:{state:{seq:S.seq}},roles:{}};
  const out={app:'EQPT',version:1,exportedAt:new Date().toISOString(),by:me()||'demo',counts:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,Object.keys(v).length])),data};
  saveFile('EQPT-backup_'+today()+'.json',JSON.stringify(out),'application/json');audit('สำรองข้อมูลทั้งหมด');if(mode==='fb'){const {FS,db}=fb;const c={items:out.counts.items||0,loans:out.counts.loans||0,dmg:out.counts.dmg||0,audit:out.counts.audit||0};FS.setDoc(FS.doc(db,'meta','backup'),{at:out.exportedAt,by:me(),counts:c}).catch(e=>console.warn('backup stamp',e))}
  $('#bkMsg').textContent=`สำรองแล้ว: อุปกรณ์ ${out.counts.items} · ใบยืม ${out.counts.loans} · ชำรุด ${out.counts.dmg}`+(out.counts.audit?` · ประวัติ ${out.counts.audit}`:'')}
 catch(e){toast('สำรองไม่สำเร็จ: '+(e.code||e.message))}b.disabled=false;b.textContent='สำรองข้อมูลทั้งหมด (.json)'}
let pendingRestore=null;
async function restorePick(file){try{const o=JSON.parse(await file.text());if(o.app!=='EQPT'||!o.data)throw new Error('ไม่ใช่ไฟล์สำรองของระบบนี้');pendingRestore=o;
 $('#bkMsg').textContent=`ไฟล์สำรองวันที่ ${thD(String(o.exportedAt).slice(0,10))} โดย ${o.by}: อุปกรณ์ ${o.counts.items} · ใบยืม ${o.counts.loans} · ชำรุด ${o.counts.dmg}`;$('#rsGo').hidden=false}
 catch(e){toast('อ่านไฟล์ไม่สำเร็จ: '+e.message)}}
async function restoreGo(btn){const o=pendingRestore;if(!o)return;if(!btn.dataset.sure){btn.dataset.sure=1;btn.textContent='ยืนยันกู้คืน? ข้อมูลที่มีเลขเดียวกันจะถูกแทนที่';return}
 btn.disabled=true;btn.textContent='กำลังกู้คืน…';
 try{if(mode==='fb'){const {FS,db}=fb,ops=[];['items','loans','dmg','bookings','meta','roles','master'].forEach(c=>Object.entries(o.data[c]||{}).forEach(([id,v])=>{if(!(c==='meta'&&id==='backup'))ops.push([c,id,v])}));
   for(let i=0;i<ops.length;i+=400){const b=FS.writeBatch(db);ops.slice(i,i+400).forEach(([c,id,v])=>b.set(FS.doc(db,c,id),v));await b.commit()}audit('กู้คืนจากไฟล์สำรอง '+o.exportedAt)}
  else{S.items=Object.values(o.data.items||{});S.loans=Object.values(o.data.loans||{});S.dmg=Object.values(o.data.dmg||{});S.bookings=Object.values(o.data.bookings||{});S.seq=(o.data.meta&&o.data.meta.state&&o.data.meta.state.seq)||{};save('กู้คืนแล้ว')}
  toast('กู้คืนข้อมูลเรียบร้อย');pendingRestore=null;$('#rsGo').hidden=true}
 catch(e){toast('กู้คืนไม่สำเร็จ: '+(e.code==='permission-denied'?'ต้องเป็นผู้ดูแลระบบ':e.message))}
 btn.disabled=false;delete btn.dataset.sure;btn.textContent='กู้คืนข้อมูลจากไฟล์นี้'}
async function loadAudit(){if(mode!=='fb'){toast('มีเฉพาะเมื่อเชื่อม Firebase');return}const {FS,db}=fb;try{const s=await FS.getDocs(FS.query(FS.collection(db,'audit'),FS.orderBy('at','desc'),FS.limit(100)));const rows=[];s.forEach(d=>rows.push(d.data()));
 $('#auList').innerHTML=rows.map(r=>`<tr><td class="mono" style="white-space:nowrap">${esc(thDT(r.at))}</td><td class="mono">${esc(r.by)}</td><td>${esc(r.msg)}</td></tr>`).join('')||'<tr><td colspan="3" class="muted">ยังไม่มีประวัติ</td></tr>'}
 catch(e){toast('โหลดประวัติไม่สำเร็จ: '+(e.code==='permission-denied'?'ต้อง Publish กฎ Firestore ฉบับล่าสุดก่อน':e.message))}}
/* ---------- import Excel ---------- */
const isoAny=v=>{if(v==null||v==='')return'';if(typeof v==='number'){const d=new Date(Math.round((v-25569)*864e5));return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())}const s=String(v).trim().replace(/\.$/,'');let m=s.match(/^(\d{4})[-.\/](\d{1,2})[-.\/](\d{1,2})$/);if(m){let y=+m[1];if(y>2400)y-=543;return y+'-'+pad(+m[2])+'-'+pad(+m[3])}m=s.match(/^(\d{1,2})[-.\/](\d{1,2})[-.\/](\d{4})$/);if(m){let y=+m[3];if(y>2400)y-=543;return y+'-'+pad(+m[2])+'-'+pad(+m[1])}return s};
const loadScript=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('โหลดตัวอ่าน Excel ไม่สำเร็จ'));document.head.appendChild(s)});
async function importXlsx(file){
 if(mode==='fb'&&!user)return toast('กรุณาเข้าสู่ระบบก่อน');
 $('#xMsg').textContent='กำลังอ่านไฟล์…';
 try{
  if(!window.XLSX)await loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js');
  const wb=XLSX.read(await file.arrayBuffer(),{type:'array'}),rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:''});
  const H=rows[0].map(x=>String(x).trim()),col=n=>H.indexOf(n);
  const C={no:col('รหัส'),cat:col('หมวดทรัพย์สิน'),asset:col('เลขที่ทรัพย์สิน'),name:col('ชื่อทรัพย์สิน/รุ่น'),energy:col('ประเภทพลังงาน'),qty:col('จำนวน'),unit:col('หน่วยนับ'),status:col('สถานะ'),cond:col('สภาพ'),acq:col('วันที่ได้มา')};
  if(C.asset<0||C.name<0)throw new Error('ไม่พบคอลัมน์ "เลขที่ทรัพย์สิน" หรือ "ชื่อทรัพย์สิน/รุ่น" ในแถวแรก');
  let add=0,upd=0;const g=(r,k)=>C[k]<0?'':r[C[k]];
  rows.slice(1).forEach((r,i)=>{const a=typeof g(r,'asset')==='number'?String(Math.round(g(r,'asset'))):String(g(r,'asset')).trim();if(!a)return;const id='a'+a;
   const d={no:g(r,'no')===''?i+1:+g(r,'no')||g(r,'no'),cat:String(g(r,'cat')).trim(),asset:a,name:String(g(r,'name')).trim(),energy:String(g(r,'energy')).trim()||'ไม่ต้องใช้พลังงาน',qty:+g(r,'qty')||1,acq:isoAny(g(r,'acq'))};const un=String(g(r,'unit')).trim();if(un)d.unit=un;
   const ex=S.items.find(x=>x.id===id);if(ex){Object.assign(ex,d);upd++}else{S.items.push({id,...d,unit:d.unit||guessUnit(d.name),status:String(g(r,'status')).trim()||'พร้อมให้ยืม',cond:String(g(r,'cond')).trim()||'พร้อมใช้'});add++}});
  $('#xMsg').textContent=`เพิ่มใหม่ ${add} · อัปเดต ${upd} รายการ`;
  await save(`นำเข้าอุปกรณ์แล้ว — เพิ่ม ${add} อัปเดต ${upd}`);
 }catch(e){console.error(e);$('#xMsg').textContent='นำเข้าไม่สำเร็จ: '+(e.message||e)}
}
function saveFile(name,data,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)}

/* ---------- Thai date picker (วว/ดด/ปปปป พ.ศ.) ---------- */
const MTH=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
const toBE=iso=>{if(!iso)return'';const [y,m,d]=iso.split('-');return `${d}/${m}/${+y+543}`};
const fromBE=t=>{const m=String(t).trim().match(/^(\d{1,2})\D(\d{1,2})\D(\d{4})$/);if(!m)return null;let y=+m[3];if(y>2400)y-=543;const d=+m[1],mo=+m[2],dt=new Date(y,mo-1,d);if(dt.getMonth()!==mo-1||dt.getDate()!==d)return null;return y+'-'+pad(mo)+'-'+pad(d)};
const CAL_ICO='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
function mountDP(root){root.querySelectorAll('input[type=date]').forEach(h=>{
 h.type='hidden';const w=document.createElement('span');w.className='dp';
 w.innerHTML=`<input class="dpv mono" inputmode="numeric" placeholder="วว/ดด/ปปปป" aria-label="วันที่ (วัน/เดือน/ปี พ.ศ.)" autocomplete="off"><button type="button" class="dpb" aria-label="เปิดปฏิทิน">${CAL_ICO}</button>`;
 h.after(w);const v=w.querySelector('.dpv');v._h=h;v.value=toBE(h.value);
 v.addEventListener('change',()=>{if(!v.value.trim()){h.value='';v.classList.remove('bad');return}const iso=fromBE(v.value);if(iso){h.value=iso;v.value=toBE(iso);v.classList.remove('bad');h.dispatchEvent(new Event('change',{bubbles:true}))}else v.classList.add('bad')});
 w.querySelector('.dpb').addEventListener('click',e=>{e.stopPropagation();openCal(h,w)});
})}
const syncDP=()=>document.querySelectorAll('.dpv').forEach(v=>{v.value=toBE(v._h.value);v.classList.remove('bad')});
let calT=null,calY=0,calM=0;
function openCal(h,w){
 const c=$('#cal');if(calT===h&&c.style.display==='block'){closeCal();return}
 calT=h;const base=h.value||today();calY=+base.slice(0,4);calM=+base.slice(5,7)-1;drawCal();c.style.display='block';
 const r=w.getBoundingClientRect(),cw=c.offsetWidth;c.style.top=(r.bottom+scrollY+6)+'px';c.style.left=Math.max(8,Math.min(r.right+scrollX-cw,innerWidth-cw-8))+'px';
}
function closeCal(){$('#cal').style.display='none';calT=null}
function drawCal(){
 const ty=new Date().getFullYear(),yrs=[];for(let y=ty+5;y>=1990;y--)yrs.push(y);
 const first=new Date(calY,calM,1).getDay(),n=new Date(calY,calM+1,0).getDate(),sel=calT&&calT.value,td=today();let cells='';
 for(let i=0;i<first;i++)cells+='<span></span>';
 for(let d=1;d<=n;d++){const iso=calY+'-'+pad(calM+1)+'-'+pad(d);cells+=`<button type="button" data-d="${iso}" class="${iso===sel?'sel':''} ${iso===td?'td':''}">${d}</button>`}
 $('#cal').innerHTML=`<div class="ch"><button type="button" data-nav="-1" aria-label="เดือนก่อน">‹</button><select id="calM" aria-label="เดือน">${MTH.map((m,i)=>`<option value="${i}"${i===calM?' selected':''}>${m}</option>`).join('')}</select><select id="calY" aria-label="ปี พ.ศ.">${yrs.map(y=>`<option value="${y}"${y===calY?' selected':''}>${y+543}</option>`).join('')}</select><button type="button" data-nav="1" aria-label="เดือนถัดไป">›</button></div><div class="cw">${['อา','จ','อ','พ','พฤ','ศ','ส'].map(x=>`<b>${x}</b>`).join('')}${cells}</div><div class="cf"><button type="button" data-d="${td}">วันนี้ (${toBE(td)})</button><button type="button" data-clr="1">ล้าง</button></div>`;
}
document.body.insertAdjacentHTML('beforeend','<div id="cal" role="dialog" aria-label="ปฏิทิน"></div>');
$('#cal').addEventListener('click',e=>{e.stopPropagation();const t=e.target.closest('button');if(!t)return;
 if(t.dataset.nav){calM+=+t.dataset.nav;if(calM<0){calM=11;calY--}if(calM>11){calM=0;calY++}drawCal();return}
 const h=calT;if(!h)return;h.value=t.dataset.clr?'':t.dataset.d;syncDP();h.dispatchEvent(new Event('change',{bubbles:true}));closeCal()});
$('#cal').addEventListener('change',e=>{if(e.target.id==='calM')calM=+e.target.value;if(e.target.id==='calY')calY=+e.target.value;drawCal()});
document.addEventListener('click',e=>{if(calT&&!e.target.closest('#cal'))closeCal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&calT)closeCal()});
addEventListener('resize',closeCal);

/* ---------- views ---------- */
const VIEWS=['overview','borrow','return','records','report','items','damaged','settings','design','users','rcal','rbook','rlist','myreq','reqs','askloan'];
let ROUTEPREV='';
function route(){
 if(typeof takeDeepLink==='function'&&takeDeepLink()){if(typeof runDeepLink==='function')setTimeout(runDeepLink,0)}
 let v=VIEWS.includes(location.hash.slice(1))?location.hash.slice(1):'overview';if((v==='design'||v==='users')&&!isAdm())v='overview';if(v==='settings'&&!isStaff())v='overview';if((v==='borrow'||v==='return')&&isMgr())v='overview';if(v==='rbook'&&!isReq()&&!isStaff())v='rcal';if(v==='askloan'&&!isReq()&&!isStaff())v='overview';if(isReq()&&!['myreq','borrow','askloan','rbook','rcal','items'].includes(v))v='myreq';if(v==='myreq'&&mode==='fb'&&!isReq()&&!isStaff())v='overview';if(v==='reqs'&&mode==='fb'&&!isStaff()&&!isMgr())v='overview';
 let rqLoan=false;if(v==='borrow'&&!isReq()){v='reqs';rqLoan=true}
document.body.classList.toggle('rqv',isReq()||(isStaff()&&['myreq','rbook','askloan'].includes(v)));const sv=v==='askloan'?'borrow':v;
document.querySelectorAll('section.v').forEach(s=>s.classList.toggle('on',s.id==='v-'+sv));
 document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('on',rqLoan?a.hash==='#borrow':a.hash==='#'+(v==='users'?'design':v)));if(v==='reqs'&&typeof renderUReqs==='function'&&$('#rqk')){const k=rqLoan?'loan':'';if(rqLoan||ROUTEPREV==='borrow'){$('#rqk').value=k;$('#rqs').value='pending';renderUReqs()}}ROUTEPREV=rqLoan?'borrow':v;if(typeof syncNav==='function')syncNav();
 if(v==='design'&&!mqLoaded&&typeof loadQuota==='function'&&mode==='fb'&&CFG.mailUrl)loadQuota();
}
addEventListener('hashchange',route);
/* ---------- grouped nav ---------- */
function syncNav(){document.querySelectorAll('#nav .ng').forEach(g=>{const as=[...g.querySelectorAll('.ng-m a')],vis=as.filter(a=>!a.hidden&&getComputedStyle(a).display!=='none');g.hidden=!vis.length;g.classList.toggle('on',as.some(a=>a.classList.contains('on')));
 const n=vis.reduce((s,a)=>s+(parseInt((a.querySelector('.cnt')||{}).textContent)||0),0),c=g.querySelector('.ng-c');if(c)c.textContent=n||''})}
let ngOpen=null,ngT=0,ngHov=0;
function ngClose(){if(!ngOpen)return;ngOpen.classList.remove('open');ngOpen.querySelector('.ng-b').setAttribute('aria-expanded','false');ngOpen=null}
function ngShow(g){if(ngOpen&&ngOpen!==g)ngClose();const b=g.querySelector('.ng-b'),m=g.querySelector('.ng-m'),r=b.getBoundingClientRect();
 m.style.top=Math.round(r.bottom+4)+'px';g.classList.add('open');const w=m.offsetWidth;m.style.left=Math.round(Math.max(8,Math.min(r.left+(r.width-w)/2,innerWidth-w-8)))+'px';b.setAttribute('aria-expanded','true');ngOpen=g}
document.querySelectorAll('#nav .ng').forEach(g=>{const b=g.querySelector('.ng-b');
 b.addEventListener('click',e=>{e.stopPropagation();if(ngOpen===g&&Date.now()-ngHov>700){ngClose()}else ngShow(g)});
 if(matchMedia('(hover:hover)').matches){g.addEventListener('mouseenter',()=>{clearTimeout(ngT);if(ngOpen!==g)ngHov=Date.now();ngShow(g)});g.addEventListener('mouseleave',()=>{ngT=setTimeout(()=>{if(ngOpen===g)ngClose()},180)})}
 g.querySelector('.ng-m').addEventListener('click',()=>ngClose())});
document.addEventListener('click',e=>{if(ngOpen&&!ngOpen.contains(e.target))ngClose()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')ngClose()});
addEventListener('resize',ngClose);$('#nav').addEventListener('scroll',ngClose);addEventListener('scroll',()=>{if(ngOpen)ngShow(ngOpen)},{passive:true});
addEventListener('hashchange',()=>{ngClose();const h=location.hash;if(h!=='#damaged')FRESH.dmg.clear();if(h!=='#users')FRESH.rq.clear();try{renderDamaged();renderReqs()}catch(e){}syncNav()});

function render(){
 const open=S.loans.filter(l=>!l.ret),late=open.filter(l=>status(l)==='late');
 const totalQ=S.items.reduce((a,i)=>a+i.qty,0),outQ=S.items.reduce((a,i)=>a+out(i.id),0),avQ=S.items.reduce((a,i)=>a+avail(i.id),0);
 const pc=(a,b)=>b?Math.round(a/b*100):0,brk=totalQ-avQ-outQ;
 const k=[['ใบยืมค้างคืน',open.length,'',pc(open.length,S.loans.length),`จากทั้งหมด ${S.loans.length} ใบ`],['เกินกำหนดคืน',late.length,late.length?'red':'',pc(late.length,open.length),late.length?'ต้องติดตามด่วน':'ไม่มีรายการเกินกำหนด'],['อุปกรณ์ถูกยืมอยู่',outQ,'blue',pc(outQ,totalQ),`อัตราใช้งาน ${pc(outQ,totalQ)}%`],['พร้อมให้ยืม',avQ,'ok',pc(avQ,totalQ),`จาก ${totalQ} ชิ้น · ชำรุด/งดยืม ${brk}`]];
 $('#kpis').innerHTML=k.map(x=>`<div class="kpi ${x[2]}"><span class="kl">${x[0]}</span><b>${x[1]}</b><i class="meter"><s style="width:${x[3]}%"></s></i><small>${x[4]}</small></div>`).join('');
 const LV=[['พร้อมให้ยืม','s0','ปกติ'],['ถูกยืม','s1','ใช้งานอยู่'],['งดให้ยืม','s2','เฝ้าระวัง'],['ส่งซ่อม','s3','กำลังแก้ไข'],['ชำรุด','s4','ต้องดำเนินการ'],['สูญหาย','s5','วิกฤต'],['จำหน่ายแล้ว','s6','ปิดรายการ']];
 const SC={},SQ={};S.items.forEach(i=>{const s=itemState(i);SC[s]=(SC[s]||0)+1;SQ[s]=(SQ[s]||0)+(i.qty||0)});
 const extra=Object.keys(SC).filter(s=>!LV.some(l=>l[0]===s)).map(s=>[s,'s6',s]);
 $('#stTiles').innerHTML=[...LV,...extra].map(([s,c,lv])=>{const n=SC[s]||0,q=SQ[s]||0;return `<a href="#items" class="st ${c}${n?'':' zero'}" data-st="${esc(s)}"><span class="lv">${esc(lv)}</span><b>${n}</b><span class="nm">${esc(s)}</span><small>${n?`${pc(n,S.items.length)}% · ${q} ชิ้น`:'—'}</small></a>`}).join('');
 $('#sampleNote').style.display=S.sample?'':'none';
 const ord=[...open].sort((a,b)=>a.due.localeCompare(b.due));
 $('#openList').innerHTML=ord.length?ord.map(l=>`<tr><td><a href="#" data-view="${esc(l.id)}">${esc(l.no)}</a></td><td>${esc(l.name)}<div class="muted" style="font-size:13px">${esc(l.dept)}</div></td><td>${lineTxt(l)}</td><td>${thD(l.due)}${status(l)==='late'?`<div style="color:var(--red);font-size:13px">เลย ${lateDays(l)} วัน</div>`:(()=>{const n=-lateDays(l);return n<=2?`<div style="color:var(--warn);font-size:13px;font-weight:600">${n===0?'ครบกำหนดวันนี้':'ครบกำหนดใน '+n+' วัน'}</div>`:''})()}</td><td>${pill(l)}</td></tr>`).join(''):'<tr class="empty"><td colspan="5"><div class="empty-st"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16.5 9.5"/></svg><b>ไม่มีอุปกรณ์ค้างคืน</b><span>อุปกรณ์ทุกรายการคืนครบตามกำหนด</span></div></td></tr>';


 renderDonut('#dnCat','cat');renderDonut('#dnEn','energy');
 // borrow
 const y=be($('#b_date').value||today());$('#nextNo').textContent=String((S.seq[y]||0)+1).padStart(3,'0')+'/'+y;
 const cats=[...new Set(S.items.map(i=>i.cat))].sort();
 OPTS='<option value="">— เลือกอุปกรณ์ —</option>'+cats.map(c=>{const g=S.items.filter(i=>i.cat===c).sort((x,y)=>x.name.localeCompare(y.name,'th')||x.asset.localeCompare(y.asset));const n=g.filter(i=>avail(i.id)>0).length;return `<optgroup label="หมวด ${esc(catL(c))} — พร้อมให้ยืม ${n} จาก ${g.length}">`+g.map(i=>{const a=avail(i.id)>0;return `<option value="${esc(i.id)}"${a?'':' disabled'}>${esc(i.asset)} · ${esc(i.name)}${a?'':' — '+esc(itemState(i))}</option>`}).join('')+'</optgroup>'}).join('');
 document.querySelectorAll('.bi').forEach(e=>{const v=e.value;e.innerHTML=OPTS;e.value=v});lockDup();
 const uniq=a=>[...new Set(a.filter(Boolean))].map(v=>`<option value="${esc(v)}">`).join('');
 $('#depts').innerHTML=uniq(MASTER.depts.length?MASTER.depts:S.loans.map(l=>l.dept));$('#staffs').innerHTML=uniq(MASTER.staffs.length?MASTER.staffs:S.loans.flatMap(l=>[l.staff,l.ret&&l.ret.staff]));{const e=$('#i_energy');if(e&&document.activeElement!==e){const v=e.value,L=[...new Set([...MASTER.energy,...(v?[v]:[])])];e.innerHTML=L.map(x=>`<option>${esc(x)}</option>`).join('');if(v)e.value=v}}{const e=$('#i_unit');if(e&&document.activeElement!==e){const v=e.value,L=[...new Set([...MASTER.units,...(v?[v]:[])])];e.innerHTML=L.map(x=>`<option>${esc(x)}</option>`).join('');if(v)e.value=v}}renderMaster();$('#cats').innerHTML=[...new Set([...S.items.map(i=>i.cat),...Object.keys(CAT_TH)].filter(Boolean))].map(v=>`<option value="${esc(v)}">${esc(CAT_TH[v]||'')}</option>`).join('');
 // return
 $('#retList').innerHTML=ord.length?ord.map(l=>`<tr><td>${esc(l.no)}</td><td>${esc(l.name)}<div class="muted" style="font-size:13px">${lineTxt(l)}</div></td><td>${thD(l.due)}</td><td>${pill(l)}</td><td><button class="btn s" data-ret="${esc(l.id)}">รับคืน</button></td></tr>`).join(''):'<tr><td colspan="5" class="muted">ไม่มีใบยืมค้างคืน</td></tr>';
 renderRecords();renderItems();renderDamaged();renderReport();if(typeof renderRoomsAll==='function')renderRoomsAll();if(typeof renderRoomStat==='function')renderRoomStat();if(typeof renderMyReq==='function'){renderMyReq();renderUReqs();renderOvReq()}if(typeof runDeepLink==='function')runDeepLink();if(typeof markRet==='function')markRet();
}

/* ---------- report ---------- */
const MS=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const lastDay=(y,m)=>new Date(y,m,0).getDate();
function rpPeriod(){const t=$('#rpType').value,Y=+$('#rpYear').value-543,s=+$('#rpSub').value;
 if(t==='m')return {s:`${Y}-${pad(s)}-01`,e:`${Y}-${pad(s)}-${pad(lastDay(Y,s))}`,label:`ประจำเดือน${MTH[s-1]} ${Y+543}`,months:[[Y,s]]};
 if(t==='q'){const m0=s*3-2;return {s:`${Y}-${pad(m0)}-01`,e:`${Y}-${pad(m0+2)}-${pad(lastDay(Y,m0+2))}`,label:`ประจำไตรมาส ${s}/${Y+543}`,months:[0,1,2].map(i=>[Y,m0+i])}}
 // ปีงบประมาณ = ปีปฏิทิน (ม.ค.–ธ.ค.)
 return {s:`${Y}-01-01`,e:`${Y}-12-31`,label:`ประจำปีงบประมาณ ${Y+543} (ม.ค.–ธ.ค.)`,months:Array.from({length:12},(_,i)=>[Y,i+1])}}
function rpFill(){const ty=$('#rpType'),yr=$('#rpYear'),sb=$('#rpSub');const now=new Date(),cy=now.getFullYear()+543;
 if(!yr.options.length){const ys=new Set([cy]);S.loans.forEach(l=>ys.add(be(l.date)));yr.innerHTML=[...ys].sort((a,b)=>b-a).map(y=>`<option value="${y}"${y===cy?' selected':''}>${y}</option>`).join('')}
 const t=ty.value,v=sb.value,key=t+'|'+sb.dataset.k;if(sb.dataset.t!==t){sb.dataset.t=t;sb.hidden=t==='y';
  sb.innerHTML=t==='m'?MTH.map((m,i)=>`<option value="${i+1}">${m}</option>`).join(''):t==='q'?[1,2,3,4].map(q=>`<option value="${q}">ไตรมาส ${q} (${MS[q*3-3]}–${MS[q*3-1]})</option>`).join(''):'<option value="1">-</option>';
  sb.value=String(t==='m'?now.getMonth()+1:t==='q'?Math.floor(now.getMonth()/3)+1:1)}}
let rpRows=[];
function renderReport(){
 if(!$('#rpType'))return;rpFill();const P=rpPeriod(),td=today();
 if(mode==='fb'&&!oldLoaded&&P.s<addDays(td,-RECENT_DAYS)){$('#rpNote').textContent='กำลังโหลดใบยืมเก่ากว่า '+RECENT_DAYS+' วันเพื่อทำรายงาน…';if(!rpLoading){rpLoading=true;loadOld().finally(()=>{rpLoading=false})}}else $('#rpNote').textContent='';
 const L=S.loans.filter(l=>l.date>=P.s&&l.date<=P.e).sort(loanSort);rpRows=L;
 const pcs=L.reduce((a,l)=>a+l.lines.reduce((b,x)=>b+x.qty,0),0),ret=L.filter(l=>l.ret),open=L.filter(l=>!l.ret),late=L.filter(l=>l.ret?l.ret.date>l.due:l.due<td);
 const days=ret.map(l=>Math.round((new Date(l.ret.date)-new Date(l.date))/864e5)),avg=days.length?(days.reduce((a,b)=>a+b,0)/days.length).toFixed(1):'-';
 const D=(S.dmg||[]).filter(d=>d.date>=P.s&&d.date<=P.e);
 $('#rpH').textContent='รายงานสรุปการยืมอุปกรณ์ '+P.label;$('#rpTitle').textContent='รายงานสรุปการยืมอุปกรณ์ '+P.label;$('#rpRange').textContent=thD(P.s)+' – '+thD(P.e);
 $('#rpKpis').innerHTML=[['ใบยืมทั้งหมด',L.length,'',`อุปกรณ์รวม ${pcs} ชิ้น`],['คืนแล้ว',ret.length,'ok',`ยืมเฉลี่ย ${avg} วัน/ใบ`],['ยังไม่คืน',open.length,'blue',`ณ วันที่ ${thD(td)}`],['คืนช้า/เกินกำหนด',late.length,late.length?'red':'',`ชำรุด/สูญหาย ${D.length} รายการ`]].map(([k,v,c,s])=>`<div class="kpi ${c}"><span class="kl">${k}</span><b>${v}</b><small>${s}</small></div>`).join('');
 const bars=(rows,max)=>rows.map(([k,v,sub])=>`<div class="bar"><span>${k}</span><i><s style="width:${max?v/max*100:0}%"></s></i><span style="text-align:right">${v}${sub?` <small class="muted">${sub}</small>`:''}</span></div>`).join('')||'<p class="muted" style="margin:0">ไม่มีข้อมูล</p>';
 const tr=P.months.map(([y,m])=>{const k=`${y}-${pad(m)}`,n=L.filter(l=>l.date.startsWith(k)).length;return [MS[m-1]+' '+String(y+543).slice(2),n]});
 $('#rpTrend').innerHTML=P.months.length>1?bars(tr,Math.max(...tr.map(x=>x[1]))):(()=>{const w=[0,0,0,0,0];L.forEach(l=>{w[Math.min(4,Math.floor((+l.date.slice(8)-1)/7))]++});return bars(w.map((n,i)=>['สัปดาห์ที่ '+(i+1),n]),Math.max(...w))})();
 const dep={};L.forEach(l=>{dep[l.dept]=(dep[l.dept]||0)+1});const dr=Object.entries(dep).sort((a,b)=>b[1]-a[1]).slice(0,10);
 $('#rpDept').innerHTML=bars(dr.map(([k,v])=>[esc(k),v]),dr.length?dr[0][1]:0);
 const it={};L.forEach(l=>l.lines.forEach(x=>{const n=item(x.item).name;it[n]=(it[n]||0)+x.qty}));const tp=Object.entries(it).sort((a,b)=>b[1]-a[1]).slice(0,10);
 $('#rpTop').innerHTML=bars(tp.map(([k,v])=>[esc(k),v]),tp.length?tp[0][1]:0);
 $('#rpDmg').innerHTML=D.length?'<table><tbody>'+D.map(d=>`<tr><td>${thD(d.date)}</td><td>${esc(item(d.item).name)}<div class="muted mono" style="font-size:12px">${esc(item(d.item).asset)}</div></td><td><span class="pill ${d.type==='สูญหาย'?'p-late':'p-dmg'}">${esc(d.type)}</span></td><td>${esc(d.status)}</td></tr>`).join('')+'</tbody></table>':'<p class="muted" style="margin:0">ไม่มีรายการ</p>';
 $('#rpCount').textContent=L.length+' ใบ';
 $('#rpList').innerHTML=L.map(l=>`<tr><td class="mono">${esc(l.no)}</td><td>${thD(l.date)}</td><td>${esc(l.name)}</td><td>${esc(l.dept)}</td><td>${l.lines.reduce((a,x)=>a+x.qty,0)}</td><td>${thD(l.due)}</td><td>${l.ret?thD(l.ret.date):''}</td><td>${pill(l)}</td></tr>`).join('')||'<tr><td colspan="8" class="muted">ไม่มีใบยืมในช่วงนี้</td></tr>';
}
let rpLoading=false;
const SEENK=k=>'eqpt_seen_'+k+'_'+((typeof me==='function'&&me())||'demo');
function seenGet(k){try{return new Set(JSON.parse(localStorage.getItem(SEENK(k))||'[]'))}catch(e){return new Set()}}
function seenAdd(k,ids){if(!ids.length)return;const s=seenGet(k);let ch=false;ids.forEach(i=>{if(!s.has(i)){s.add(i);ch=true}});if(ch){try{localStorage.setItem(SEENK(k),JSON.stringify([...s].slice(-800)))}catch(e){}seenPush()}}
/* ป้าย "ใหม่": จำข้ามเครื่องผ่าน Firestore seen/{email} */
let seenT=null,seenOn=false;
function seenPush(){if(mode!=='fb'||!user)return;clearTimeout(seenT);seenT=setTimeout(()=>{try{const {FS,db}=fb;FS.setDoc(FS.doc(db,'seen',me()),{dmg:[...seenGet('dmg')].slice(-500),rq:[...seenGet('rq')].slice(-500),at:new Date().toISOString()}).catch(()=>{})}catch(e){}},1200)}
function seenSync(){if(seenOn||mode!=='fb'||!user)return;seenOn=true;try{const {FS,db}=fb;FS.onSnapshot(FS.doc(db,'seen',me()),snap=>{const d=snap.exists()?snap.data():{};let ch=false;for(const k of ['dmg','rq']){const s=seenGet(k),n=s.size;(Array.isArray(d[k])?d[k]:[]).forEach(i=>s.add(i));if(s.size!==n){ch=true;try{localStorage.setItem(SEENK(k),JSON.stringify([...s].slice(-800)))}catch(e){}}}if(ch){try{renderDamaged()}catch(e){}try{renderReqs()}catch(e){}}if(!seenSync.first){seenSync.first=1;seenPush()}},()=>{})}catch(e){}}
const FRESH={dmg:new Set(),rq:new Set()};
function badge(k,ids,viewing){const s=seenGet(k);if(viewing){ids.forEach(i=>{if(!s.has(i))FRESH[k].add(i)});seenAdd(k,ids);return 0}return ids.filter(i=>!s.has(i)).length}
function renderDamaged(){
 const D=S.dmg||[],c=k=>D.filter(d=>d.status===k).length,pend=c('รอตัดจำหน่าย')+c('ส่งซ่อม');
 const pIds=D.filter(d=>d.status==='รอตัดจำหน่าย'||d.status==='ส่งซ่อม').map(d=>d.id),nb=badge('dmg',pIds,location.hash==='#damaged');$('#dmgCnt').textContent=nb||'';$('#dmgCnt').title=nb?`มีรายการใหม่ ${nb} รายการที่ยังไม่ได้เปิดดู (รอดำเนินการทั้งหมด ${pend})`:'';if(typeof syncNav==='function')syncNav();
 $('#dmgKpis').innerHTML=[['รอตัดจำหน่าย','red','รอพิจารณา'],['ส่งซ่อม','blue','อยู่ระหว่างซ่อม'],['กลับมาใช้งาน','ok','ซ่อมเสร็จ/พบคืน'],['ตัดจำหน่ายแล้ว','','ปิดรายการ']].map(([k,cl,sub])=>`<div class="kpi ${cl}"><span class="kl">${k}</span><b>${c(k)}</b><small>${sub}</small></div>`).join('');
 const q=$('#dq').value.trim().toLowerCase(),f=$('#dsf').value,LS=id=>S.loans.find(x=>x.id===id);
 const rows=[...D].reverse().filter(d=>{const it=item(d.item),l=LS(d.loan)||{};return (!f||d.status===f)&&(!q||[it.asset,it.name,l.no,l.name,l.dept,d.detail].join(' ').toLowerCase().includes(q))});
 $('#dmgCount').textContent=rows.length+' รายการ';
 const PC={'รอตัดจำหน่าย':'p-late','ส่งซ่อม':'p-open','กลับมาใช้งาน':'p-done','ตัดจำหน่ายแล้ว':'p-dmg'};
 const canAct=isStaff();$('#dmgList').innerHTML=rows.map(d=>{const it=item(d.item),l=LS(d.loan),A=[];
  if(d.status==='รอตัดจำหน่าย'&&d.type==='ชำรุด')A.push(['repair','ส่งซ่อม','g']);
  if(d.status==='ส่งซ่อม')A.push(['fixed','ซ่อมเสร็จ','g']);
  if(d.status==='รอตัดจำหน่าย'&&d.type==='สูญหาย')A.push(['found','พบคืนแล้ว','g']);
  if(d.status==='รอตัดจำหน่าย'||d.status==='ส่งซ่อม')A.push(['wo','ตัดจำหน่าย','r']);
  if(!isStaff())A.length=0;const lg=(d.log||[]).slice(-1)[0];
  return `<tr${FRESH.dmg.has(d.id)?' class="is-new"':''}><td>${thD(d.date)}${FRESH.dmg.has(d.id)?'<span class="new-tag">ใหม่</span>':''}</td><td class="mono">${esc(it.asset)}</td><td>${esc(it.name)}<div class="muted" style="font-size:13px">${esc(catL(it.cat))}</div></td><td><span class="pill ${d.type==='สูญหาย'?'p-late':'p-dmg'}">${esc(d.type)}</span></td><td>${d.detail?esc(d.detail):'<span class="muted">—</span>'}</td><td>${l?`<a href="#" data-view="${esc(l.id)}" class="mono">${esc(l.no)}</a><div class="muted" style="font-size:13px">${esc(l.name)} · ${esc(l.dept)}</div>`:'—'}</td><td><span class="pill ${PC[d.status]}">${esc(d.status)}</span>${d.done?`<div class="muted" style="font-size:12px">${thD(d.done)}</div>`:''}${lg&&lg.by?`<div class="muted" style="font-size:11.5px">${esc(lg.a)} · ${esc(lg.by)}</div>`:''}</td><td>${(canAct?A:[]).map(a=>`<button class="btn ${a[2]} s" data-da="${esc(d.id)}" data-act="${a[0]}">${a[1]}</button>`).join(' ')}</td></tr>`}).join('')||'<tr><td colspan="8" class="muted">ยังไม่มีรายการชำรุดหรือสูญหาย</td></tr>';
}
document.addEventListener('click',e=>{const t=e.target.closest('[data-da]');if(!t)return;
 const d=(S.dmg||[]).find(x=>x.id===t.dataset.da);if(!d)return;const it=IM[d.item],a=t.dataset.act;
 if(a==='wo'&&!t.dataset.sure){t.dataset.sure=1;t.textContent='ยืนยันตัดจำหน่าย?';setTimeout(()=>{if(t.isConnected){delete t.dataset.sure;t.textContent='ตัดจำหน่าย'}},3000);return}
 let m='';
 if(a==='repair'){d.status='ส่งซ่อม';if(it)it.cond='ส่งซ่อม';m='บันทึกส่งซ่อมแล้ว'}
 if(a==='fixed'){d.status='กลับมาใช้งาน';d.done=today();if(it)it.cond='พร้อมใช้';m='อุปกรณ์กลับมาพร้อมใช้งาน'}
 if(a==='found'){d.status='กลับมาใช้งาน';d.done=today();if(it)it.status='พร้อมให้ยืม';m='บันทึกพบคืนแล้ว'}
 if(a==='wo'){d.status='ตัดจำหน่ายแล้ว';d.done=today();if(it)it.status='จำหน่ายแล้ว';m='ตัดจำหน่ายแล้ว'}
 if(!isStaff()){toast('เฉพาะเจ้าหน้าที่ส่วนคลังสินค้า');return}
 d.log=(d.log||[]).concat([{a:m,by:me(),at:new Date().toISOString()}]);save(m);
});
function renderRecords(){
 const q=$('#q').value.trim().toLowerCase(),f=$('#fs').value;
 const rows=[...S.loans].reverse().filter(l=>(!f||status(l)===f)&&(!q||[l.no,l.wo,l.name,l.dept,l.purpose,...l.lines.map(x=>item(x.item).name+' '+item(x.item).asset)].join(' ').toLowerCase().includes(q)));
 $('#recCount').textContent=rows.length+' รายการ';
 $('#recList').innerHTML=rows.map(l=>`<tr><td>${esc(l.no)}${l.wo?`<div class="muted" style="font-size:12px">${esc(l.wo)}</div>`:''}${l.createdBy?`<div class="muted" style="font-size:11.5px" title="บันทึกโดย">${esc(l.createdBy)}</div>`:''}</td><td>${thD(l.date)}</td><td>${esc(l.name)}</td><td>${esc(l.dept)}</td><td>${lineTxt(l)}</td><td>${thD(l.due)}</td><td>${l.ret?thD(l.ret.date):''}</td><td>${pill(l)}</td><td><button class="btn g s" data-view="${esc(l.id)}">ดูใบยืม</button>${l.ret?'':` <button class="btn s" data-ret="${esc(l.id)}">รับคืน</button>`}</td></tr>`).join('')||'<tr><td colspan="9" class="muted">ไม่พบรายการ</td></tr>';
}
let iLim=60;
function renderItems(){
 const opt=(k,lab)=>`<option value="">${lab}</option>`+[...new Set(S.items.map(i=>i[k]).filter(Boolean))].sort().map(v=>`<option value="${esc(v)}">${esc(k==='cat'?catL(v):v)}</option>`).join('');
 for(const [id,k,lab] of [['#icf','cat','ทุกหมวด'],['#ief','energy','ทุกประเภทพลังงาน']]){const e=$(id),v=e.value;e.innerHTML=opt(k,lab);e.value=v}
 const q=$('#iq').value.trim().toLowerCase(),c=$('#icf').value,en=$('#ief').value,st=$('#isf').value;
 const rows=S.items.filter(i=>(!c||i.cat===c)&&(!en||i.energy===en)&&(!st||itemState(i)===st)&&(!q||(i.asset+' '+i.name).toLowerCase().includes(q)));
 $('#itemCount').textContent=(rows.length===S.items.length?'':rows.length+' จาก ')+S.items.length+' รายการ';
 $('#itemList').innerHTML=rows.slice(0,iLim).map(i=>{const t=itemState(i);return `<tr><td class="mono">${esc(i.no)}</td><td class="mono">${esc(i.asset)}</td><td>${esc(i.name)}</td><td class="nw">${esc(i.qty)} ${esc(uL(i))}</td><td>${esc(catL(i.cat))}</td><td>${ico(i.energy)}${esc(i.energy)}</td><td>${thD(i.acq)}</td><td><span class="pill ${SP[t]||'p-dmg'}">${esc(t)}</span></td><td class="nw"><button class="btn g s" data-iqr="${esc(i.id)}" title="ข้อมูลอุปกรณ์และ QR">QR</button> ${isStaff()?`<button class="btn g s" data-edit="${esc(i.id)}">แก้ไข</button> <button class="btn g s" data-del="${esc(i.id)}">ลบ</button>`:''}</td></tr>`}).join('')||'<tr><td colspan="9" class="muted">ไม่พบอุปกรณ์</td></tr>';
 $('#iMore').style.display=rows.length>iLim?'':'none';$('#iMore').textContent=`แสดงเพิ่ม (เหลืออีก ${rows.length-iLim})`;
}

/* ---------- borrow ---------- */
let OPTS='';
function bsText(id){const i=IM[id];return i?`${i.asset} · ${i.name}`:''}
function syncBs(){document.querySelectorAll('#bLines tr,#bkLines tr').forEach(tr=>{const s=tr.querySelector('.bi'),b=tr.querySelector('.bs'),x=tr.querySelector('.bs-x');if(!s||!b)return;if(document.activeElement!==b)b.value=bsText(s.value);b.classList.toggle('has',!!s.value);if(x)x.hidden=!s.value})}
function lockDup(){const sel=[...document.querySelectorAll('.bi')],used=sel.map(e=>e.value);sel.forEach((e,k)=>e.querySelectorAll('option[value]').forEach(o=>{if(!o.value)return;const it=IM[o.value];const dup=used.some((u,j)=>j!==k&&u===o.value&&it&&it.qty<=1);o.disabled=!(avail(o.value)>0)||dup}));syncBs()}
document.addEventListener('change',e=>{if(e.target.classList&&e.target.classList.contains('bi'))lockDup()});
const lineRow=n=>`<tr><td>${n}.</td><td class="bcell"><div class="bsw"><svg class="bs-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input class="bs" type="text" placeholder="ค้นหา: เลขที่ ชื่อ หรือรุ่น…" aria-label="ค้นหาอุปกรณ์ลำดับ ${n}" role="combobox" aria-autocomplete="list" aria-expanded="false" autocomplete="off"><button type="button" class="bs-x" tabindex="-1" aria-label="ล้าง" hidden>×</button></div><select class="bi" hidden aria-hidden="true" tabindex="-1">${OPTS}</select></td><td class="q"><input class="bq" type="number" min="1" value="1" aria-label="จำนวน" autocomplete="off"></td><td class="x"><button type="button" class="btn g s rmLine" aria-label="ลบรายการ">×</button></td></tr>`;
function setLines(n){$('#bLines').innerHTML=Array.from({length:n},(_,i)=>lineRow(i+1)).join('');lockDup()}
setLines(5);
$('#addLine').addEventListener('click',()=>{const tb=$('#bLines'),n=tb.rows.length+1;tb.insertAdjacentHTML('beforeend',lineRow(n));lockDup();tb.rows[n-1].querySelector('.bi').focus()});
/* ---------- searchable item picker ---------- */
let bsCur=null,bsIdx=-1,bsHits=[];
const bsList=document.createElement('div');bsList.className='bsl';bsList.setAttribute('role','listbox');bsList.hidden=true;document.body.appendChild(bsList);
function bsPlace(){if(!bsCur)return;const r=bsCur.getBoundingClientRect(),h=Math.min(360,innerHeight-r.bottom-12),up=h<180&&r.top>260;bsList.style.left=Math.round(r.left)+'px';bsList.style.width=Math.max(Math.round(r.width),300)+'px';if(up){bsList.style.top='';bsList.style.bottom=Math.round(innerHeight-r.top+4)+'px';bsList.style.maxHeight=Math.min(360,r.top-12)+'px'}else{bsList.style.bottom='';bsList.style.top=Math.round(r.bottom+4)+'px';bsList.style.maxHeight=Math.max(160,h)+'px'}}
function bsOpen(inp){bsCur=inp;inp.setAttribute('aria-expanded','true');bsFilter();bsList.hidden=false;bsPlace()}
function bsClose(){if(!bsCur)return;const tr=bsCur.closest('tr'),s=tr&&tr.querySelector('.bi');bsCur.setAttribute('aria-expanded','false');if(s){if(!bsCur.value.trim()&&s.value){s.value='';lockDup();render()}else bsCur.value=bsText(s.value)}bsList.hidden=true;bsCur=null;bsIdx=-1}
function bsFilter(){const tr=bsCur.closest('tr'),sel=tr.querySelector('.bi'),raw=bsCur.value.trim(),q=(raw===bsText(sel.value)?'':raw).toLowerCase().split(/\s+/).filter(Boolean);
 const dis={};sel.querySelectorAll('option[value]').forEach(o=>{if(o.value)dis[o.value]=o.disabled});
 const items=S.items.filter(i=>{if(!q.length)return true;const h=[i.asset,i.name,i.cat,CAT_TH[i.cat]||'',i.energy].join(' ').toLowerCase();return q.every(w=>h.includes(w))})
  .sort((a,b)=>(dis[a.id]?1:0)-(dis[b.id]?1:0)||String(a.cat).localeCompare(String(b.cat))||a.name.localeCompare(b.name,'th')||String(a.asset).localeCompare(String(b.asset)));
 const ok=items.filter(i=>!dis[i.id]).length;bsHits=items.slice(0,80);bsIdx=bsHits.findIndex(i=>!dis[i.id]);
 const hl=s=>{let h=esc(s);q.forEach(w=>{const k=esc(w).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');h=h.replace(new RegExp(k,'gi'),m=>`<mark>${m}</mark>`)});return h};
 let last='';bsList.innerHTML=`<div class="bsl-h">${q.length?`พบ ${items.length} รายการ · พร้อมให้ยืม ${ok}`:`อุปกรณ์ทั้งหมด ${items.length} รายการ · พร้อมให้ยืม ${ok}`}${items.length>80?' · แสดง 80 รายการแรก พิมพ์เพิ่มเพื่อกรอง':''}</div>`+
  (bsHits.map((i,k)=>{const d=dis[i.id],g=i.cat!==last?(last=i.cat,`<div class="bsl-g">${esc(catL(i.cat))}</div>`):'';const st=d?(avail(i.id)>0?'เลือกแล้วในบรรทัดอื่น':itemState(i)):`พร้อม ${avail(i.id)}`;
   return g+`<div class="bsl-o${d?' dis':''}${k===bsIdx?' act':''}" role="option" data-k="${k}" aria-disabled="${d}"><span class="a mono">${hl(String(i.asset))}</span><span class="n">${hl(i.name)}</span><span class="s ${d?'':'ok'}">${esc(st)}</span></div>`}).join('')||'<div class="bsl-e">ไม่พบอุปกรณ์ที่ตรงกับคำค้น</div>')}
function bsMark(){bsList.querySelectorAll('.bsl-o').forEach(o=>o.classList.toggle('act',+o.dataset.k===bsIdx));const a=bsList.querySelector('.bsl-o.act');if(a)a.scrollIntoView({block:'nearest'})}
function bsPick(k){const it=bsHits[k];if(!it||!bsCur)return;const tr=bsCur.closest('tr'),s=tr.querySelector('.bi'),o=[...s.options].find(o=>o.value===it.id);if(!o||o.disabled)return;s.value=it.id;const inp=bsCur;inp.value=bsText(it.id);bsList.hidden=true;bsCur=null;inp.setAttribute('aria-expanded','false');lockDup();render();const q=tr.querySelector('.bq');if(q){q.focus();q.select()}}
['#bLines','#bkLines'].forEach(t=>$(t).addEventListener('focusin',e=>{const b=e.target.closest('.bs');if(b){b.select();bsOpen(b)}}));
['#bLines','#bkLines'].forEach(t=>$(t).addEventListener('input',e=>{const b=e.target.closest('.bs');if(b){if(bsCur!==b)bsOpen(b);else{bsFilter();bsPlace()}}}));
['#bLines','#bkLines'].forEach(t=>$(t).addEventListener('keydown',e=>{const b=e.target.closest('.bs');if(!b||!bsCur)return;const n=bsHits.length;
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const dir=e.key==='ArrowDown'?1:-1;for(let s=0;s<n;s++){bsIdx=(bsIdx+dir+n)%n;if(!bsList.querySelector(`.bsl-o[data-k="${bsIdx}"]`).classList.contains('dis'))break}bsMark()}
 else if(e.key==='Enter'){e.preventDefault();if(bsIdx>=0)bsPick(bsIdx)}
 else if(e.key==='Escape'){e.preventDefault();b.value=bsText(b.closest('tr').querySelector('.bi').value);bsClose();b.blur()}
 else if(e.key==='Tab')bsClose()}));
['#bLines','#bkLines'].forEach(t=>$(t).addEventListener('focusout',e=>{const b=e.target.closest('.bs');if(b&&bsCur===b)setTimeout(()=>{if(bsCur===b&&document.activeElement!==b)bsClose()},120)}));
['#bLines','#bkLines'].forEach(t=>$(t).addEventListener('click',e=>{const x=e.target.closest('.bs-x');if(!x)return;const tr=x.closest('tr');tr.querySelector('.bi').value='';const b=tr.querySelector('.bs');b.value='';lockDup();render();b.focus()}));
bsList.addEventListener('mousedown',e=>e.preventDefault());
bsList.addEventListener('click',e=>{const o=e.target.closest('.bsl-o');if(o&&!o.classList.contains('dis'))bsPick(+o.dataset.k)});
addEventListener('resize',bsPlace);addEventListener('scroll',bsPlace,{passive:true});
['#bLines','#bkLines'].forEach(t=>$(t).addEventListener('click',e=>{const b=e.target.closest('.rmLine');if(!b)return;const tb=b.closest('tbody');if(tb.rows.length<=1){b.closest('tr').querySelector('.bi').value='';lockDup();return}b.closest('tr').remove();[...tb.rows].forEach((r,i)=>{r.cells[0].textContent=(i+1)+'.'});lockDup()}));
function resetBorrow(){$('#b_date').value=today();$('#b_due').value=addDays(today(),3);$('#bErr').textContent='';syncDP()}
$('#fBorrow').addEventListener('reset',()=>setTimeout(()=>{setSelfStaff();setLines(5);resetBorrow();render()}));
$('#b_date').addEventListener('change',render);
$('#fBorrow').addEventListener('submit',async e=>{
 e.preventDefault();
 const g=id=>$('#'+id).value.trim(),err=t=>{$('#bErr').textContent=t};
 const f={date:g('b_date'),due:g('b_due'),name:g('b_name'),dept:g('b_dept'),pos:g('b_pos'),tel:g('b_tel'),purpose:g('b_purpose'),staff:myName(),staffBy:mode==='fb'?me():'',wo:g('b_wo')};
 if(document.querySelector('#fBorrow .dpv.bad'))return err('รูปแบบวันที่ไม่ถูกต้อง ใช้ วว/ดด/ปปปป (พ.ศ.) เช่น 14/12/2569');
 if(!f.date||!f.due||!f.name||!f.dept||!f.purpose||!f.staff)return err('กรุณากรอก วันที่ กำหนดคืน ชื่อ-สกุล หน่วยงาน วัตถุประสงค์ และผู้ส่งมอบ');
 if(f.due<f.date)return err('กำหนดคืนต้องไม่ก่อนวันที่ยืม');
 if(MASTER.depts.length&&!MASTER.depts.includes(f.dept))return err('กรุณาเลือกหน่วยงานจากรายการ (เพิ่มรายชื่อได้ที่ ตั้งค่าทั่วไป)');
 const lines=[],need={};
 let bad='';document.querySelectorAll('#bLines tr').forEach(tr=>{const raw=tr.querySelector('.bi').value;if(!raw)return;const it=IM[raw]?raw:null;if(!it){bad=bad||raw;return}const q=Math.max(1,parseInt(tr.querySelector('.bq').value)||1);lines.push({item:it,qty:q,note:'',cond:''});need[it]=(need[it]||0)+q});
 if(bad)return err('ไม่พบอุปกรณ์ที่เลือกในทะเบียน กรุณาเลือกใหม่');
 if(!lines.length)return err('กรุณาเลือกอุปกรณ์อย่างน้อย 1 รายการ');
 for(const k in need)if(need[k]>avail(k))return err(avail(k)?`${item(k).name} (${item(k).asset}) ยืมได้เพียง ${avail(k)}`:`${item(k).name} (${item(k).asset}) ไม่พร้อมให้ยืม — ${itemState(item(k))}`);
 if(reqUI())return submitReq('loan',{...f,lines},e);
 const y=be(f.date);
 if(mode==='fb'){const sb=e.submitter||$('#fBorrow button[type=submit]');sb.disabled=true;
  try{const {FS,db}=fb,id=uid(),at=new Date().toISOString();let l=null;
   await FS.runTransaction(db,async tx=>{const mref=FS.doc(db,'meta','state'),ms=await tx.get(mref),seq=Object.assign({},(ms.exists()&&ms.data().seq)||{}),n=(+seq[y]||0)+1;seq[y]=n;
    l=JSON.parse(JSON.stringify({id,no:String(n).padStart(3,'0')+'/'+y,...f,lines,ret:null,createdBy:me(),createdAt:at}));tx.set(mref,{seq},{merge:true});tx.set(FS.doc(db,'loans',id),l)});
   LSET.open[id]=l;applyLoans();audit('ออกใบยืม '+l.no,['loans/'+id]);$('#fBorrow').reset();toast('ออกใบยืมเลขที่ '+l.no+' แล้ว');openDoc(id)}
  catch(er){console.error(er);err('ออกใบยืมไม่สำเร็จ: '+(er.code==='permission-denied'?'ไม่มีสิทธิ์':er.message))}
  sb.disabled=false;return}
 S.seq[y]=(S.seq[y]||0)+1;
 const l={id:uid(),no:String(S.seq[y]).padStart(3,'0')+'/'+y,...f,lines,ret:null};
 S.loans.push(l);
 $('#fBorrow').reset();
 save('ออกใบยืมเลขที่ '+l.no+' แล้ว');openDoc(l.id);
});

/* ---------- return ---------- */
function openReturn(id){
 const l=S.loans.find(x=>x.id===id);if(!l)return;
 location.hash='return';
 $('#retPanel').innerHTML=`<div class="sec-h"><h2>รับคืน ${esc(l.no)}</h2>${pill(l)}</div>
 <p style="margin:0 0 12px">${esc(l.name)} · ${esc(l.dept)}<br><span class="muted">ยืม ${thD(l.date)} · กำหนดคืน ${thD(l.due)}</span></p>
 <form autocomplete="off" id="fRet" class="form" novalidate>
  <label><span class="lbl">ชื่อ-สกุลผู้ส่งคืน</span><input id="r_name" value="${esc(l.name)}" required autocomplete="off"></label>
  <label><span class="lbl">หน่วยงาน</span>${MASTER.depts.length?`<select id="r_dept">${[...new Set([l.dept,...MASTER.depts].filter(Boolean))].map(v=>`<option${v===l.dept?' selected':''}>${esc(v)}</option>`).join('')}</select>`:`<input id="r_dept" value="${esc(l.dept)}" list="depts" autocomplete="off">`}</label>
  <label><span class="lbl">วันที่คืน</span><input type="date" id="r_date" value="${today()}" required autocomplete="off"></label>
  <label><span class="lbl">เวลา</span><input type="time" id="r_time" value="${nowT()}" autocomplete="off"></label>
  <div class="full"><span class="lbl">สภาพอุปกรณ์ที่รับคืน</span>${l.lines.map((x,i)=>`<div class="rl"><div class="rr"><span>${esc(item(x.item).name)} <span class="mono muted" style="font-size:13px">${esc(item(x.item).asset)}</span></span><select data-c="${i}" aria-label="สภาพ"><option value="ok">ปกติ</option><option value="dmg">ชำรุด</option><option value="lost">สูญหาย</option></select></div><textarea autocomplete="off" data-dd="${i}" rows="2" hidden aria-label="รายละเอียด"></textarea></div>`).join('')}</div>
  <label class="full"><span class="lbl">หมายเหตุ</span><input id="r_note" autocomplete="off"></label>
  <label class="full"><span class="lbl">เจ้าหน้าที่ผู้รับมอบ <small class="lock-n">🔒 ผู้ที่ล็อกอินอยู่</small></span><input id="r_staff" class="locked" value="${esc(myName())}" readonly tabindex="-1" aria-readonly="true" autocomplete="off"></label>
  <div class="full"><div class="err" id="rErr"></div><div class="actions"><button class="btn r" type="submit">ยืนยันรับคืนครบถ้วน</button></div></div>
 </form>`;
 mountDP($('#retPanel'));markReq($('#retPanel'));
 $('#fRet').addEventListener('change',e=>{const s=e.target.closest('[data-c]');if(!s)return;const t=$('#fRet [data-dd="'+s.dataset.c+'"]');t.hidden=s.value==='ok';t.placeholder=s.value==='lost'?'รายละเอียดการสูญหาย (จำเป็น) เช่น สถานที่ ช่วงเวลา เหตุการณ์':'รายละเอียดการชำรุด (จำเป็น) เช่น อาการ จุดที่เสียหาย สาเหตุ';if(!t.hidden)t.focus()});
 $('#fRet').addEventListener('submit',e=>{
  e.preventDefault();const g=i=>$('#'+i).value.trim();
  if(!g('r_name')||!g('r_date')||!g('r_staff')){$('#rErr').textContent='กรุณากรอกชื่อผู้ส่งคืน วันที่ และผู้รับมอบ';return}
  if(document.querySelector('#fRet .dpv.bad')){$('#rErr').textContent='รูปแบบวันที่ไม่ถูกต้อง ใช้ วว/ดด/ปปปป (พ.ศ.)';return}
  const sels=[...document.querySelectorAll('#fRet [data-c]')],dd=s=>$('#fRet [data-dd="'+s.dataset.c+'"]');
  const miss=sels.find(s=>s.value!=='ok'&&!dd(s).value.trim());
  if(miss){$('#rErr').textContent='กรุณาระบุรายละเอียดของอุปกรณ์ที่ชำรุด/สูญหาย';dd(miss).focus();return}
  S.dmg=S.dmg||[];
  sels.forEach(s=>{const x=l.lines[s.dataset.c],det=dd(s).value.trim();x.cond=s.value;if(s.value!=='ok')x.detail=det;const it=IM[x.item];if(it){if(s.value==='dmg')it.cond='ชำรุด';if(s.value==='lost')it.status='สูญหาย'}
   if(s.value!=='ok')S.dmg.push({id:uid(),item:x.item,loan:l.id,type:s.value==='dmg'?'ชำรุด':'สูญหาย',detail:det,date:g('r_date'),by:g('r_staff'),rec:me(),status:'รอตัดจำหน่าย',log:[{a:'แจ้ง'+(s.value==='dmg'?'ชำรุด':'สูญหาย'),by:me(),at:new Date().toISOString()}]})});
  l.ret={name:g('r_name'),dept:g('r_dept'),date:g('r_date'),time:g('r_time'),staff:myName(),staffBy:mode==='fb'?me():'',note:g('r_note'),by:me(),at:new Date().toISOString()};
  $('#retPanel').innerHTML='<p class="muted">เลือกใบยืมทางซ้ายเพื่อบันทึกการรับคืน</p>';
  save('รับคืน '+l.no+' เรียบร้อย');
 });
 $('#r_name').focus();
}

/* ---------- items ---------- */
let editId=null;
function resetItem(){editId=null;$('#fItem').reset();$('#iTitle').textContent='เพิ่มอุปกรณ์';$('#iErr').textContent='';$('#iPanel').style.display='none';syncDP()}
$('#iCancel').addEventListener('click',resetItem);
$('#i_name').addEventListener('input',()=>{const u=$('#i_unit');if(u&&!u.dataset.man)u.value=guessUnit($('#i_name').value)});
$('#i_unit').addEventListener('change',e=>{e.target.dataset.man=1});
$('#iAdd').addEventListener('click',()=>{resetItem();$('#i_unit').dataset.man='';$('#i_unit').value=MASTER.units[0]||'';$('#iPanel').style.display='';$('#i_asset').focus()});
$('#iMore').addEventListener('click',()=>{iLim+=100;renderItems()});
$('#stTiles').addEventListener('click',e=>{const a=e.target.closest('[data-st]');if(!a)return;const s=$('#isf');if([...s.options].some(o=>o.value===a.dataset.st||o.text===a.dataset.st))s.value=a.dataset.st;else s.value='';$('#iq').value='';$('#icf').value='';$('#ief').value='';iLim=60;renderItems()});
for(const id of ['#iq','#icf','#ief','#isf'])$(id).addEventListener(id==='#iq'?'input':'change',()=>{iLim=60;renderItems()});
$('#fItem').addEventListener('submit',e=>{
 e.preventDefault();const g=i=>$('#'+i).value.trim();
 const d={asset:g('i_asset'),cat:g('i_cat'),name:g('i_name'),energy:g('i_energy'),qty:parseInt(g('i_qty'))||0,unit:g('i_unit')||guessUnit(g('i_name')),status:g('i_status'),cond:g('i_cond'),acq:g('i_acq')};
 if(d.cat&&!MASTER.cats[d.cat]&&!(editId&&IM[editId]&&IM[editId].cat===d.cat)){$('#iErr').textContent='กรุณาเลือกหมวดจากรายการ (เพิ่มหมวดได้ที่ ตั้งค่าทั่วไป)';return}
 if(!d.asset||!d.name||!d.cat||d.qty<1){$('#iErr').textContent='กรุณากรอกเลขที่ทรัพย์สิน หมวด ชื่อ และจำนวนอย่างน้อย 1';return}
 if(S.items.some(i=>i.asset===d.asset&&i.id!==editId)){$('#iErr').textContent='เลขที่ทรัพย์สินนี้มีอยู่แล้ว';return}
 if(editId){const i=IM[editId];if(d.qty<out(editId)){$('#iErr').textContent=`จำนวนต้องไม่น้อยกว่าที่ถูกยืมอยู่ (${out(editId)})`;return}Object.assign(i,d)}
 else S.items.push({id:'a'+d.asset,no:S.items.reduce((m,i)=>Math.max(m,+i.no||0),0)+1,...d});
 const m=editId?'แก้ไขอุปกรณ์แล้ว':'เพิ่มอุปกรณ์แล้ว';resetItem();save(m);
});

/* ---------- document ---------- */
let curDoc=null;
const LOGO='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIkAAADMCAYAAABHsYAWAABTBklEQVR4Xu1dBVzVZxc+dIcIiKISomBhd3d3zo5tOmdM55yznbHZOrvmnN3d3YqFBSiogEoJiEjn93vOve/lf6nL/C7mfb4fv2/CjX+c/3nPec5zzqtF/wH6+voGNWrUqFG7du06pUuXdrW3ty+mra2t/R8+QoOPgPT09PSXL18GBgQEvPDw8PA4d+7cmbi4uDi1HkqlSpUqb9myZdvbt29j8IUafN6Ij49P3L9//8HWrVu3+b8NpUyZMmWPHj16/PO+JBrkhhs3btxs2LBhw/cylnHjxv0aExMTp7nEXz6SkpJSli9fvjInQ9HK/ActLS2tvXv37u/YsWP77N6UmpZGD/3f0A2fUHoe8o5eRcS+lxFq8OFgbqxPxWxMqIZrIapbzo50dbIPI2/evHmnVq1a1VNTU1OlR6dkJHp6enrHjh070aRJk0aZTyEqNpGWHnhIW876Usib+A93hhqoFebGetSxlhP92r0i2VubZPlsLy+vx9WqVasSFxenePqVjAQuZ9iwYUMzv3Pz2Sc0eeNNehOTpNYD1uDjQV9Xm0Z1LE8Tv6mc5SDOnj17vlWrVi2TkpIS8UeFkTRv3rzFiRMnjmd+x4/LL9GWs34f72w0yFc0LF+Ytk9oSob6ukrfM2LEiJHLli1bqjASU1NTs2fPnj23sbEpKH3liBWXadMZ33w9SA0+Pqq72tDJ2W2VDiQxMTHZzc2tlL+/vz9HMN27d++e2UBWHnpEmzUG8lXA4/FrGvrXRaVzNTAw0Bs1atRohSd59uxZgJOTU3Hpq+x7b6LYhJSv4iJpQKSro0VXF3WkUvaWissRFxeX4OTk5Khdq1at2pkN5Ie/LmoM5CtDSmo69Zt7ltLS0xVnbmxsbNikSZOm2jVr1qwpvR7JqWm0/5r/V3aJNAB8g6IpKUmJIqGmTZs21a5atWo1JSNJSaP4TC/U4OtAalo63XseoXSyqNtpFytWrJj0tx6Pw76OK6JBtjhx56XS711cXEpo29raFpL+9o5fuObyfcW45hWidPZmZmYmWUh8TUajQWZoBEMaqITGSDRQCWXC/gvGkNalaULPSmRmrE/hbxNo4d77tOqI1xd8xurDV+FJhrUtS38MrEEWJgakraVFtpZGNGtANTIx/Gqekf8LX/xVKmCqT1N6VyFtbS2a9I8HrTniQ2tH16cOtR3pzJ9tqc6Y/ZSaJruGKJ9P7V2FWlcvzgaFf6dTOkVGJ9Kpuy9pyr+3KC7x6ytVfPFGMqlXFTLU16HTd17SikNeZKCrQxM2eLCRuBUrQH4belHomzh6G5tE5R0LknE23sXMSJ++bVmaejcuSRtOPKYJ/3j8X0/m54Yv3kiquFjzPdl7+TmVLGJB/45rRDVH7aeKQ3fT0VmtqEhBEypgaqC4b9e8QumnlVcpNCqekpJTSUdbi6zMDGlCr0rUo0EJGtauLNUuW4ia/XaEwE5/DfjijcTcRJ/vo39oDLnYW5BrMUvyXNmF6vx0gMp+t4tsLQ3JxtyQ9PR06FV4LL1+m0Bliheg1aPqUUl7C4qITmDPM3TJJZq7w5POz29HFZ2taf+U5jR/zz3q1bAk1Slrx9/xz6knNG+XJ2WUyL4MfPFGkh0cCpmR/+ZeFBIZR2uOedMN7zCufvZoWIK+a+VGRW1MOcAFnAub06k/25LvqyhqMu4I1Ry5n+7AyMoW5h8pkD1Zmuh/ccvRF28k4VEJ5GxnThVKWNGeS88V9xSKcRjD7/2U6ps5oqS9JV1d3IFqjdpPFYbupml9q5BdAWM6efsF7bnsT4ULGtPZuW15OVp5+BG9CP9yugi+6BS4Z0MXqugiU2R2ruvES8mh6wG5rgFTN92if04+zvY1MKqbyzuTsYEu/fDXZeo0/SStPOxNRayN6N7TCI5hgOxU6J8zvlhPsmNCU2peuSj6iOjSg2DqP+8c36erj0KoXU2HHO9Z/XKFqeuMUzR+/Q1KSycy0tfhelaVkta0b2oL9h63l3dmkQ6grUUU+S6BSg3aSUKv07+pK9168ppS8AFfAL44T2Kor00PV3dXGEifOWeow7QT5GRnRr4betAfg2vketuaVLKnSb0qUSFLI3qyoQcFbO5Nwdv7cnpc8YfdnNHA8PR0tflHR0ebHgW84c88c/cV//83jVwoYFNvKlnE/AswEfqyPImZkS75/t2LeRGgzLc7KTgyjv7+uQF1qOXIhFpeMKaLOy8ZLv23U+0yhah3k5JkaarHXMqao970Y/uySh9T3c2WGlcoQn3nniMbS0O6ML8dFbYyoeuLO9G49ddp/Ynsl6/PBZ/0clPYypiQZARFqJ6SYG6kR54ru7KB4Gl36LOFFXZId5HN/BfAUyCe6VLXmUVY5zyDyM7KmD0Laj+ZYWygR7unNKOwqASqNnwPlftuFy0aWpv6NStF87+rRbaWxvTHjrv/5RA+KXxSRmJqqEtbfm3CvANILNwsID09nZJS0mj2jju0ZN/DbC/gsZmtmfSKikmkEv23cTzh909PKmhu+N4XHMsJjkXwILkBx1qogBH5b+5NPyy5RKNWXqUXr9/RxF5VaFy3CnTdO5TO3Q9672P5mPgkjASmsHtKc2rsXkRhGMDrqHj+t7WFIRno6dC03lVpau+qVLzPZoqRtHvMGVSdyjpaUWxCMjn320YYqxO8rU+WrjRg3q57ZGKgS8MkS8asrXdo/u779Hv/qjSiQzmV96PemAP0yP8NmRjpUiU5o1unjB3VLFOI6pa1o1Wj6nHD09i1N9jLjO7iTitH1CO373ao/OxPER/dSIpYGZPX2h4Kj7HhhA+NW3sjS2bgWMiU7qzowgb1cktfRV/QNw1daEibsuxtWk44SoYGOhS0rW+O17pRhSLUfspxqlfeju49i6Axq69TWYcC5LuhJ1X6YTe5FbWgZlWUZL9ZcGlhB8Xv0F1wwyeMUlPTaNeFp9R52gn2Xif/aM3E3O9b7lCfJiV5ufqmUQnadu7pp2gHueKjZjeNK9qzgeAGg/4u2msz/bz6OtdGAjb3ojd7B/DPlUUd6MXrWLLptpHi5VVYuHBjQx1aPKQ2n+DivQ94JMbZue1yPWGkstP7V6Hm44/QDZ/XFLCpF52b14691d6pzanH7DOcJuOYcgP+npaWzilwTTdbXpIW/1Cbwnb1p12Tm1K9MQd5iUSMNH/3Pf6osZ0rfHYGAnw0T9KjgTOtHtmAL/b5e0HU+fdTVNDMgB6s6U5WZhkFN6CMQwEK3NKbivXeQtVH7KMHa7rRqI7uVK2ULRno69B17zB+Yn9oW5rcimV0oGUGvuvw9UCau+MeBe/op/Rn3PCKLtZ0Zk5bajzuMH3TsAQtHlabdLW1OSvC30HdI8OZu9OT/jn5hI0gJyAV33rWl5JT08nn5Vt+maGBLssP8Hk1XG057gLik1Lorl8Epaans0f61OiVj2IkP7YtS7MGVueLPnvbXVqw+z71a1qSM4Kc0lSwnOtG16dBCy6w17G2MKLaZey4V2Tokou8ZMwelDMHgpuMm7v2mDfdW9VNsbxBH/LTiqu098pz0tHW5uUDLY+7Lz+nbeezLg24rTDMNjWKU5e6TtTQvQiZGOkpbAUkGn7Oer6iK49CiSiVXOR8iX1BEwrb0V+lNznj+YombLhBT4OiPwlC7oMbSbe6zgoDWXHwERvIiA5l6ff+qmsozauAQcWTl9FltmD3PQp8HUPXl3TK8eK/fhtP3Wac4if06cZe7FHwu0ZjD/HMlal9K9PaMQ3ot/U3mAc5Nqs1VS1lQz6BUXT81gvF57o7W1G9coU568kJeB9+hrYtk+UlSM2TUlKZrb35JEzB2lqY6LORo56EAL1JRXu6saQzv//P7Xdo4b4HuXqt/MYHNZJSRS1o2fC6fJNWH/GmyRtv0eTelWhMF+W1Gt4BxiAqsQLIdPC7BLmRIN3Fet+/aSn+bAA3At4gJTWNXr6OpeHLL9PjF29p9qDq1L9ZKf499K1L9j6kDb80ZGYWePE6hlYd8aaxXdz5JgNuxS35JzPgfbwCImn9CR86eeclRUTzrBe+wRt+bkitq2X03iPjuvQwhObvvEe35T1N8FR6OtpsFPCm8HJYunDeejpa9F3r0jSuewUeYzW+Z2X+6T/vLB26EfBRlqIPZiS4KPsmt+ALuffyM5rwtwcNbVtayUBwAzHyYvY2TzLQ16aDv7cidyerHB+UX9Ze53rJ1L5VFMtH52kn6WFgJP/btagFTelVhRpWLML/Ro2lwc+H6GV4LAfEUoxYfoW1JRN7V+Ybh1oPRoBVcJaJlgAYhseTMIqJV5YwYgnqWs+ZVo+qz0aM9weHx9HghefpxuPXZKCnzTT/3G9rsAHkhPvPImjlIS/697Qvq+jsrIzoyMxW5FTIjDb+0pjO339FPWefoQR5IfFD4YMZyaHfWzLV7fvqLVdQW1YtRn9IYgh4gBoj91FxG1N6urEnPQx4Q+2nHKMnG3qSvq6MZhdAcAdvcvhGIP3cxZ0s5cqygNB35PksnF5s7ZPl+j1+EUVNfj1MY7qUp0V7sxJyj/wj6cf2Mo7k4oMgfmoBeIHcgNgTGtqfOrnzy54GvaUes87Q0+BoKlLQmJb9WIdp/bzA3bkgrRxVjzAG8dHzSOo66xRVGbaXutZ3oqXD6lBDd3u6t7IbNfjlwAedW/dBUuBmleypplsh9hQD559jZnLbhCaK64a0ttSg7VS/nB3tn96CjA312OWDoPr31BPF65AN4OfGk9c0ZPFF/jxRR4GRDV54gQa3dMtyP47fDKRGvxxiQuv7NlljBRhIeHQi1Skr63jddzXvUxXa13JgA4Hhtp50lKoO30fRcUl0cX47erS2e7YGguPGMoRMCT84f+nIB6CskxV5r+tBq0bWpSPXA6niD3vI79VbvnYXF3TgAXkfCvnuSRBbrB/TgM8HanOfF29ZWyqQlJxC9X4+wKQY4gYAa/TUf2/R6buvmGf4tpXMRSN9hFB58Z77fFN/6VaBaylIIUeuuMIM67R+VZWu3Z7Lz+inlddYdliqqKWSLhWx0Y3HYbxEAdCLAFce5e49BHBuC76V8TTj1l3nVHzrb42plSQmEecDY3j8MoqWHXhIp+6+IiN9XXoXl8QxBlo7kNV1q+dEozu7M/Emxmj2aOhC7Wo5UO1R+6nO6AN0Zm5bKudoRTeWdCL3obs5/spv5LsnmTWgOpkbG1BwRCytOeJFP3UqT9Vdbfm8cJPm7bpPZkZ6NGugLLuBgeCGn7sXRPunNmeCLOOmaPESBb0qnsSeDVzoUUAk1Rixj9JSiddvKS4+CGaPM+fb6mwgADKT5JRUCn8bz8vbtwsu0A/tsnqXvADa2IIWhnwsf594QsPbl1UyEPz+0DV/Kv/9Tqo6fC91/v0kJSWnUdC2PuS/qRddXdKR02OwvyhE1ixtR20mH+fSAthgQeiB2vdc1Y2D87aTj9Gr8BiuMp+dozznLL+Qr0ZiYaxHP8jdOwJBrmN0Lq84l/vPImndMR86N6+9omYzYP458nkRxVLAWmXt+EKDLxDo2bAED65FP02n6Seo24zTnDGt/1nmrQSevnpLvf84w3GQrYWR4ve48CWKmFPpb3dSr0Yl6f7qbtRWLkKKjpWNIC1uK/Mo/xXV5MYvUOmHPRxcb5vQlJ5u/IYLjkGRsWzUcQkp5FrUkm4u60xFC5pSk3GHqVlle7q3qitdW9KR+s45S91nnqbY+IyxqKfntOFr2H7KCUpMTqXyTgWpWz3n/3qY/xn5aiS/9qjENx8B5W3fcC58CeJJxBDzvs8YtLT2qDd7DtDj+no6lJCUQpVL2tDoVVeVTuza4o40uXcVOjSjJXmt6071yysLkuHG4Zp3TWlGLkUsFA1ViAXAlHoHRtGkbyrTT53Ls5uvVMKaA9Anr2TMaK3SStM4csS7+GT2fCaGemRsIKPfpXQ+jr908QKstsdrcYNR98E51R69n48TwDVALNVq4lG++TBsGAtKBbVHH6Q370SKrUt7pjTjEsXwZZf5vWt/akCWJvkbn+SbkeBJR3sl0Hn6Sb6QjeSpKHDkRgBXUZE6AmiQmr75Nh2b1Yr5gbiEZPpm9hmKikng1PDJyyjFzYKhDWjuyj0zmYEAsuEvh+jnru4cLEOgjHgAN3P8uuu0eN99+ufnhnTidgZJFvYmngktDx/ZAJ+aeTQSkHrHbgbye2Bw8IwxCcmKQ3oXn0L7prWgKiVt2KtgycVDs+an+lTLzZb6zDnH5BowvEM5quxiQ98uvMD/xutWjqxHbWsUp+a/HVEYOoxu/vc1uI/oeYjMw84emLva7v9FvhmJeBrxZASEvaPlw+twsAbgiV6w5z63IADwKmhV2D6hCRUqYMzv6TD1BBWzNWWuZPP4xtRq4rEcWyxhUKJRCmkx0mMEgECJwubk8zKKpvx7ky4/CmVmFjUalPo5cPUJpaoj9jLtv/28Hx9bTVdbsrHImw5l01nZnNvv5MF1bCYOJTEplab3q0p/DatN1UfuZ68KrBxVnxKSU5gXEUBcdvlRCKfrGb+rTpVdrGnsmuuK32GZxAPScdoJ/h3+bV/Q+P+1hRyRL0YC1z1nsGwZGb3iKvfa1pMsCcc8AklXW4taVJWV5Pdfec43BbUYYNza61xu/2tYHf43OAdeg7+XyRGlgEK9/dQTHPOg++7bRRfoxl+dSFdOnVd3s6F1R31YXQZZoZGBLvMXYMDQc9P7j7N0bm47+ueXhsycnrrzkvR0dWjOIKV5gzlCLC84PoZEIYnsp83kY5wSo794x4QmHMC+jZUtH9vGN+WyhHegLDgH3wPGtv1U5cHcq3+qz6Il4bVwbhvGNqDAsFjyD5EZ3cDmrp+XkaChqZiNKT/R2y48ZdpcEF4A6OzvW8syCrjnoX9dohN/tOb4wD/0HR26HkhLh8sMBH0tKAI+Xt+D1+ry3+9ixhZpL4C/YamABKDHrNNsXKaSgltKiozy3jS+MRnIPRnSy7Fd3Wn8Og/WqCCQrVrKlmszyw4+Ynq8TfViVMJOtexxQDPZzdkv51bgkQB4NsdCZlSztC0/8VgGa5e1o4nfVKL+884zL2JlbkD9mpXkjR0EIJPA94ulRGB63yo0f5dMcgCAeMN5dplxkj9rbNeKHBflB/LFkyAWAEIiZQ1K47+pqDj2wLB3XDj7prEL/w5PP26SMKJhSy/RzAFVycbCiNPUYUsv098/N2RjQsB5d2UXzhiK9tpCroO2cwEOLZmoy6D1Qdr1j9rOwPnn2YiCJTpZv6C3LC0ApK8f36MSXX0USptOP2aDOjqzteKmZweoz8CJJCan0O+bb7ORIZ4CkJpbWxjQzAHVOcWH8QEg/254h3J8AqCh/ciNQM7iALDLC4bUpBHLrih9ZbtajhSbmELnPGWKfLxu7rfV6VnwO465AGxVkh/IFyMRadmaYz58zBYS8fCO80+pZXVZAQzB5IzNt2nFyHqKFPjh80hFgLt0/0OqV06mMV287wE3bKO5OzklnfZPa87LAzIcyAbAq1QtZc1PoSCYWk88Rr/1lDV6n7krmyqIjKPnrNO0aGgtGt+jAgeKOA4A6Sl4lMkbb3NbJ+Kjeyu7UulsinyoKW0eJ2ONYagIYjeNa6y4R3f9wjnIBCCLELEHlrIG7kXIw+c1/w1kYUP3wrT74jPFe3G+133CMpYwOeCRN8tjIECQdqKVo1Mdx/ywEfUbiYmB7CJg86R/Tjwmd6cCHAcIXHwQwjQ9EPImjl5FxFHVkrKqq1fAGypeyJSJoqCIWNp46gnN6F+NgsJBxHlzC2XNUfv4wo5f70EOtqbscQCMhBjfoyK1qlKMtp31pc1nnlAapdPAFq6sVTlwTVaLQQpsaWZAfZqUol+6V6RHgZFMXKHmAq3ridmtOAhsOeEY8zP4/GuLOtH5ue3ol27uNKpjOTo3py1dnN+Bh+Fc9wmlAfMuUONKRZi/ETh95xVdeRhCgaHvmCFFNRl7BQG/dK/AlWhBxTevUoyOesiyJMDcSJ+NHQYtBZrKrjyERkX+OmN9XnKmb7rNn9W9fgmuIqsbavckZRxkVVsIg/B0jemqLAPwfvFGEaAGhsVwdVRg6YEHzKJyTWbpZWpTszjvzIV2SgiCELvAtaLVAil2eWfZdyEwxFLUqKI9/dihDFeRIYPcPbkZxx8QSePCbz/nR39u96RdE5vx+1CxXTqsLn236AKn2zMGVKdKLjbM00AdV+un/bT+mA9/Z8US1jSxZxWa3rcavwYcx9/HfajVhGNU3sGKdk9qriTivuX7mpfd75fIBvtDLzN14y3+b6TEWP4uy4uHXes7002IlXxlKTg4IuxwdfOxzNsIoGwAw8Rn8/Fra9HIjuVkVe13iVyWEMyyOqF2I0FzNhD5LpGj+3Y1MloqwXXYWRpTAbk8EUuElDs56vGC2U4wjdg54ebjcJr8zy0qYm1M3Ro405k5bSglJY12TGzC4h8QZQD0IoIlxQwSzBaB+LiodQZz2ruJC8sBWlUrqvh+AGxrOmmxd+rVSBYnIb08NacN4aEcu/Y6OfbdSl1+P0l/bL/LhBmYXOf+2+m3DR70bUtXurhIeSe6v0/4UEXngrRsRF1eEqE0w/JUp5wddZl+kr3kXz/Wpk7TTtCQJRfZ62BJ7DnrjCLTWTSkFo1edY0fGCmaVranU7czBvIOk5cU0FkAiCVOnVC7kYj1G8Ep8yIS7wdVeVkn2ToNHLjqzxcHMQFig+i4ZFp+8BHrL1pVK0YeSzvRyT/bkLG+LnWq7cguGKoucxMDNgQo6IGwqHjFHBIwm4CD/G8CWL/RmysCZgGQeBFv4ykgLIaueWcU9q49CuVsCk85+oGRrRy+HsCxA4Ld0Z3L0aM13Wje97WU7gdehyxkZCdZ+QFB+NDFF3lbGOhmz94Losa/HGaVvoOtGZcgDl33p6DIOJ6o1ODng0w+7rr0jJfjc/dkgaoA5qvc8c0YyAyS0lBPh7zl3Ep5x5z1N+8LtVeBMWIKuHA/mAVG0hXyycu3PCAGwFIT8S6BLEz1ady6G+w5kAWc+KMNzdnhSW9iZFwCAPe65bcmFBOfzDcaaabn03CqVVpWKDQz1uMnDsY2ZvU1rg5jnf62lRtT4QCebvAj8EwXFsiefHAcbScf58ASldjvFl7kv2GdR3smsqoKzgXp/tNw9njYjkxVqyi8A96P/h4cp6WJAaflmGbAijRdbbq/ugvp6+mygdYdfYAuzJcdz74rz1mxB/YWy8e60Q3om9lnuU0Vmlosuc6FzFg8JYWRAcZ9vaJOdZyofC4irfeF2j2JEP3CslHaF114wLOQd6y2Av49/YSiYpKo/eQTHOQuH1GHKpbIeApEUQ4kVWKyzOUiBwHvgF1EHzyXqc8AsJzwXFjOrnqFcgALjgLpLADWEx4AFDmkBn/KWy7Rwok0uUs9J+pYx4nnqH2/6CLrN2zMjViNj1TzxtLONH/Xff7snICxn+0nH+cg/eKC9pyVQe7QevJx6ljbkXZMbMrZTwP3wrRWnvUhe0IcIVhYt6KWFBwZy7UoHAt+oJZDkI7qMIzoSdBbeheXQf0D8CYiTnEprP4mdbUbSUEzGZ0NMgiN1FLghpga6dOWM76c3sLq763uqlDJl5UHvVhugt/ImFUEjULrCi4BHggddCJjwlIzbt01brtoPuEod/Tjad8xqSkNWXKJq61w9ai4lrK3oDWj6tHqw9689necdpI2/9pY0ekHj5KuRTR40QWa8I2sZCCA+KrHrFPk8+INGzUAz3brSRjHKq6DdjCXg2NECv5z1wp08PeWTMdvP/+UhUU4ro1jG7I3E2k3AnfBIkNHggdHCngi8EDIqpABbTvnR9HyJVWgcklr9tJAcVvVBOB/hdqNRASlaJ4GiSUFYopJGzyYYcSJ54QSRSx4LKYAlhNg+7mnTOejWQsCHWQ+YDNR7Ns4rhGlpqazFwEQ1MKrYb3/+6QPfd9WJlwqZmtGK0fVZSmjpSmYWln6LTBELm3A8icAERL6eaBPrTXqALkN3klug3dQ2e92UrPxR7lA6PtPDzo7rx2nwSOXX1XUkjCxEZ5hhpy8g6HgR+hUMdMtPFq2fODaZZ7tX6WUDVenEVOtHd2AfzIP9CvvIFvCo+TV4veVOuQEtRsJAGMAIETODDxh1//qRM5FzPlJzA4IvqDiEoA3QbCGKnHg61ieEmBhakAzt9yl7g2c+TOtzQ2pW31ndskCuKDITrRJi5pWkqnigSaVivKTDNFQ5u2zN59+whVkVKmn/nuT45Yf/rpEcwbXoGl9q1KlEgVZV+uzvgc9/rsn/dCuNJ26g+BSFn2t/qkBE3FYTgXQ3inUbtGxyWz0gr5HjCLU/0DmEaGli1lyNpQbzOQPI5q78gNqNRKImNmi5QWs7CACV7hZ6cUxlayrjnZmXDlGMIp4AkbSZ85ZWjqsNmtc8T4YUuvqxRQCZADxCgI4ATxRCFYzM6aosiJeAocy7d8M149AEmUCtJBC5Xb5YSiXBdCa4WIvW+tRCERMg/gHaTPK9DCUysN204uwGH4N4g8E3xtOyhhnG0sjHsUF3PeP4FkpAvAK0snUUt4IwHdAP5IbRNO6WKrQX61OqNVIRCVUtC9mB6GfQGwiag4AsoiHzzOkigg8MUEIjVcA5H3dG5Tg5QZEFsrnnk+Vd3nCEoNSuwAG/KJNE3v47LyQ0Y2H5Q50/em5bVkVD3YW+PvEY6a2QWahloSYAluO8fMpf0ix5uNvrScdY2kBKrpQ2c/sX40q/LCb/tx+l/yComnmwGocezQce5DbWOFd0UwOkvH8/SAF24qYSnpT8V5VyElkJBhcUP/qhFpTYHAXAIKt7AAJQYR83cTTA5eLJUdUbbFWI73DnBHwAaDpT95+yanjNe9QXttBqSPQQxUURoZUEWs5PgfpL4JfbDiI9BXqrX/GNiIjQ13qPvMUezGozVFQQ48McPKPNjz8Fzf++M0XNGtQRichjhEKegNdbaoxaj+TeOjDQTCMc/xjuyc3mCF1xzEhMPYKjGKtDNRuSFtBAyAzguwS3gtjywNCY+jAFX/qVNeJg3noZAE8ZPiszABPIwCjghF/SKjVk2SGNPgDCpgZcslcAN7g0sNgxb9NjXQ5lQRQM5m26TbHJogBsO4jnYbMT9RAMIz3tu9rJrewry2Wu33TmnPwhxYKtGVUc7VhLzWtT1XqN+8cHboRqBQrIQ1FW+eoFVeZJa6baTYrguXtE5twQbDd5BPcT4yl4/f+VcjCRI9HVhyZ1ZKP+fKiDjxxGjcVAioY4qRelXlJgfBoYq/KdPD3Fvzaif/cZCOOkldwAZx75nI/PKmTJK19A24ph4cQpBogKsrqgtqNJEyeupYobKbQcAqgV+R1VAYRBIIKS4KAu1NBui/hP6AROfVnG34dnn4AfcNbzvqxYaA2goJd418O8ZMNBRueXGyrjpRw7rc1efAdAKa1d2MX+nn1NRrUQrk3B5kLnnownFC3C4DQw3ICj4fsAjIFSCkB3ChwHFjGwKnAEETAjvqK8Kr4b129DEpRi/9HdHdFZ05duS9Zfk3gjaS6GwDVZOmAvqDIeCpkqayaw3hQQAS9IltSF9RuJOLiIGjEciEVBpe0Nyf/MJmSCsDSgKqwAIpVKJoBiDtQ5AJRhGqvYBlxYzB1+aF/JPVo6ExHPAJpSp8qrJgX4D5iHqelfJm+byNLg9EUrlCSyYH4Z3KvyvTr+hu09Zwf/xbLGUoLgqcBc7p5vEwegDrQi9AYWrTnfhYWFscohfLyKwtuoFeBseL8hGfE9YJ3lAJBM6YRCKBajaVWCjE/FssZIE0I1AG1G4lvkIzUQdU08/wOlyKWFBgqC0QB1FcQyAlA4gi1vH9oNMcHorhlZ2XCywIMA4DbXrjnPrcUlHMskMUYUCPChZJOBADuPHnNr0cWBPpcCtRQBrZ0owPTWnLwufqIF716HcOxkZQ1BnAzri7uyKly2NsEuvk4jIN1MdwRBo7eZwHEIAIwEajgBeCtUOictukWj6tAnCIFph8Usc4wElSGRUO7gMcTGacjhv4hblEn1G4kotAEbSmEvtLMHaIgcaMBVFvBnIoMRvY7Y2oz6TgHs+gbFvitRwUeDQGAVcXQFwzk9Qp8w/POBKDB6PXHGVbdI6jE1CKBu88i+QJDLQYGFnUTBI5Y8mq42XDQWLKoBR2Z0Yq1MCNXXOXW08yAR0GD17fy7n9sTgDRtui6w02CSh+Ad5CKlHH+leRTqgHwO0i3QcihCg7htsAd39fskbFkAfhOKN5qlVFWoHn6hVOFEjLvAtWduqF2I3kmT+GcCpnLai4SK4FRoKgn+kgALDGTNtxUnFdRGxOWIqKodetJRrWzbvnCrNYSQhxkHSiGoV8YRNueSzJl14qDXlxdRaPUzklNmV8Rqi/IBjH7AwTW/CG1mGepNmIvd/BLuQvccFSfoYcBFY7dK6SA1gQaDgAjvdBRCI+I0v6qw17UuJI9LyMABMzlJEU3VL6FAByiJitzQ54yDXWeazELRV0Gy/TYNTcU1WQASyK8auYGelS+q8nHZYg6kDqhdiMRTCmeNhCAKHlLgUwDbQwCraoWYzcrsh7oUbAuo4EJMYG4Qch2MJtMCI4vPQihFlWLskAIbZK/b75Duy4+ZcUXa0G0tVjchMxl3u57zJpC2CNU+/g7uBKIgZBhCW2qAFw3lrvBrUtTue930fxdnoq1H2m0uBmIlzhFX9yRvcCfOzw53sEyAey48FShU8HnQX7YXt4x+PjlG06bBSCDwAgtAP8Nr9FY0qsExb/Yv0cKLK0oKAL5sa+z2o0E5BMA5RjaPFcdlgmABRCrSMc5YL3lpUX+PmQ3YqIziC0MzBMAzY4Ni8CHIILHvA+4+IVDanH1FE8ySv3IcAQQU6AFdNfFZ5SQiE2OMo4FsQYa1aHBxdzVTRIqHWkkMii0Kjxc243uPYukBmMPsUFhBDliGACcBbza2DXXqGW1YvTk7x6c2mMpgzgaYiDhObAMJSalKbQvuA7SpQc4eD2Ai5iIpyBSsjbPUO5By9quZsaAHAHUgcQQH/QYqRtqNxI8RTgZpJ49G7mQ59NIJa0mRlrJZonJgJuMxi30vqK6+uRVlIJGx7KDJxHyRABrMzwU9Kx9m5ZUVDzBtG75rTHzI7gxmYG+HqS/ULehfJ8Zb+OSuM8WBok4B4AXE/UVZBebfm3Mc16HL73CBJ+U7cX3I0hH5yD4D9SStoxvzJkaCooi+wBVjzFZYrlAEFq2eIY8AoTgqpH12MCwBM/onzEhAUs0lhtINKXA9YHHFsGwtG9aXVC7kcieBlmRDSJkQKjFACjB8dS/lNPtQN1yhVkjAkVWlzpO5FhIFrxBr4mO/8ELZK2PSGsxBhMYIk9nBZpVLkZ/j6lPB68FcGVYKOZhtJvP+LHBgWPZd8VfqRyA5REuHGKps/Pa0rPgaGo35TiFvonP0k7RrHJRuv5XR646YyyG1MthaUNvEDZaavHbEXKyM6d/xzWmq14h3DwG3gZLJUg1AcwbKSdR6iHTgZzy5J+teTxXUUnqixJA86pFFcGxAAwRpF4BOcEGDbG6kS9GIgQwIr8/cFV5jxm4ZZy0AJYHPOngTOCBpLpOBLbPQqJp6xnZWn3gqswApVkASKhf112nA9cCuZ0Dqjhsn4Z4Bp197WoU5xjHubAFj75oNv6wYh4sFO0VSshGXoEg2/pbE6peyoabtzFlMTOQjWGDAsgM0E+MZvZQUPLFLHjZhMeBt4QmFksJDBMpeYOxB2mBROq4++JTzkiQ2gMwLjGYBg8JOB7RhQhgpgmmQ0kBDwVWG/3UuG4YtSEEWupEvhiJ76to7rBD7QPZypwddxVCHQDi6OO3MphWAKO1yxS3ZIYRrZpCM4EsYev4JvTLuuvc87vvSgAHaYKwuv3kNbvnHReeceaEQBk3MDI6gbcegYIN1LgAGrPh4VwGbKcpG29y9lLGIWN4Hpa/yX2q8BMPfmPx3vvZDv7FnBFQ75fuB9NpzyBqKlkGJnxTmeMWlBXQk2xlps/VbMyBE5i17S5XmwXQtCZSXT1dLU4KoY8RwHkik5JCSC2w0QGw/1qGTEKdyBcjwfoMFhGB4bxva/JUopDIDIKnvnthzuelpA+qvhDXHJ7Rii8ouA5RMUbwiblkWPORBbWolvFEQX0GoQ9GNWAu29GZLWWMoxZxeownFIo1MUVANlGoBFdMkaVg9Bb0qCIbEYBcoX55O25Ahw4WN1EANwcpKjzPjsnNOPjNXHQDA3zM4wUH4siicLtHr7zGH4HxXLg20nkmCISxRAHQsiLOwFIFIFiGii+ziAtTmgAhMkL/UH4gX4wE2CjPFLC06OtpK2oeAAK3bvVL0AbJNmaorDrbmTGHAZeNp27wfFksAuBpAUWdmJKm2HkCAiM0k88eWF1xAWuVsaOHa7rxUnfhQTCXzREPoF0BHgcXHISWXQEjLvGjIAejQbeftBkdJBhqOuhRRnNX7VEHqN+cs+QfEk33n0eweg7AsrdwaC1evjArVhg2POCoTuVo0d77PFcNQAV85wU/GrzwIutSpIYFz9pabvxC2jh82RUO2g9e9Vca+ymw7IAscxSVY8Q4+YF8MxIEgAJoppq5VdZ7KwCuQFpM237Bj4XHAFw+hrMgzZ2+SZaNIBZAqivFwWv+XA9CI7YUyICQCqMVFDwDNLP4TBhO3znnmCFdLqn1oCcG1dimvx5m8gtAdoMnG0815pZ5re9OzasWYza41x9nmdqXAsU98D0bT2Yo0mDYmA4NryG2dBuy5DL91rOiUusDgmRwR+1ry8RI8MQoOzWtUpSDYBi7dEmUHV8iC7NHdCzHxwgpxdtMAml1Id+MBOmoaF1E8AmdhZQNRAkfTCWeQASqs7beVdpeBEaBMeEQEWMPPaBDHUcmwZ7IRzVgmrNowFqy/wFvUICGcwG0myIQDdnRj17v6sfiaMyOh2j6u8UXadCC89yUfuzWC5rSuzKtGlGXA11wMWCOHe0ymrtAtqHh69G67mRrYagYEiyAc0AALrgRYdjIiI7eCOSUHcDNR3YkrQetO+bNBij4HcReWBaX/FCbXwtlmhj6JyC8HmQUwLKD2e8DpA7km5EAE//x4LW7b5NSnE4iyhdA4InZ7JiZdvFhMGs5oCeRwt7GlFaMqMuBLICLaKinTZ7PZIU+NI8HhEZTXGIyt2/i5mOrENkmi9nrPTHBACwtJkBCxFR+yC7uiYHR1nMvwvNS0YMM3cmUjbeYv5HWm+C9cBzwXkjjEWgDqw550aCWbmyY2yUqOFSyETuIzkYclXTsKDwuyguT5AN9AHhQbNOGQiKE2dgsSjpOAwAXhX17RJwibTFRN/LVSELexPJFQZyBbjvIA6VA6oaOvV6zz9DmXxtRrZH7adNpWaorAPIIazpuFkr25Z0LstAI6FjbgZ6FxNCGE084WF00pDZN61OFLzqqvJkH3kiB+g64EwzKQSYFYgtak4ELLrCeFam0q70FeT6L4G1JMM8NABk3qbcsWwJjioF4GFSzaN8DnnmyZFht7uATNSYE5GiKR8YlgEBZABpatG/ggRCYu/MejexQTuFtxBh1KXZfek7WEl0JtDD5BbXKFzMjPimN2Unk99CnIiVEIUxseYaUDxkOUslmVYrynrtodbj3LJzmSzgFtElg00W8FlVZzEuNSUiitjUcyK2YBd84cAwQ8YCbQAW6w7STPPAGg/37NC2pGFeFuSBQ3WNcV+VS1nw84CRQ8YUxo9qMgcCiQAcWuNEvh2nyxpssfILqHkuIAKrHEFAjNsBTjWUEBTtIHlBxhh4FbaSiQoxaD1pKUX0GGQcV27eSAcWg8Y94BPC8NAGIxKWOESUDML6/dJUtNcjccttW5f9FvhoJsOaoFxsJ6hAAMhRhJFiKitma8HoMoErssbQztZl0jNd2iImAguZG3MDV4rejPJMVeBeXQqZW+nRgekv2Mii5A1ibBzZ3o8DNvbjeMnjBeRYiY6YZ1vpG4w7zjQCvIoAOvlkDqjG3gxFTUJv5BUezMBv1G+HKnQqb0YwBVZVERjCIvVNbKI3XqOpqw7wGjARPO26wUMSjm2/J/oe8+SS2VcE4Tilphu4+sLfSnTDMTPR47BW+CxDUASrjAHqL8hP5aiQopglqHk8bgN5fAUT1ouNPAOkc+A5E9eAxRLNUx9pOnBIKlZiohyAYRv8wsPHUY5r87y2avuU27+N7cnZrjkHERR0w7zwLghB8otiHjn4Ez1jfUcIXG0IDiAfAz6B1o3NdR2pYvgj/W9oLfPlRMFegpfNXAEgQMB1xCJXh1B4QTVcoXurranHpAKSbtOPOy18219ZzVRele/42JonZVDEVUhwn5J2ANNbLD+SbkfRqVIJ+71edd8MC/tjmyUo00ZsDjP/bg9tBcbMw913cALjtXZOasXYVdDq0EtBvLvmxNi0/lFFVRhNUswlH2LCwLMQlyobb4SLefRrOqjE8lRAvD5x3jnfTxMwSzJL/5o+zHItgKUMVF4p7EwM9MjXW44Aw843PDJQKMAJCSrULIKWeJcZtJaSQjmSwDDr2wBNBTA36XgD8yvdLLvGOG1LZAmo46ZROKw978RCfzAEskF35QJ3Il8C1vGMBWjG8Pi8BeILqjN7PFcwVw+sqDGHeLk/WYWBIv1Y6cdskSuQCEP5g1vwYyaBfdOiJwS+A2IYMBURhIFKMWH6Z0+/SDgVo/7UAKudgxT+9/zxHFZytKGRHX/q1R0UuMEJvC5YVx6zKQNBo3mPmafqxXblsdwwtZmNGkfKpCCjaoUtADPaFVAKMMyAdA4opjGgORzAtBUZyYJZb00r2LHEEhKIebDDwbSZht7qRL54E254CGJ7bYsJRPqmLC9qxJhVRf7+55zjzgGwPTw2270AwWvun/fw7CJOALvWcWaSDlsl+TUuRgS7mixXhCqwUqIJipCZm1nM/j1wVhhgEbC9msKPKDA+FWAOV4YPTWyrpTvIK6Eag0EfGcfLOCxolGYMuRegbmXY37C2W1IweX7SJgvuAVBHGDXU8NCCrDnvT/dVdlT7jgX8EM78YKYFrUX/MQfpr/wNmijE7Zd5OT57vAorhz52e+ba9Sb4YCUZMAMgssDU8JiNjI0bEE1C9o3C1bkwDhVtFRgDd5t4pzanNxGN0aWF77jXB8oPlYPjyK2wkeF2D8oXZSMxN9MjncRTPZDvye2tWkqGyDKoa7KkoECLrwQQj7AMMfkPMPbnsFUI1StlSxWF7mAZH+orinwAMc8m+B7wBEuIIkHgIbFGDwm5fCLKxbw+8ithQQQrRB42hwlDavQyPYeYXXgpb1qOIB54Fo0wX7rrHG0RJazMg59pOOs59RGKJwchwTJZGio9qL3qE8bCB0cZ12SEZzqdO5IuRIMhCLy+4iOebenFwiH4V3AzoPTHMF4zn8VuBtOanjI0DMKoCQ+eGLr1EJ2bLgtEaboW44gpFOgpiNx6H8oVGmwL0qvXKFua5rlM33WZCDoY5vENZquBkxZkKIn+M40RXHWaoIhAuVdScflh8ied/QMzzXUs3Fk2HRsXRjP7VOdZAs1bb6sV4UiSeeNRFwO6Cs8GyhHP5dd0NWn3YK4uRoLaD2hCA3bZQhd5+/pmitQJlfQTs2CELtSYwvvflm0cCMBDUmbBZA2IyAVD84J2wtzH4m9j4ZIW8IPM0AnUiX4wEAuLqI/cysTW0TVkugkn1H0gZkU1gEyMU387LJ/0A2OEbUsMTt16w7A/eBCV13OQt45vQGc8g6lrXib0KYpoB887REY8XnFrO+66mUrtCrTJEPRqWYEOYseU2Tdhwk9X1OybKnsh/5AVG9O1iSB+4ElD9qCGht2eTvMdGCnjCiRs8eEsVMMZSlZ3Aec8g1qhgaUUaDgKw7eQT1LJaRqAK4fW64z5Uv1xhNmgxsgMQvTzwbCKbgxcDV1OtlLVSj5GAtBNS3ciXwBWAO/xtw00q1ncLVfpxN/Wde5b6zDnDXgSuu3NdJzowrQVfxKa/HlJoNmAUg1u4KRhOADM6HjyLZAkBfgbL57hjwB0MZNtvjWnD2IZKBiIFbgDU8TP6V6EtZ/xYA/JgTVcm85DJIDPq27QUzRxQjf+O/QFR4LtwP0jpc0oN2kYuA7fRyiOyefDQsmaWGADYvBFjRyF+Qqng/tMIVsoJ3geAFBIeEWO3nCViaKT0S/Y95A2tBQEHYDokJBdQuwFYarCkoqTg1H9LvhX3gHwzEgFoLxA0onv/sEcgrTnuTdVH7uHCHqJ8VGpv+0YwPS/Qt1lJVrYLahuuGzrUFYcecUYD1hLjH47efMGtFy0z7VSFYS59/jxDFYbuZmIOtRc8kQj4OtR2oBlb7/DSgW1QArb0ogfyhjBMa0bwiCwKx4blDfwOAkQsL0inpRs7Y9nIrkSEfqGyjpbsDRFoY89hnAO0sGL3TsgEkMkg5sGyLLDz4jOeuSIVc2NjJxgcmGlMQ0L6XXHYbrLpsZH6zjvL3i8/ke9Gkh2evIqmpuMP8Z9QZBvc0pW3XhPdfHiCMLwF28QD8ATgG9CugK09EOCtPerDwR6WGSl+WnGFnAdsYw9T082GS/CYaPjdoou8RGGdB0eBwXz4NyYy9frzNFUbuY9mb7/DgSR0tPuntaC5O+7y5kmzt3vysYkh/5Xk82PRvC3E0gIQCkGSAJkBajtNKxXh2lKDCrK0l9sfxh7g/57erwq3VGBwjgCKf9JRXIipoLaDTALKNGRm2OsvP2n4zPgoRgI8CoyiQQvP841C7wsOBPvTCbiXKEh3n8qMBK+R1XTTaeXIurzpNILUoW3KKJXcwbhuPO1LfwyuQeG7+3MGgiEGmFD052AZne8qnw655+Jz9g7uP+xiNw7XPXfXPfpxuWyzoT5/nqUl+x9Ry6qyOAJPtmjdxNYhwJZzT6mopAUTQOUYGtgH8pbU128TeamZ+I2sKIj5buCMYEzQgaCBDGO9IFGAIaKmgzHoAhM33OR+I8GfdJ91Kt9S3Zzw0YwE2Hf1OYuIUeRCRfiv/Q8VYxNQWhd9wxhmB2DsBApv2OUChT6MxRLAZgfou2lXqzgNaV2a4x4UF7E5NIpvol4k3PiLCBlxJyYBAI62prR4SG2aufU2N6Kv+ameYt9iLBNXvEN4DtvAFm48XRocxk9dMraLA7DUVCxRkAfgta1ZnDeKRP8xPBQKc5iIAGC7EsQVOIe/fqjDKn9s9ph5l07UupCVIVZbfdSLBUgfGh/VSLCeQ3MCTzFzUHVe70XHHrZDgdIKgSGaosAFwEPgtW9jk7lqLAW2b8Nc9b/HNKQxq68ww4nAFIotUecBRCsHeAVkF0IqyE95j4qcZi7c/YAnLUNiKUaOrj/uQ2O7VKDrizvRoWsBzN1g6ZPu3ImJjhh9BaLr4v1gaiGfGS9qLqghCZUL5tFCUQ86Hv1JKBzuvexPUbEZc+Sga8HrXeSBLaZIfgx8VCMBbsq1IaDDUVTDMgLAE0A1Vm34Xu6wg9BZpINYGgQrK4A1Gq2giGewrezfJx/T+jENWZAEITOyFXA32FET3YXIrn79O2M3KqBZpaK8w3lZxwI0Y4Bs4hHin+9autLMrXd5+xSHPls5dcfOEsiopICiDWk/OIvnoe/kW6uk0sAWMqp9/p4MHQng/TKKhvwlU9KhLjOtbxWuOosGM3AsgFDRP5T/+0MjX3iS/wLpfjNICZ8Hv+MnLyDkHffhFLc1oVvLuiiVzqUzTwSwZInhLQu/r0U1R+9nFTsG/KLpC/PhARgIdtD85o8z7MmgtYVYCQVEaD8wUQkCZmGQ8Fxzv69FQ9qWocn/3OSMBhOnQQqK1wDwVph0AC0LlhrsGIG9aQpbGVGZ4lYcsIqlRgqIua1MDbhQiDoTHpJFex+wUYtZtkLqmE/DFVXioxtJZoRExVHpwTs4OEMvMPp/eeJicqpi3BPSR6S10i3bsFUIuJlp/96kqX2rUsSuAfw+UOvStBVpKOKTPZObMxmHYTQoLgKn/2jD34PNjTID6vitE5rmeEFhBGBKwQRjh/IR7cvSpjO+ig0BchuziRgLwS1iE3gTqNjQAJ95CM/HwkdfbqQpJC40Lg7WaUyKxs7kuNHIBJz6bVFcIxQMM2s60fUGeQI2YsKThzGcBbts5LESPRo4U9f6suEwBcxkehYUFG27b1KIjyAvELrYp8EZPTZ5xfHbL6hrPSc2YGxTAlkEZqChTQRA41huQK3ot/XX+djRZbh7SrOP5jky46MbCfpKxPKBreJDtvelpxt7KXQnveecodaTjzHV/9Bf1nzUompx2nb+KW9rJsXsQTUoPjGVHPps4X2BoRMJ29mPfu9XlXZffM7Db0DJX/MK4dikdyMXitjdn0v2aOSuVNKGmlSy5w0Rs1vSckJ8YjINWXyJesi3QomJT+IAFqmt6DQEU6wKK49608D55/hlqEu92TuAfwBIGj8WPrqRgC1sNekod+ahGQoCGvz35H9vUoGu/3AqKoD6DTBGnnZm3jQIQeajtd14S5SyDpZcQYUMUGxlhi59xA5dZ5ziUQ3Yj0Y2W01LkeUMbu5K17zCaLm88UkVEDuUGrSDWyVqy/cTFkQX0u3/YmzAvmv+5NB3Cy8/gp3FiLEfl2W0inxofBIxCSYYFey+kSqXKMitnjFyyV9mwGBwk0GSgalcsPsBTymQ9rAIJdyRma2ZrAJqlLbl9R27aKJ+A4HSxl8yMhMUEjFsr0VVe2pRvRh939qNZZDY6q29ZHqzFLj52C8Q6fm47hWYvxDLFbgc/B3HCQodsJVXhfMCbDBg031jXl76QfDRPYkUd55G5GggAJ5QMTwGQ+0wWRljvqWAlgTeQxrrIFDdNakpi6AajzvC+gyxLw8AyrtZZXvq8vtp3iFUyChhVOAyUJJHnAQPB1ochBmo/o7TT9DlRe1pTNfyrKq7Ij8WjMvyfRnNW7PAi8FgStlbUkHz7Icgf+r4pIwkL2gz5ShnEWjRgEj5p1XXlCYWiDQxc2aATQfCdvVjDSluWuZlYOekZjzIpmRhC9p69ikPw8PyBM1Jme92Mj9i32sLOffbxnPYFg6tzbGTjaUxlei/HTss0dSNsg0LEChDi9u1rjP3/6LOBPis7ck7gH1u+CSWm/8CqNyw5RiG1iwbUYcajT3M4h/RpwMPgicemZKpUdZnAJnDxXtBtPW8H/WW12AEsK3J0dmtsxwOVHGZAaYWY0RhMJAYDGheior13sIzy6ADWXF4J/M2HWo5sP4E/An0rRt+bkQmhpdos5ye/xzw2XkSoNus00zXY4I0pITrjz9WDMyFGr1zHSduNM8paFwwtDb9vOoa97L818AScQc4DzSXQwtyZ3ln+r51aU61kUY3/fUId9dhZPiA+edpbLcK3DSGBi9MHQCW/ZjzXj+fIj47TyIwbNkl2j6+Kf3U2Z3HT6AnB3M6sMsnhNWlBm7nycnYlCjzvnkYMHN9SSeq9/MBqlvGjqUB1pZGue6ugeIc5pFBcoCWygVDanFREpqXbjNP0lnPYPqulRt7DzSti94YtIgCIO7ERgJYLpEN5c/uNOrHZ2skoM+XHHhAozu509If6zKd3X7KCVo4tCZ38KHWU3X4Ph4kDBo98+xT6FQDN/fmrdHqjMHQ3ySWF0LfIkr1MAzIE7ErOnp7sJETDAqibXig+8/CqcXEY0RpxHPt28h3Tsf7oAuBcApAf03PhrLtZPG+H5df+mwMBNDy8fHxdXV1lZ0BEau2FmQqRH3KWPh9TRrUQjYz/ocll7ijH/oLjJlAu0a7yceYQUXKC1FxbnvxQK6IYf7QgoDjQGDsWtySK8bSNBuzQbAD6c4Lz5jbwSYJyJiQ+cBA0CYhresAiGGwRIL/gfrsUwV2SD02UyZCF/hsPYnAmDXXuWYzpHUZXmYgfcSQGWQj0IOAYYV6HcsE3DwkCfXK2in0JVJgbAR+cgKIs39PPaYp/95m3cesgdW4egu8Co+hOmP2c6kfQqRBLVyZJwEgP4CEUVS4Pzd89p5EoGsdJ/rrx7qc3eCp7f3nWe7xBXMJVVqXus4cLyATwqRlvKZ/M1duFodMAU1dgnzjJz89nRXq0OKCfFu4+x7tuvScjQMVXmwKjZ0mwJ9gSPDPa5VlB58rvkhPIrD7ynPu9d03tQVnPdsmNGES7Iell2jmlju8ty5GZyHbqOFmy3zKgSvPeWMiiJjEBOic+lewn/GEnhU5UAZZByPzfBbOAwCxO/iXjM9+uZECxFX9sQepQXk7Wj68PhNiogUBk5OxOQA8iXTvXXge1HGQ1krFxfAsmLKMOSaTe1dWLB2QO6LhfMzaa/nezf+p4IsyEoELD0Ko3JCd3AA1tos7B5fomcUPAK9x/n4wXfcKpdhEWSUZO2KiGoyaEFopMu+tiwavO36vaey669wi8jXhizQSgQPX/PkH+/AisO1c24mHDyPrQboqUtbsAP4Du4B5B0bR+hPe8r1/v0580UYi8C4umebvvsc/gJWpPjdflXe0VhrmFx2bxFVoNIFjZJUGMnwVRpIZkTFJtP9qAP9ooBqfZe1Ggw8LjZFooBIaI9FAJTRGooFKaIxEA5XQGIkGKqExEg1UQmMkGqiExkg0UAmNkWigEhoj0UAlNEaigUpojEQDldAYiQYqkUUq4GgZTg0cM+aKavB1obRd1sHBWYykrsNTcqhz5uu6MhooYGFdMcvV0Cw3GqiExkg0UAmNkWigEhoj0UAlNEaigUpojEQDldAYiQYqoda+Gx1dEyrs1Enll+aE+JgXlJjwmuKin1JaqmwjgvyCto4BlXD/OcePT4h9RS+eqGdMppGpIxUsXPe9TyXuXQAlxL6kuHfP3/sz/h+o1Uj09M3JufzI/+d4FIh7F0jREfco2H8/vYt8oJbPlMKqUF0q7NQxx89NTYmnl37bKD3t/9+6zNTSVS3XJTUlgWKj/ehN6HV66buFUlNi1X5dssMnu9wYmxUnO8d2VKnheqrY6B8yL1hBfRdES4dKVZ6Q6+fp6BqRQ+lv1fedaoCOriGZW5Xj46rV5gS5Vpmuhk9VjU/WSKQwL1CG3OutImf3MarPKA8wNi1OuvoZu27lBNtirfLwaR8H2jr6VMihFdVqe5qMzWXTEvILn4WRANraOmRfogeVrTX//74WDqW/z9NnGBjZkJmV8vZpnxqwxFdu/C+ZW6nR02bCZ2MkAIbbFSxcn4qU6P7e90rfqBDZFG2Sp/draWlTqYq/5em1HxPa2npUvt4yMjIpli+HodbANS9IiAum1JSs46MMjOxIV082iE4VXCqMpciQa5QQ+0LVS7PAxj5vBiJgZF4c5pnvU1djo59mey5Gpg6kra36NunoGJBrtWnkeX7wf74mqqD629WMp/cWUETwxWw/VVffkiytK1PJSuNJz8Ay128uUWE0Pbr6H2MULR0q7irbPyav0NbWJ8cyQ8nfa2Ve3/JeuH36m+zfp6XNHsLe5Rsq4tw51882typPVnZ1KTJEtm2tuvBJLTcpSVEUHnSWbp3uyZxJbihoV5efsv8CK7s6Ko0vOxR3G0ha2rIdtz440tMoPiaA/Dz/JG+PySq/vojz+y/FOeGTMhKB5MRI8rk5VeUFKWBbU+VrpCjs+P5En6mlbKDwx8Trlyco6OnOXA/Byq4mGRjLdjNXFz5JIwHevXlIUa9v53qeSAHzCkPT4mRlVyuvL88Ct6pT3vu96kSwv2xWfW6wtKmi6iX/CZ+skQCRIVdyPRkwmdo6hnk64cIO7ThbeV8YmRYjQ+Ocp0V/KMS+9aXEeNnM+pygVuIR9MOHOrn3wbs33rm+TUtLh4zN8rbJkJ1jzhR8XlHYqUteX5qPSKc3YTdy/XxDY3u1fv8nbSQJcUEqTxapsyrYFm9LegYWub4sIT5M1ceQfcmepKNrqvJ1+Y3YqNy3ozcy/YqMJEmFW2VXqKOn8p4UyUNl+tm9hRStwnOBtCpgW13l9+U3EuJe5foVBka2aj2ET9qTpKcr7/ubHfQNrXO9IIglzKxkO0nkhujIBxQZelXVy6iYm/rJKnUDy7A68UkbSV6g6oI4lRupMmAND7pISQmvKcz/kMqvNLMsSaaWZVS+Lj+RnBSVnx+fBZ+9kaiCRcGszUaZEeCzln+FGOhdZO7BMmDn1EHV1+YrPjSx99kbSVJizk9VsVJ9VQasQNzbDMVX2MuTKm+wXfG2rML7WNDVNf6gX/1JG4mqeANIT8tZ5piXlDXw8QZKT89Qn71+KdtxMzcgWC7k0FbVyz4aUpLVOxf/kzYSHT3VwqDEuOyJJRiYKnoamya+9N2mdDOTEsJUMr1AoeJZ9w/+UDA2c871q1KS1bvVyidtJHnRRyQlRmR7wcrUmKu0uWL2SKeUpLdZ/hQaeFTl/TYrUJpMC6jOmvIDxua5G0lCbLBav/aTNhITC8UmozkCKvKs0CETy6y7gmeGl8fEbHUiUa9v5ekiFy/VP0+vUzcKFs5982lUjdWJT9pIVF2Md298sr3JRUp0JR2d3Ev7UMNHvMp+xEZiXDC9CVNtKAX+j4Lh+wJLjSpx1rvIR+/78dnikzUSE0s3MiuQOx8R/upclpPS0tKjEnkQTOekBBN48eRflRcaarDirh+WXCvkqDpgfqvmFpRP1khKVfpNZUwRFX4zy400MnNU+T7gye2ZuRpB7Nu8TXuy/YABLGKgoi69cz3umChfildzE9cnaSSVm2zlwDA3JCVE0LvIh1le4lZthkoPkBgfRnHvct/lG8KnqLDc9SyAkWnRDyJIsrCpSpUa/q3yAQjx36/y/P8rPrjGNTtAJKNvZEfFXfvnufTvcytrYxKyIVOL3CN/IC/xBhDgvYYsbVfnek2h4HerNp1unVK3bFCLLG0qk6VtTbJ36UE6edDNpCTHUkjA4f9qAyrxwY1EHX0zMdF+FBWWdUfvQg7tVJ4wuJHnD/5Sel29TtdU1oBygyo+Ji+o39kjLy/LFT43p1Baavz//TmZ8UkuN7khLS2FPM9lbb+EQq24m2olPDKi5KRIxVc4lB76fxkIgADWsczwXI87v/Hi8b8UGXIpX77mszKSlKQYunygPqWlZu3bsbSplqcLFP5KmXYv7Pz+4mgp7F26EdofPgZCA47Q80fL8u2rP/hy8z5IT0+l8Ffnydsj5246h9LfqfxodOW/erpL8jot0s0D9Z8XoMHc2NSJ4t5l32SlbmDZBNfz6Oooehsh2+84v/DJGkl6ehqlpSZQRMgVenxrBqWnJeR4DUwsS5NZATeV1ygqzEOpIGjn2CFP3XF5Rbk6i8jjePu8vvy9gOU2OTGK/B+toNBA9Qep2UGtRoIbm5wU/V4nD6SnpdC7KC+KCLpIYS9O5DkIsy3aNE/fGxp4TMmLOJUbnqf35RU6usakq2dJKcnK8oW0tOT3/570NK7qQjUX/uosvQ2/k9fDURu0fHx8fF1dXRVFkuePVtKLxxvU9gUafF7AROgK9dcoHfTHibQ0+KygMRINVEJjJBqohMZINFAJjZFooBIaI9FAJTRGooFKqJVMk0LPoAAXzpISwhW/RrO1jp4xz0xLFbJ/LW1F60SSvGmbWykkdRCQbFrZzA3D1GghZNbWNiBdeVN4WmoST00S0M/UG4v3YSJ0Wkq8QlkOel5b14hSkqJJV99c6VySE9/wlEOM0xLHmAFt0jeyJkon7qwTw4EV55CeyjWnNG79kL02JemdElGI48M1wXHhukmB40HxEmMzoHEBQNrhB58jzlkKHG96WrLKm59X5IuRaGnpUrUW+yk9NYmuHWnGx4LRDy4Vx3EdBlVTP8/59PrVGarSdBvp6pmyQcW88SbPi99R5SZbSF9ysWKiHpOhiaxTnpui0tMoNTWemdnHt6fx760K16UyNf5QnHdiQgR5nhtIifEhVLOVMn0dEnCIbIu2oKSkKPI4JpMDlqk5j4zNHcn7xgSqUH+V0vW7f+lHKlVlMhka29HFvRkN43r6Bahiw3V8bDBkzFa9daonC5oqN9lM+gZW/DmpKYnkdX0sxUY/42OJDL5KD6/9xH8zL1iJKjZYTa/8dvAosAr1lfUrT+7MJOsijcnKrjbdPtOHFXMYVVrYuSv5ev5JblWn8wOFhi3oSWCtD6+MpuhI9dVz8sVITAuUlolkdAx4WB6e6qIle/G8dohzoPt4G36XTC1KsoHcONqGL5hloRqKJyDo6S7yuzdP2di1tKlOu/NcRLt7bmC2DwJuIgypRstDVL7uXwoxUGYmOTE+nIfsaesY8VNtYlGCgp9nqLownwzjp3KDS8VfSVe/AN041oGSEsOpZqsjVKnRBrp6uDm/LejZbnp2/y9yb7CKH5B7F4fKDbo26eiZsje1y2Z0uef5QRQtUd3BSADXKpPp7rkMOURk8CW6eqgxD9Sr2HA93T3Xn+JjAvPqIPKMLDGJqgbsvACFM0gEUaATY6Rw0sZmDlS29kKKeePF4zWTEuA+tahK851kZlWOaxMCJpYlqWjJ3vxjZOaUl69VADPX34RdZ5Wbrp5s6bAoWEHxeXr6VvTKdxurytC2UbBwA9LTt1D6/oJ2dfj19i49c/xum6KN6W34bUpKCCUsK49vT+dqMDyOQFp6krwPBmM+M2DCU5y1ySqbuW/WRVsojhXLKJCc+Jb1u3kdVKxOaCckJCiVVy0Kuv9fn4+4o7Bje4oIvkAvfbfyyEic6JPbv5Pv3Tl8cao03coq89joJ3Tn9DeUGBvEirVqzXaRlo7somA4jaVNdf4xUDFeIjvIXG8GDE2KKj4PcVFK8lt+jYv7z1S0ZF+Kiw6gmKiMZnGM4pZ9P3QqyjdYCkwjUBhEquxSipkpRZy7Uv1O18m6SAOl9lF0DWIWrbV9Ux6vkRgXovSZ5lZlFMeqJZ+/gnjH32sVFS3ZhwzkS29+wNAEc2szkJycnKrr7+//vEKFCuXEr00sXP+v7y5gW4PfX6BQLaI02XwRtEakpMRR2IvjFPx8D7nXX0XW9g3p5dNtlE7p7Cat7RtTmRp/kpFJUX4PXGmW5eY/wMK6EqUisJUHyKGBR7IULn3vzqbS1WdRamoS+d3NiGcAtFSoWm7iY4OUxnXbyac7JiW84c8Ie3GSvxPxEZZcfUMb/j20s0WcT1AJ91H0ym8b2WeacP3s/iKl5Ubgle8WsrFvyg+hqrlp7wtLm6pKb/Xz83uq6+3t7d2hQweFOFRXH0Gkbp4GyGQHbA+SGB9B4dx4rUXFzByohPto0jWwJB09E3oTco3MCpSnNyGXyb5ET3Is8x1FBF8hEwtnmVZCLjWAsblVk7U9YCQE9BN5Ad6DJQS7XHjfRFCbxm/DxZW5eAihb1BowCF+uhGQIn7KPOkRN040hwX6/K34anFMwPMHS6l09RlUqdFGnnRtXaQRxyHJ8tbTlOToHPt74mICydTChSKCcR2URdQOpYdQsrz9NPj5XqXTfnz7d6raZGteLsV7QIu9nhReXl6PdC9dunRx/Pjx48QfYCBGpsVVthxkB7wXE4Og2BZPIS6GkYk9vfLbLo8virPULvjZbkpPS6XE+FDeMAh7uAR4rWP96csnm3ltF1A8Nelp9OLxP9n2/8ZFP6cA73X8lrh3/uQTdJ73hgHE7wVEKsl/81rDxoksSBhk5tdjGcHxI8iWIjzoDN0++5yKlOjBf/P2mKSQR+IccExSIFbCZ6elJbGXNLNwpfgYf3rpt503PIKhZf5uBLfwwCK2Qk/No+u/kLFk0HFCXCi/TxjW+wKhAiZgS3H58uVLWqampmahoaFhxsbGilmXCXEhdPNEJ05XNfh64FZ9Ngu4pChZsmQp7ZiYmHdLly5dIv0DonOOKTT4amBiUSqLgZw5c+acn5+fL4ftsJYHDx48NDAwUBpleOtUj4+275sGHw66ehZUrcUeGassQb169epjuWGexNfX98n06dNl1KUE7vVXkmE+7aGiwacBsMZgmDMbyObNm7fCQHCUCgLA0NDQ6MaNGx7u7u6KdBhISY5j6jsi6PyncVYaqA2mBcpRmeqzyNBEecOCiIiIN6VKlSoZGRnJE4KUWCJLS0vLx48f+9ra2mYZjoo6ib/3mjx322vw6QKzbUEgZrebaVxcXGLFihXdsbqIM8hCJSLbefjwoZeDg4OM1coEFNvQmoBB+KgTpMt5CA0+ZaDSXpDMLEvzzmHm1pV4T8PMiI6Ojm3cuHGD27dvqx6nYGhoaHj+/PlL6Rp8NcAKYmdnp3pQf2aMGDFiVGRk5Nuv5kp9hYiJiYlbsGDBov/LD1pbW9vMmDFjVlBQUOhXeA2/WLx58+btsmXLVjg6OqrcCybn8mYm6Ovr6zdo0KBh69at21SuXLmyi4uLS5EiRf67e9LgoyAiIiLKz8/P786dO7fPnj179ujRo4fj4uKyjmfIBv8DgtA7pKbAC9EAAAAASUVORK5CYII=';
const PCSS=`.paper{background:#fff;color:#000;color-scheme:light;font-family:"Sarabun","TH Sarabun New","TH SarabunPSK",sans-serif;font-size:15px;line-height:1.5;width:100%;max-width:794px;margin:0 auto;padding:40px 70px 60px}
.paper .co{text-align:right;line-height:1.3}.paper .co b{font-size:17px}.paper .co small{display:block;font:11px "Times New Roman",Times,serif;margin-right:14px}
.paper .logo{width:66px;display:block;margin:4px 0 0}
.paper .l{display:flex;align-items:flex-end;gap:4px;margin:6px 0;font-weight:700}
.paper .f{font-weight:400}
.paper .f{flex:1;border-bottom:1px solid #000;min-height:1.55em;padding:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.paper .c{text-align:center}
.paper .no{justify-content:flex-end;margin-top:-6px}.paper .no .f{flex:0 0 178px;display:grid;grid-template-columns:1fr auto 1fr;text-align:center}
.paper{position:relative}.paper .qrb{position:absolute;left:150px;top:84px;width:62px;text-align:center;font-size:9px;line-height:1.2;color:#333}.paper .qrb svg{display:block;width:62px;height:62px;margin-bottom:2px}
.paper h4{text-align:center;font-size:18px;font-weight:700;margin:26px 0 30px}
.paper .dt{justify-content:flex-end}.paper .dt .f{flex:0 0 178px;text-align:center}
.paper .two{display:grid;grid-template-columns:1fr 1fr;margin:0}.paper .two .l{margin:2px 0}
.paper .two .l+.l .f{margin-left:0}
.paper .n{width:1.3em}
.paper .pl{text-indent:4.4em;margin:6px 0 0}
.paper .sg{display:grid;grid-template-columns:1fr 1fr;gap:0 60px;margin-top:34px}
.paper .sg .l{margin:4px 0}.paper .sg .f{text-align:center}.paper .sg .p{padding-left:2.2em}
.paper .box{border:2px solid #000;margin-top:30px;padding:28px 0 40px}
.paper .box h5{text-align:center;font-size:15px;font-weight:700;margin:0 0 6px}
.paper .box .sg{margin-top:26px}
.paper .nt{font-size:13px;margin:14px 0 0}
@media print{.paper .qrb{left:64px;top:42px}.paper{max-width:none;width:auto;padding:0;font-size:11.5pt;line-height:1.42}.paper .logo{width:52px}.paper h4{margin:12px 0 14px;font-size:16pt}.paper .l{margin:3px 0}.paper .sg{margin-top:20px}.paper .box{margin-top:16px;padding:14px 0 18px}.paper .box .sg{margin-top:14px}.paper .no{margin-top:-4px}}
.paper .l,.paper .two,.paper li{break-inside:avoid}.paper .ft{break-inside:avoid;page-break-inside:avoid}.paper .box{break-inside:avoid}`;
document.head.insertAdjacentHTML('beforeend','<style>'+PCSS+'</style>');
function paperHTML(l){
 const f=(v,c)=>`<span class="f${c?' c':''}">${esc(v)}</span>`;
 const [n1,n2]=l.no.split('/');
 const it=i=>{const x=l.lines[i];if(!x)return '';const t=item(x.item);return `${t.name}  เลขที่ทรัพย์สิน ${t.asset}  จำนวน ${esc(x.qty)} ${esc(uL(t))}${x.note?' – '+x.note:''}`};
 const r=l.ret||{},cond={dmg:'ชำรุด',lost:'สูญหาย'};
 const bad=l.ret?l.lines.filter(x=>cond[x.cond]).map(x=>item(x.item).name+' '+cond[x.cond]+(x.detail?' ('+x.detail+')':'')):[];
 const nt=[...bad,r.note].filter(Boolean).join(' · ');
 const sig=(a,b)=>`<div class="sg"><div><div class="l">ลงชื่อ ${f('')} ผู้รับมอบ</div><div class="l p">( ${f(a,1)} )</div></div><div><div class="l">ลงชื่อ ${f('')} ผู้ส่งมอบ</div><div class="l p">( ${f(b,1)} )</div></div></div>`;
 return `<div class="co"><b>บริษัท ธนารักษ์พัฒนาสินทรัพย์ จำกัด</b><small>DHANARAK ASSET DEVELOPMENT CO., LTD.</small></div>
 <img class="logo" src="${LOGO}" alt="DAD">${l.id&&typeof qrSvg==='function'?`<div class="qrb">${qrSvg(qrLink('loan',l.id))}<span>สแกนเพื่อรับคืน</span></div>`:''}
 <div class="l no">เลขที่เอกสาร <span class="f"><span>${esc(n1)}</span><span>/</span><span>${esc(n2)}</span></span></div>
 <h4>ใบยืมอุปกรณ์</h4>
 <div class="l dt">วันที่ ${f(thLong(l.date),1)}</div>
 ${l.wo?`<div class="l dt">เลขที่ใบงานแจ้งซ่อม ${f(l.wo,1)}</div>`:''}
 <div class="two"><div class="l">ชื่อ-สกุล ${f(l.name)}</div><div class="l">หน่วยงาน ${f(l.dept)}</div></div>
 <div class="two"><div class="l">ตำแหน่ง ${f(l.pos)}</div><div class="l">เบอร์ติดต่อ ${f(l.tel)}</div></div>
 <div class="two"><div class="l">กำหนดส่งคืนภายในวันที่ ${f(l.due?thLong(l.due):'',1)}</div><div></div></div>
 <div class="l pp">มีความประสงค์จะขอยืมอุปกรณ์เพื่อ ${f(l.purpose)} รายการดังนี้</div>
 ${Array.from({length:Math.max(5,l.lines.length)},(_,i)=>i).map(i=>`<div class="l"><span class="n">${i+1}.</span>${f(it(i))}</div>`).join('')}
 <div class="ft"><p class="pl">ข้าพเจ้าขอรับรองว่าจะดูแลรักษาอุปกรณ์ที่ยืมเป็นอย่างดี โดยหากมีความเสียหายใดๆ หรือมีการสูญหายเกิดขึ้น ข้าพเจ้าจะขอรับผิดชอบทั้งหมดทุกกรณี</p>
 ${sig(l.name,pN(l.staff,l.staffBy))}
 <div class="box"><h5>รายละเอียดการรับคืน</h5>
  <div class="two"><div class="l">ชื่อ-สกุล ${f(r.name)}</div><div class="l">หน่วยงาน ${f(r.dept)}</div></div>
  <div class="l">ได้ส่งคืนอุปกรณ์ตามรายละเอียดข้างต้นครบถ้วนแล้วเมื่อวันที่ ${f(thLong(r.date),1)} เวลา <span class="f c" style="flex:0 0 100px">${esc(r.time?r.time+' น.':'')}</span></div>
  ${sig(pN(r.staff,r.staffBy),r.name)}
  ${nt?`<p class="nt">หมายเหตุ: ${esc(nt)}</p>`:''}
 </div></div>`;
}
function openDoc(id){const l=S.loans.find(x=>x.id===id);if(!l)return;curDoc=l;$('#dTitle').textContent='ใบยืมอุปกรณ์ '+l.no;$('#paper').innerHTML=paperHTML(l);try{$('#dlg').showModal()}catch(e){$('#dlg').setAttribute('open','')}}
$('#dClose').addEventListener('click',()=>$('#dlg').close());
function formHTML(curDoc){
 const no=String(curDoc.no).replace(/["\\]/g,''),K=curDoc._b?'ใบจองใช้ห้อง':'ใบยืมอุปกรณ์';
 const css=PCSS+`body{margin:0;background:#fff}
@page{size:A4;margin:14mm 16mm 16mm;
 @bottom-right{content:"${K} เลขที่ ${no}  ·  หน้า " counter(page) "/" counter(pages);font:11pt Sarabun,sans-serif;color:#444}}
@page :first{@top-left{content:none}@top-right{content:none}}
@page{@top-left{content:"บริษัท ธนารักษ์พัฒนาสินทรัพย์ จำกัด — ${K} (ต่อ)";font:11pt Sarabun,sans-serif;color:#444}@top-right{content:"เลขที่ ${no}";font:bold 11pt Sarabun,sans-serif}}`;
 const h=`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>${K} ${esc(curDoc.no)}</title><link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;700&display=swap" rel="stylesheet"><style>${css}</style></head><body onload="setTimeout(()=>print(),400)"><div class="paper">${curDoc._b?bookHTML(curDoc._b):paperHTML(curDoc)}</div></body></html>`;
 return h}
;
$('#dPrint').addEventListener('click',()=>{if(!curDoc)return;const w=window.open('','_blank');if(!w){toast('เบราว์เซอร์บล็อกหน้าต่างใหม่ — ใช้ปุ่มดาวน์โหลดแทน');return}w.document.open();w.document.write(formHTML(curDoc));w.document.close()});

$('#csv').addEventListener('click',async()=>{
 const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const head=['เลขที่','วันที่ยืม','กำหนดคืน','ชื่อ-สกุล','หน่วยงาน','ตำแหน่ง','เบอร์ติดต่อ','เลขที่ใบงานแจ้งซ่อม','วัตถุประสงค์','เลขที่ทรัพย์สิน','อุปกรณ์','จำนวน','หน่วยนับ','รายละเอียดชำรุด/สูญหาย','ผู้ส่งมอบ','สถานะ','วันที่คืน','เวลาคืน','ผู้ส่งคืน','ผู้รับคืน','สภาพ'];
 const rows=S.loans.flatMap(l=>l.lines.map(x=>[l.no,toBE(l.date),toBE(l.due),l.name,l.dept,l.pos,l.tel,l.wo||'',l.purpose,item(x.item).asset,item(x.item).name,x.qty,uL(item(x.item)),x.detail||x.note||'',pN(l.staff,l.staffBy),ST[status(l)][0],toBE(l.ret?.date),l.ret?.time,l.ret?.name,l.ret?.staff,{ok:'ปกติ',dmg:'ชำรุด',lost:'สูญหาย'}[x.cond]||'']));
 const csv='﻿'+[head,...rows].map(r=>r.map(q).join(',')).join('\r\n');
 saveFile('ทะเบียนใบยืม_'+today()+'.csv',csv,'text/csv;charset=utf-8')
});

/* ---------- ห้อง Workshop: จองใช้ห้อง (ไม่มีขั้นอนุมัติ — บันทึก = ได้ห้องทันที) ---------- */
const RTYPES=['งานซ่อมบำรุง','งานประกอบ / ผลิตชิ้นงาน','งานทดสอบ / ตรวจสอบ','อบรม / สาธิต','ประชุมหน้างาน','อื่น ๆ'];
const RNEEDS=['ไฟฟ้า 220V','ไฟฟ้า 380V (3 เฟส)','ลมอัด','น้ำประปา','ระบบระบายอากาศ'];
const rooms=()=>MASTER.rooms&&MASTER.rooms.length?MASTER.rooms:RM_DEF;
const roomOf=id=>rooms().find(r=>r.id===id)||{id,name:'(ห้องที่ลบแล้ว)',loc:'',cap:0};
const nowS=()=>today()+'T'+nowT();
const bS=b=>b.d1+'T'+b.t1,bE=b=>b.d2+'T'+b.t2;
const locS=iso=>{const d=new Date(iso);return isNaN(d)?'':d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes())};
const bEff=b=>{const e=bE(b),x=b.retReq?locS(b.retReq.at):b.done?locS(b.done.at):'';return x&&x<e?(x>bS(b)?x:bS(b)):e};
const toMs=s=>{const [d,t]=s.split('T'),[y,m,dd]=d.split('-').map(Number),[H,M]=t.split(':').map(Number);return new Date(y,m-1,dd,H,M).getTime()};
const bHours=b=>Math.max(0,(toMs(bE(b))-toMs(bS(b)))/36e5);
const fmtH=h=>(Math.round(h*10)/10).toLocaleString('th-TH');
function bst(b){if(b._pend)return 'pend';if(b.cancel)return 'cx';if(b.done)return 'done';if(b.retReq)return 'chk';const n=nowS();if(n<bS(b))return 'book';if(n<bE(b))return 'use';return 'over'}
const BST={book:['จองแล้ว','p-open'],use:['กำลังใช้งาน','p-dmg'],over:['รอบันทึกคืนห้อง','p-late'],chk:['รอตรวจรับห้อง','p-chk'],done:['ใช้งานเสร็จสิ้น','p-done'],cx:['ยกเลิก','p-cx'],pend:['รออนุมัติ','p-pend']};
const bpill=b=>{const st=bst(b),s=BST[st];return `<span class="pill ${s[1]}">${st==='over'&&b.reqBy?'เลยเวลา — ยังไม่แจ้งคืนห้อง':s[0]}</span>`};
const bWhen=b=>b.d1===b.d2?`${thD(b.d1)} · ${b.t1}–${b.t2} น.`:`${thD(b.d1)} ${b.t1} น. – ${thD(b.d2)} ${b.t2} น.`;
const bookSort=(a,b)=>bS(a).localeCompare(bS(b))||String(a.no).localeCompare(String(b.no));
function clash(room,s,e,skip){return [...(S.bookings||[]),...(typeof pendRooms==='function'?pendRooms():[])].filter(b=>b.room===room&&!b.cancel&&b.id!==skip&&s<bEff(b)&&bS(b)<e).sort(bookSort)}
const canBook=()=>isStaff();
const bkActs=b=>{if(!canBook())return '';const st=bst(b);if(st==='pend')return `<button class="btn r s" data-rv="${esc(b._req.id)}">พิจารณา</button>`;if(st==='chk')return `<button class="btn r s" data-rb-chk="${esc(b.id)}">ตรวจรับห้อง</button>`;return (st==='use'||st==='over'?`<button class="btn s" data-rb-done="${esc(b.id)}">บันทึกคืนห้อง</button>`:'')+(st==='book'?`<button class="btn g s" data-rb-cx="${esc(b.id)}">ยกเลิก</button>`:'')};

/* ปฏิทิน */
const RC={y:+today().slice(0,4),m:+today().slice(5,7),room:'',sel:today()};
const WD=['อา','จ','อ','พ','พฤ','ศ','ส'];
function rcRoomSel(){const e=$('#rcRoom');if(!e)return;const rs=rooms(),v=RC.room||e.value||'';e.innerHTML=(rs.length>1?'<option value="">ทุกห้อง</option>':'')+rs.map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');e.value=rs.some(r=>r.id===v)?v:(rs.length>1?'':rs[0].id);RC.room=e.value}
function dayBk(d){return [...(S.bookings||[]),...pendRooms()].filter(b=>!b.cancel&&(!RC.room||b.room===RC.room)&&b.d1<=d&&b.d2>=d).sort(bookSort)}
const priv=b=>isReq()&&!isMine(b);
function renderRoomCal(){const g=$('#rcGrid');if(!g)return;rcRoomSel();
 const {y,m}=RC,first=new Date(y,m-1,1).getDay(),n=lastDay(y,m),td=today();
 $('#rcMonth').textContent=new Date(y,m-1,1).toLocaleDateString('th-TH-u-ca-buddhist',{month:'long',year:'numeric'});
 let h=WD.map((w,i)=>`<div class="rc-wd${i===0||i===6?' we':''}">${w}</div>`).join('');
 for(let i=0;i<first;i++)h+='<div class="rc-c out"></div>';
 for(let d=1;d<=n;d++){const ds=`${y}-${pad(m)}-${pad(d)}`,L=dayBk(ds),wd=(first+d-1)%7;
  h+=`<button type="button" class="rc-c${ds===td?' td':''}${ds===RC.sel?' sel':''}${wd===0||wd===6?' we':''}${ds<td?' past':''}" data-rc-day="${ds}" aria-label="${esc(thLong(ds))} มีการจอง ${L.length} รายการ"><span class="rc-n">${d}</span>`+
   L.slice(0,3).map(b=>`<span class="rc-ch st-${bst(b)}">${esc(b.d1===ds?b.t1:'00:00')} ${esc(priv(b)?(bst(b)==='pend'?'รออนุมัติ':'ไม่ว่าง'):(b.dept||b.name))}</span>`).join('')+(L.length>3?`<span class="rc-more">+${L.length-3} รายการ</span>`:'')+'</button>'}
 const tail=(7-(first+n)%7)%7;for(let i=0;i<tail;i++)h+='<div class="rc-c out"></div>';
 g.innerHTML=h;renderRcDay()}
function renderRcDay(){const box=$('#rcDay');if(!box)return;const d=RC.sel,L=dayBk(d),td=today();
 const seg=b=>{const s=b.d1<d?0:(+b.t1.slice(0,2)*60+ +b.t1.slice(3)),e=b.d2>d?1440:(+b.t2.slice(0,2)*60+ +b.t2.slice(3));return {l:s/1440*100,w:Math.max(.8,(e-s)/1440*100)}};
 const ticks=[0,3,6,9,12,15,18,21,24].map(t=>`<span style="left:${t/24*100}%">${pad(t)}</span>`).join('');
 box.innerHTML=`<div class="sec-h"><h2>${esc(thLong(d))}</h2>${canAsk()&&d>=td?`<a href="#rbook" class="btn r s rb-new" data-rb-date="${d}">${'+ ขอใช้ห้องวันนี้'}</a>`:''}</div>
 <div class="tl" aria-hidden="true"><div class="tl-bar">${L.map(b=>{const p=seg(b);return `<i class="st-${bst(b)}" style="left:${p.l}%;width:${p.w}%" title="${esc(b.t1+'–'+b.t2+' '+(b.dept||''))}"></i>`}).join('')}${d===td?`<b class="tl-now" style="left:${(new Date().getHours()*60+new Date().getMinutes())/1440*100}%"></b>`:''}</div><div class="tl-t">${ticks}</div></div>`+
 (L.length?`<div class="rc-list">${L.map(b=>`<div class="rc-it"><div class="rc-tm mono">${b.d1===d?esc(b.t1):'…'}–${b.d2===d?esc(b.t2):'…'}</div><div class="rc-bd">${priv(b)?`<b>${bst(b)==='pend'?'มีคำขอรออนุมัติ':'ไม่ว่าง'}</b><span class="muted">${esc(roomOf(b.room).name)}</span>`:`<b>${esc(b.purpose)}</b><span class="muted">${esc(b.name)} · ${esc(b.dept)} · ${esc(roomOf(b.room).name)} · ${esc(b.type)} · ${esc(b.ppl)} คน</span>`}${b.loanNo&&S.loans.some(x=>x.id===b.loan)?`<span class="muted">ยืมอุปกรณ์: ใบยืม <a href="#" data-view="${esc(b.loan)}">${esc(b.loanNo)}</a></span>`:''}</div><div class="rc-st">${bpill(b)}${b._pend||priv(b)?'':`<a href="#" class="btn g s" data-rb-view="${esc(b.id)}">ใบจอง</a>`}${bkActs(b)}</div></div>`).join('')}</div>`:`<p class="muted" style="margin:6px 0 0">ไม่มีการจองในวันนี้${RC.room?' ของ'+esc(roomOf(RC.room).name):''}</p>`)}
$('#rcPrev').addEventListener('click',()=>{RC.m--;if(RC.m<1){RC.m=12;RC.y--}renderRoomCal()});
$('#rcNext').addEventListener('click',()=>{RC.m++;if(RC.m>12){RC.m=1;RC.y++}renderRoomCal()});
$('#rcToday').addEventListener('click',()=>{RC.y=+today().slice(0,4);RC.m=+today().slice(5,7);RC.sel=today();renderRoomCal()});
$('#rcRoom').addEventListener('change',e=>{RC.room=e.target.value;renderRoomCal()});
$('#rcGrid').addEventListener('click',e=>{const c=e.target.closest('[data-rc-day]');if(!c)return;RC.sel=c.dataset.rcDay;renderRoomCal();$('#rcDay').scrollIntoView({block:'nearest',behavior:'smooth'})});

/* ฟอร์มจอง */
const rlineRow=n=>lineRow(n);
function rSetLines(n){$('#bkLines').innerHTML=Array.from({length:n},(_,i)=>rlineRow(i+1)).join('');lockDup()}
function rNextNo(){const y=be($('#bk_d1').value||today());return 'RM-'+String((S.seq['RM'+y]||0)+1).padStart(3,'0')+'/'+y}
const addMin=(t,min)=>{const [H,M]=t.split(':').map(Number);const x=Math.min(23*60+55,H*60+M+min);return pad(Math.floor(x/60))+':'+pad(x%60)};
function resetRoom(d){const td=today(),dd=d&&d>=td?d:td;$('#bk_d1').value=dd;$('#bk_d2').value=dd;
 let t=dd===td?(()=>{const n=new Date(),m=n.getHours()*60+n.getMinutes(),r=Math.ceil(m/30)*30;return pad(Math.min(22,Math.floor(r/60)))+':'+pad(r%60)})():'08:30';$('#bk_t1').value=t;$('#bk_t2').value=addMin(t,180);
 $('#bkErr').textContent='';syncDP();bkConf()}
function renderRoomForm(){const rs=$('#bk_room');if(!rs)return;if(document.activeElement!==rs){const v=rs.value;rs.innerHTML=rooms().map(r=>`<option value="${esc(r.id)}">${esc(r.name)}${r.loc?' · '+esc(r.loc):''}${r.cap?' (จุ '+esc(r.cap)+' คน)':''}</option>`).join('');if(rooms().some(r=>r.id===v))rs.value=v}
 const ty=$('#bk_type');if(!ty.options.length)ty.innerHTML='<option value="">— เลือกประเภท —</option>'+RTYPES.map(t=>`<option>${esc(t)}</option>`).join('');
 const nd=$('#rNeeds');if(!nd.children.length)nd.innerHTML=RNEEDS.map(t=>`<label class="chk"><input type="checkbox" class="r_need" value="${esc(t)}"><span>${esc(t)}</span></label>`).join('');
 const st=$('#bk_staff');if(st&&st.value!==myName())st.value=myName();
 $('#rNextNo').textContent=rNextNo();msField('bk_dept',MASTER.depts,'depts','เลือกหน่วยงาน');
 document.querySelectorAll('#bkLines .bi').forEach(e=>{const v=e.value;e.innerHTML=OPTS;e.value=v});bkConf()}
function bkConf(){const c=$('#bkConf');if(!c)return;const g=id=>$('#'+id).value,room=g('bk_room'),d1=g('bk_d1'),t1=g('bk_t1'),d2=g('bk_d2'),t2=g('bk_t2');
 if(!room||!d1||!t1||!d2||!t2){c.className='full rconf';c.innerHTML='';return}
 const s=d1+'T'+t1,e=d2+'T'+t2;if(e<=s){c.className='full rconf bad';c.innerHTML='เวลาสิ้นสุดต้องหลังเวลาเริ่ม';return}
 const X=clash(room,s,e),hrs=(toMs(e)-toMs(s))/36e5;
 c.className='full rconf '+(X.length?'bad':'ok');
 c.innerHTML=X.length?`<b>ช่วงเวลานี้ไม่ว่าง</b> — ชนกับ ${X.map(b=>`${esc(b.no)} (${esc(bWhen(b))} · ${esc(b.dept||b.name)})`).join(', ')}`:`<b>ห้องว่าง</b> · ${esc(roomOf(room).name)} รวม ${fmtH(hrs)} ชั่วโมง`}
['bk_room','bk_d1','bk_t1','bk_d2','bk_t2'].forEach(id=>{$('#'+id).addEventListener('change',()=>{if(id==='bk_d1'){const a=$('#bk_d1').value,b=$('#bk_d2');if(a&&(!b.value||b.value<a)){b.value=a;syncDP()}$('#rNextNo').textContent=rNextNo()}bkConf()});$('#'+id).addEventListener('input',bkConf)});
rSetLines(3);
$('#rAddLine').addEventListener('click',()=>{const tb=$('#bkLines'),n=tb.rows.length+1;tb.insertAdjacentHTML('beforeend',rlineRow(n));lockDup()});
$('#fRoom').addEventListener('reset',()=>setTimeout(()=>{rSetLines(3);resetRoom();renderRoomForm()}));
$('#fRoom').addEventListener('submit',async e=>{
 e.preventDefault();
 const g=id=>$('#'+id).value.trim(),err=t=>{$('#bkErr').textContent=t};
 const f={room:g('bk_room'),d1:g('bk_d1'),t1:g('bk_t1'),d2:g('bk_d2'),t2:g('bk_t2'),type:g('bk_type'),ppl:parseInt(g('bk_ppl'))||0,name:g('bk_name'),dept:g('bk_dept'),pos:g('bk_pos'),tel:g('bk_tel'),wo:g('bk_wo'),purpose:g('bk_purpose'),needs:[...document.querySelectorAll('.r_need:checked')].map(x=>x.value),note:g('bk_note'),staff:myName(),staffBy:mode==='fb'?me():''};
 if(document.querySelector('#fRoom .dpv.bad'))return err('รูปแบบวันที่ไม่ถูกต้อง ใช้ วว/ดด/ปปปป (พ.ศ.) เช่น 14/12/2569');
 if(!f.room||!f.d1||!f.t1||!f.d2||!f.t2)return err('กรุณาเลือกห้อง วันที่ และเวลาเริ่ม–สิ้นสุด');
 if(!f.name||!f.dept||!f.tel||!f.type||!f.purpose)return err('กรุณากรอก ชื่อ-สกุล หน่วยงาน เบอร์ติดต่อ ประเภทการใช้งาน และวัตถุประสงค์');
 if(f.ppl<1)return err('จำนวนผู้เข้าใช้ต้องอย่างน้อย 1 คน');
 const s=f.d1+'T'+f.t1,en=f.d2+'T'+f.t2;
 if(en<=s)return err('เวลาสิ้นสุดต้องหลังเวลาเริ่ม');
 if(en<=nowS())return err('ช่วงเวลาที่จองผ่านไปแล้ว กรุณาเลือกเวลาใหม่');
 const rm=roomOf(f.room);if(rm.cap&&f.ppl>rm.cap)return err(`${rm.name} รองรับได้ ${rm.cap} คน`);
 if(MASTER.depts.length&&!MASTER.depts.includes(f.dept))return err('กรุณาเลือกหน่วยงานจากรายการ (เพิ่มรายชื่อได้ที่ ตั้งค่าทั่วไป)');
 const X=clash(f.room,s,en);if(X.length)return err('ช่วงเวลานี้ไม่ว่าง — ชนกับใบจอง '+X.map(b=>b.no).join(', '));
 if(!$('#bk_ack').checked)return err('กรุณาทำเครื่องหมายรับทราบข้อปฏิบัติการใช้ห้อง');
 const lines=[],need={};let bad='';
 document.querySelectorAll('#bkLines tr').forEach(tr=>{const raw=tr.querySelector('.bi').value;if(!raw)return;if(!IM[raw]){bad=raw;return}const q=Math.max(1,parseInt(tr.querySelector('.bq').value)||1);lines.push({item:raw,qty:q,note:'',cond:''});need[raw]=(need[raw]||0)+q});
 if(bad)return err('ไม่พบอุปกรณ์ที่เลือกในทะเบียน กรุณาเลือกใหม่');
 for(const k in need)if(need[k]>avail(k))return err(avail(k)?`${item(k).name} (${item(k).asset}) ยืมได้เพียง ${avail(k)}`:`${item(k).name} (${item(k).asset}) ไม่พร้อมให้ยืม — ${itemState(item(k))}`);
 if(reqUI())return submitReq('room',{...f,lines},e);
 const y=be(f.d1),at=new Date().toISOString();
 const mkLoan=(lid,lno,bid,bno)=>({id:lid,no:lno,date:f.d1,due:f.d2,name:f.name,dept:f.dept,pos:f.pos,tel:f.tel,purpose:`ใช้ใน${rm.name} (ใบจอง ${bno}) — ${f.purpose}`,staff:f.staff,staffBy:f.staffBy,wo:f.wo,lines,ret:null,booking:bid});
 if(mode==='fb'){const sb=e.submitter||$('#fRoom button[type=submit]');sb.disabled=true;
  try{const {FS,db}=fb,bid=uid(),lid=lines.length?uid():'';let b=null,l=null;
   await FS.runTransaction(db,async tx=>{const mref=FS.doc(db,'meta','state'),ms=await tx.get(mref),seq=Object.assign({},(ms.exists()&&ms.data().seq)||{});
    const rn=(+seq['RM'+y]||0)+1;seq['RM'+y]=rn;const bno='RM-'+String(rn).padStart(3,'0')+'/'+y;let lno='';
    if(lid){const n=(+seq[y]||0)+1;seq[y]=n;lno=String(n).padStart(3,'0')+'/'+y;l=JSON.parse(JSON.stringify({...mkLoan(lid,lno,bid,bno),createdBy:me(),createdAt:at}))}
    b=JSON.parse(JSON.stringify({id:bid,no:bno,...f,loan:lid,loanNo:lno,cancel:null,done:null,createdBy:me(),createdAt:at}));
    tx.set(mref,{seq},{merge:true});tx.set(FS.doc(db,'bookings',bid),b);if(l)tx.set(FS.doc(db,'loans',lid),l)});
   if(l){LSET.open[lid]=l;applyLoans()}S.bookings=[...(S.bookings||[]).filter(x=>x.id!==b.id),b].sort(bookSort);
   audit('จองห้อง '+b.no+(l?' + ใบยืม '+l.no:''),['bookings/'+bid].concat(l?['loans/'+lid]:[]));
   $('#fRoom').reset();toast('บันทึกการจอง '+b.no+' แล้ว'+(l?' · ออกใบยืม '+l.no:''));RC.sel=b.d1;RC.y=+b.d1.slice(0,4);RC.m=+b.d1.slice(5,7);location.hash='#overview';scrollTo(0,0)}
  catch(er){console.error(er);err('บันทึกไม่สำเร็จ: '+(er.code==='permission-denied'?'ไม่มีสิทธิ์':er.message))}
  sb.disabled=false;return}
 S.seq['RM'+y]=(S.seq['RM'+y]||0)+1;const bid=uid(),bno='RM-'+String(S.seq['RM'+y]).padStart(3,'0')+'/'+y;let lid='',lno='';
 if(lines.length){S.seq[y]=(S.seq[y]||0)+1;lid=uid();lno=String(S.seq[y]).padStart(3,'0')+'/'+y;S.loans.push(mkLoan(lid,lno,bid,bno))}
 const b={id:bid,no:bno,...f,loan:lid,loanNo:lno,cancel:null,done:null,createdBy:'demo',createdAt:at};S.bookings=[...(S.bookings||[]),b];
 $('#fRoom').reset();RC.sel=b.d1;RC.y=+b.d1.slice(0,4);RC.m=+b.d1.slice(5,7);save('บันทึกการจอง '+bno+' แล้ว'+(lno?' · ออกใบยืม '+lno:''));location.hash='#overview';scrollTo(0,0);
});
document.addEventListener('click',e=>{const a=e.target.closest('[data-rb-date]');if(a){const d=a.dataset.rbDate;setTimeout(()=>resetRoom(d),0)}});

/* ทะเบียนการจอง */
function rbFiltered(){const q=($('#rbq').value||'').trim().toLowerCase(),st=$('#rbs').value,rm=$('#rbr').value;
 return [...(S.bookings||[])].sort((a,b)=>bS(b).localeCompare(bS(a))).filter(b=>(!st||bst(b)===st)&&(!rm||b.room===rm)&&(!q||[b.no,b.name,b.dept,b.purpose,b.type,b.loanNo,roomOf(b.room).name].join(' ').toLowerCase().includes(q)))}
function renderRoomList(){const tb=$('#rbList');if(!tb)return;const rr=$('#rbr');if(document.activeElement!==rr){const v=rr.value;rr.innerHTML='<option value="">ทุกห้อง</option>'+rooms().map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('');rr.value=v}
 const L=rbFiltered();$('#rbCount').textContent=`${L.length} รายการ`;
 tb.innerHTML=L.length?L.map(b=>`<tr><td data-l="เลขที่" class="mono"><a href="#" data-rb-view="${esc(b.id)}">${esc(b.no)}</a></td><td data-l="ห้อง / วันเวลา">${esc(roomOf(b.room).name)}<div class="muted" style="font-size:13px">${esc(bWhen(b))}</div></td><td data-l="ผู้ขอใช้">${esc(b.name)}<div class="muted" style="font-size:13px">${esc(b.dept)}</div></td><td data-l="วัตถุประสงค์">${esc(b.purpose)}<div class="muted" style="font-size:13px">${esc(b.type)} · ${esc(b.ppl)} คน</div></td><td data-l="ใบยืมอุปกรณ์">${b.loanNo?(S.loans.some(x=>x.id===b.loan)?`<a href="#" data-view="${esc(b.loan)}">${esc(b.loanNo)}</a>`:`<span class="muted" style="text-decoration:line-through">${esc(b.loanNo)}</span> <small class="muted">ยกเลิก</small>`):'<span class="muted">—</span>'}</td><td data-l="สถานะ">${bpill(b)}${b.cancel&&b.cancel.reason?`<div class="muted" style="font-size:12.5px">${esc(b.cancel.reason)}</div>`:''}</td><td class="rb-act">${bkActs(b)}</td></tr>`).join(''):'<tr><td colspan="7" class="muted">ไม่มีการจอง</td></tr>';
 const over=(S.bookings||[]).filter(b=>['over','chk'].includes(bst(b))).length;const c=$('#rbCnt');if(c)c.textContent=canBook()&&over?over:''}
['#rbq','#rbs','#rbr'].forEach(s=>$(s).addEventListener(s==='#rbq'?'input':'change',renderRoomList));
const bkRow=b=>[b.no,roomOf(b.room).name,toBE(b.d1),b.t1,toBE(b.d2),b.t2,fmtH(bHours(b)),b.name,b.dept,b.pos,b.tel,b.type,b.ppl,b.purpose,b.wo||'',(b.needs||[]).join(' / '),b.note||'',b.loanNo||'',pN(b.staff,b.staffBy||b.createdBy),BST[bst(b)][0],b.done?b.done.cond:'',b.done?b.done.note:'',b.cancel?b.cancel.reason:''];
const BK_HEAD=['เลขที่ใบจอง','ห้อง','วันที่เริ่ม','เวลาเริ่ม','วันที่สิ้นสุด','เวลาสิ้นสุด','ชั่วโมง','ผู้ขอใช้','หน่วยงาน','ตำแหน่ง','เบอร์ติดต่อ','ประเภทการใช้งาน','จำนวนผู้เข้าใช้','วัตถุประสงค์','เลขที่ใบงานแจ้งซ่อม','ระบบที่ต้องใช้','หมายเหตุ','ใบยืมอุปกรณ์','ผู้บันทึก','สถานะ','สภาพห้องหลังใช้','หมายเหตุคืนห้อง','เหตุผลยกเลิก'];
const csvOut=(name,rows)=>{const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';saveFile(name,'\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n'),'text/csv;charset=utf-8')};
$('#rbCsv').addEventListener('click',()=>csvOut('ทะเบียนการจองห้อง_'+today()+'.csv',[BK_HEAD,...rbFiltered().map(bkRow)]));

/* ภาพรวม */
function renderOvRoom(){const box=$('#ovRoom');if(!box)return;const n=nowS();
 const L=(S.bookings||[]).filter(b=>!b.cancel&&!b.done&&bE(b)>n.slice(0,10)+'T00:00'||(!b.cancel&&!b.done&&bst(b)==='over')).sort(bookSort).slice(0,6);
 box.innerHTML=L.length?'<table class="stack"><thead><tr><th>เลขที่</th><th>ห้อง / วันเวลา</th><th>ผู้ขอใช้</th><th>วัตถุประสงค์</th><th>สถานะ</th></tr></thead><tbody>'+L.map(b=>`<tr><td data-l="เลขที่" class="mono"><a href="#" data-rb-view="${esc(b.id)}">${esc(b.no)}</a></td><td data-l="ห้อง / วันเวลา">${esc(roomOf(b.room).name)}<div class="muted" style="font-size:13px">${esc(bWhen(b))}</div></td><td data-l="ผู้ขอใช้">${esc(b.name)}<div class="muted" style="font-size:13px">${esc(b.dept)}</div></td><td data-l="วัตถุประสงค์">${esc(b.purpose)}</td><td data-l="สถานะ">${bpill(b)}</td></tr>`).join('')+'</tbody></table>'
  :`<div class="empty-st"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg><b>ยังไม่มีการจองห้อง</b><span>${isReq()?'<a href="#rbook">ขอใช้ห้อง Workshop →</a>':'ห้องว่างทุกช่วงเวลา'}</span></div>`}

/* รายงาน */
let rpBk=[];
function renderRoomReport(){if(!$('#rpRoomKpis'))return;const P=rpPeriod();
 const all=(S.bookings||[]).filter(b=>b.d1>=P.s&&b.d1<=P.e).sort(bookSort),L=all.filter(b=>!b.cancel);rpBk=all;
 const hrs=L.reduce((a,b)=>a+bHours(b),0),eq=L.filter(b=>b.loanNo).length,cx=all.length-L.length,ppl=L.reduce((a,b)=>a+(+b.ppl||0),0);
 $('#rpRoomKpis').innerHTML=[['การจองห้อง',L.length,'',`ยกเลิก ${cx} รายการ`],['ชั่วโมงใช้งานรวม',fmtH(hrs),'blue',L.length?`เฉลี่ย ${fmtH(hrs/L.length)} ชม./ครั้ง`:'—'],['ผู้เข้าใช้รวม',ppl,'ok','คน (ตามที่ระบุในใบจอง)'],['ยืมอุปกรณ์ร่วม',eq,'',`จาก ${L.length} การจอง`]].map(([k,v,c,s])=>`<div class="kpi ${c}"><span class="kl">${k}</span><b>${v}</b><small>${s}</small></div>`).join('');
 const grp=key=>{const o={};L.forEach(b=>{o[b[key]]=(o[b[key]]||0)+bHours(b)});return Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,10)};
 const bars=rows=>{const max=rows.length?rows[0][1]:0;return rows.map(([k,v])=>`<div class="bar"><span>${esc(k)}</span><i><s style="width:${max?v/max*100:0}%"></s></i><span style="text-align:right">${fmtH(v)}</span></div>`).join('')||'<p class="muted" style="margin:0">ไม่มีข้อมูล</p>'};
 $('#rpRoomType').innerHTML=bars(grp('type'));$('#rpRoomDept').innerHTML=bars(grp('dept'));
 $('#rpRoomList').innerHTML=all.length?all.map(b=>`<tr><td class="mono">${esc(b.no)}</td><td>${esc(roomOf(b.room).name)}</td><td>${esc(bWhen(b))}</td><td>${b.cancel?'-':fmtH(bHours(b))}</td><td>${esc(b.name)}</td><td>${esc(b.dept)}</td><td>${esc(b.type)}</td><td>${bpill(b)}</td></tr>`).join(''):'<tr><td colspan="8" class="muted">ไม่มีการจองห้องในช่วงนี้</td></tr>'}
$('#rpRoomCsv').addEventListener('click',()=>{const P=rpPeriod();csvOut('รายงานการใช้ห้อง_'+P.label.replace(/\s+/g,'_')+'.csv',[BK_HEAD,...rpBk.map(bkRow)])});

/* ตั้งค่าห้อง */
function renderRooms(){const ul=$('#msRooms');if(!ul)return;const rs=rooms();$('#msNrooms').textContent=rs.length+' ห้อง';
 if(ul.contains(document.activeElement))return;
 ul.innerHTML=rs.map(r=>{const n=(S.bookings||[]).filter(b=>b.room===r.id).length;return `<li class="rm"><input class="ms-cn" data-rm="${esc(r.id)}" data-k="name" value="${esc(r.name)}" aria-label="ชื่อห้อง"><input class="ms-cn" data-rm="${esc(r.id)}" data-k="loc" value="${esc(r.loc||'')}" placeholder="ที่ตั้ง" aria-label="ที่ตั้ง"><input class="ms-cn" type="number" min="0" data-rm="${esc(r.id)}" data-k="cap" value="${esc(r.cap||'')}" placeholder="—" aria-label="ความจุ"><span class="ms-u">${n} การจอง <a href="#" data-rm-qr="${esc(r.id)}" onclick="return false">ป้าย QR</a></span><button class="ms-del" data-rm-del="${esc(r.id)}" type="button" aria-label="ลบ ${esc(r.name)}">×</button></li>`}).join('')}
function rmSet(list,msg){MASTER.rooms=list;saveMaster(msg)}
$('#rmAdd').addEventListener('click',()=>{const n=$('#rmIn_name').value.trim().replace(/\s+/g,' '),loc=$('#rmIn_loc').value.trim(),cap=Math.max(0,parseInt($('#rmIn_cap').value)||0);if(!n){toast('กรอกชื่อห้อง');return}if(rooms().some(r=>r.name.toLowerCase()===n.toLowerCase())){toast('มีห้องชื่อนี้แล้ว');return}
 rmSet([...rooms().map(r=>({...r})),{id:'rm'+uid(),name:n,loc,cap}],'เพิ่มห้อง '+n);['#rmIn_name','#rmIn_loc','#rmIn_cap'].forEach(s=>$(s).value='')});
$('#msRooms').addEventListener('change',e=>{const i=e.target.closest('[data-rm]');if(!i)return;const id=i.dataset.rm,k=i.dataset.k;let v=i.value.trim();if(k==='name'&&!v){toast('ชื่อห้องห้ามว่าง');renderRooms();return}if(k==='cap')v=Math.max(0,parseInt(v)||0);
 const list=rooms().map(r=>r.id===id?{...r,[k]:v}:{...r});rmSet(list,'แก้ไขข้อมูลห้อง '+(list.find(r=>r.id===id)||{}).name)});
$('#msRooms').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest('[data-rm]')){e.preventDefault();e.target.blur()}});
$('#msRooms').addEventListener('click',e=>{const b=e.target.closest('[data-rm-del]');if(!b)return;const id=b.dataset.rmDel;
 if((S.bookings||[]).some(x=>x.room===id)){toast('ลบไม่ได้ ห้องนี้มีประวัติการจองแล้ว');return}if(rooms().length<=1){toast('ต้องมีอย่างน้อย 1 ห้อง');return}
 if(!b.dataset.sure){b.dataset.sure=1;b.textContent='ยืนยัน?';setTimeout(()=>{if(b.isConnected){delete b.dataset.sure;b.textContent='×'}},3000);return}
 rmSet(rooms().filter(r=>r.id!==id).map(r=>({...r})),'ลบห้อง '+roomOf(id).name)});

/* ใบจองใช้ห้อง */
function bookHTML(b){const f=(v,c)=>`<span class="f${c?' c':''}">${esc(v)}</span>`;const [n1,n2]=String(b.no).split('/');const rm=roomOf(b.room);
 const L=b.loan?S.loans.find(x=>x.id===b.loan):null;
 const eq=L?L.lines.map((x,i)=>{const t=item(x.item);return `<div class="l"><span class="n">${i+1}.</span>${f(`${t.name}  เลขที่ทรัพย์สิน ${t.asset}  จำนวน ${x.qty} ${uL(t)}`)}</div>`}).join(''):`<div class="l">${f('ไม่มี')}</div>`;
 const d=b.done||{};const sig=(a,la,c,lc)=>`<div class="sg"><div><div class="l">ลงชื่อ ${f('')} ${la}</div><div class="l p">( ${f(a,1)} )</div></div><div><div class="l">ลงชื่อ ${f('')} ${lc}</div><div class="l p">( ${f(c,1)} )</div></div></div>`;
 return `${b.cancel?'<div class="cxstamp">ยกเลิก</div>':''}<div class="co"><b>บริษัท ธนารักษ์พัฒนาสินทรัพย์ จำกัด</b><small>DHANARAK ASSET DEVELOPMENT CO., LTD.</small></div>
 <img class="logo" src="${LOGO}" alt="DAD">
 <div class="l no">เลขที่เอกสาร <span class="f"><span>${esc(n1)}</span><span>/</span><span>${esc(n2)}</span></span></div>
 <h4>ใบจองใช้ห้อง</h4>
 <div class="l dt">วันที่บันทึก ${f(thLong(String(b.createdAt||'').slice(0,10)||b.d1),1)}</div>
 <div class="two"><div class="l">ห้อง ${f(rm.name)}</div><div class="l">ที่ตั้ง ${f(rm.loc||'-')}</div></div>
 <div class="two"><div class="l">ตั้งแต่ ${f(thLong(b.d1)+' เวลา '+b.t1+' น.')}</div><div class="l">ถึง ${f(thLong(b.d2)+' เวลา '+b.t2+' น.')}</div></div>
 <div class="two"><div class="l">รวมเวลาใช้ห้อง ${f(fmtH(bHours(b))+' ชั่วโมง')}</div><div class="l">จำนวนผู้เข้าใช้ ${f(b.ppl+' คน')}</div></div>
 <div class="two"><div class="l">ชื่อ-สกุล ผู้ขอใช้ ${f(b.name)}</div><div class="l">หน่วยงาน ${f(b.dept)}</div></div>
 <div class="two"><div class="l">ตำแหน่ง ${f(b.pos)}</div><div class="l">เบอร์ติดต่อ ${f(b.tel)}</div></div>
 <div class="two"><div class="l">ประเภทการใช้งาน ${f(b.type)}</div><div class="l">เลขที่ใบงานแจ้งซ่อม ${f(b.wo||'-')}</div></div>
 <div class="l pp">วัตถุประสงค์ / รายละเอียดงาน ${f(b.purpose)}</div>
 <div class="l">ระบบที่ต้องใช้ในห้อง ${f((b.needs||[]).join(', ')||'-')}</div>
 ${b.note?`<div class="l">หมายเหตุ ${f(b.note)}</div>`:''}
 <div class="l pp">อุปกรณ์ที่ยืมใช้ในห้อง${b.loanNo?' (ใบยืมเลขที่ '+esc(b.loanNo)+')':''}</div>${eq}
 <div class="ft"><p class="pl">ผู้ขอใช้รับทราบและจะปฏิบัติตามข้อปฏิบัติการใช้ห้อง ได้แก่ สวมอุปกรณ์ป้องกันส่วนบุคคล (PPE) ตามลักษณะงาน ใช้เครื่องมือตามคู่มือ ดูแลความสะอาด และคืนห้องในสภาพเรียบร้อยตามเวลาที่จอง หากเกิดความเสียหายจากการใช้งาน ผู้ขอใช้จะรับผิดชอบตามระเบียบของบริษัท</p>
 ${sig(b.name,'ผู้ขอใช้ห้อง',pN(b.staff,b.staffBy||b.createdBy),'ผู้บันทึกการจอง')}
 <div class="box"><h5>รายละเอียดการคืนห้อง</h5>
  <div class="two"><div class="l">วันที่ ${f(d.date?thLong(d.date):'',1)}</div><div class="l">เวลา ${f(d.time?d.time+' น.':'',1)}</div></div>
  <div class="l">สภาพห้องหลังใช้งาน ${f(d.cond||'')}</div>
  ${sig(b.name,'ผู้คืนห้อง',pN(d.staff,d.by),'ผู้รับคืนห้อง')}
  ${d.note||b.cancel?`<p class="nt">หมายเหตุ: ${esc([d.note,b.cancel?'ยกเลิกการจองเมื่อ '+thDT(b.cancel.at)+' โดย '+pN(b.cancel.staff,b.cancel.by)+(b.cancel.reason?' — '+b.cancel.reason:''):''].filter(Boolean).join(' · '))}</p>`:''}
 </div></div>`}
function openBook(id){const b=(S.bookings||[]).find(x=>x.id===id);if(!b)return;curDoc={no:b.no,_b:b};$('#dTitle').textContent='ใบจองใช้ห้อง '+b.no;$('#paper').innerHTML=bookHTML(b);try{$('#dlg').showModal()}catch(e){$('#dlg').setAttribute('open','')}}

/* คืนห้อง / ยกเลิก */
let RD=null;
function openRd(kind,id){const b=(S.bookings||[]).find(x=>x.id===id);if(!b)return;RD={kind,id};const KT={done:'บันทึกคืนห้อง ',cx:'ยกเลิกการจอง ',ret:'แจ้งคืนห้อง ',chk:'ตรวจรับห้อง '};
 $('#rdTitle').textContent=KT[kind]+b.no;$('#rdInfo').textContent=`${roomOf(b.room).name} · ${bWhen(b)} · ${b.name} (${b.dept})`;
 $('#rdDone').hidden=kind==='cx';$('#rdNoteL').textContent=kind==='cx'?'เหตุผลที่ยกเลิก':'หมายเหตุ (ถ้าพบปัญหา โปรดระบุ)';
 if(kind==='chk'&&b.retReq)$('#rdInfo').textContent+=` · ผู้ขอแจ้งคืนเมื่อ ${thDT(b.retReq.at)} สภาพ: ${b.retReq.cond}${b.retReq.note?' — '+b.retReq.note:''}`;$('#rd_note').value='';$('#rd_cond').selectedIndex=0;$('#rdErr').textContent='';
 const L=b.loan&&S.loans.find(x=>x.id===b.loan),lp=$('#rdLoan');
 lp.hidden=!(L&&!L.ret)||kind==='ret';if(L&&!L.ret)lp.innerHTML=kind==='done'?`อุปกรณ์ตามใบยืม <b>${esc(L.no)}</b> ยังไม่ได้รับคืน — บันทึกคืนห้องแล้ว ไปที่ <a href="#" data-ret="${esc(L.id)}">รับคืนอุปกรณ์</a>`:`ใบยืม <b>${esc(L.no)}</b> ที่ออกพร้อมการจองนี้จะถูกยกเลิกด้วย`;
 $('#rdGo').textContent={done:'บันทึกคืนห้อง',cx:'ยืนยันยกเลิก',ret:'แจ้งคืนห้อง',chk:'ตรวจรับเรียบร้อย'}[kind];$('#rdGo').className='btn r'+(kind==='cx'?' dng':'');
 try{$('#rdlg').showModal()}catch(e){$('#rdlg').setAttribute('open','')}}
$('#rdlg').addEventListener('click',e=>{if(e.target.closest('[data-ret]'))$('#rdlg').close()});
$('#rdGo').addEventListener('click',()=>{if(!RD)return;const b=(S.bookings||[]).find(x=>x.id===RD.id);if(!b)return;const note=$('#rd_note').value.trim(),at=new Date().toISOString();
 if(RD.kind==='ret'){if($('#rd_cond').selectedIndex===1&&!note){$('#rdErr').textContent='กรุณาระบุปัญหาที่พบ';return}const rr={at,by:me()||'demo',name:myName(),cond:$('#rd_cond').value,note};
  if(mode==='fb'){const {FS,db}=fb;FS.updateDoc(FS.doc(db,'bookings',b.id),{retReq:rr,updatedAt:at,updatedBy:me()}).then(()=>{b.retReq=rr;$('#rdlg').close();render();toast('แจ้งคืนห้องแล้ว — รอเจ้าหน้าที่ตรวจรับ');mail('roomret',{id:b.id}).catch(()=>{})}).catch(er=>{$('#rdErr').textContent='แจ้งคืนไม่สำเร็จ: '+(er.code||er.message)})}
  else{b.retReq=rr;$('#rdlg').close();save('แจ้งคืนห้องแล้ว')}return}
 if(RD.kind==='chk'){if($('#rd_cond').selectedIndex===1&&!note){$('#rdErr').textContent='กรุณาระบุปัญหาที่พบ';return}
  b.done={at,date:today(),time:nowT(),by:me()||'demo',staff:myName(),cond:$('#rd_cond').value,note,inspected:true};$('#rdlg').close();save('ตรวจรับห้อง '+b.no+' แล้ว');return}
 if(RD.kind==='done'){if($('#rd_cond').selectedIndex===1&&!note){$('#rdErr').textContent='กรุณาระบุปัญหาที่พบ';return}
  b.done={at,date:today(),time:nowT(),by:me()||'demo',staff:myName(),cond:$('#rd_cond').value,note};$('#rdlg').close();save('บันทึกคืนห้อง '+b.no)}
 else{if(bst(b)!=='book'){$('#rdErr').textContent='ยกเลิกได้เฉพาะการจองที่ยังไม่ถึงเวลาเริ่ม';return}
  b.cancel={at,by:me()||'demo',staff:myName(),reason:note};const L=b.loan&&S.loans.find(x=>x.id===b.loan);let extra='';
  if(L&&!L.ret){S.loans=S.loans.filter(x=>x.id!==L.id);if(LSET.open)delete LSET.open[L.id];extra=' และใบยืม '+L.no}
  $('#rdlg').close();save('ยกเลิกการจอง '+b.no+extra)}});
document.addEventListener('click',e=>{const t=e.target.closest('[data-rb-view],[data-rb-done],[data-rb-cx]');if(!t)return;e.preventDefault();const d=t.dataset;
 if(d.rbView)openBook(d.rbView);else if(d.rbDone)openRd('done',d.rbDone);else if(d.rbCx)openRd('cx',d.rbCx)});
function renderRoomsAll(){try{renderRoomForm();renderRoomCal();renderRoomList();renderOvRoom();renderRooms();renderRoomReport()}catch(e){console.error(e)}}
resetRoom();setInterval(()=>{if(/^#(rcal|rlist|overview)?$/.test(location.hash))renderRoomsAll()},60000);

/* ---------- คำขอจากผู้ขอใช้ (ยืมอุปกรณ์ / ใช้ห้อง) + อนุมัติโดยเจ้าหน้าที่ ---------- */
const canAsk=()=>isReq()||isStaff();
const rqNo=r=>'#'+String(r.id).slice(-5).toUpperCase();
const RQS={pending:['รออนุมัติ','p-pend'],approved:['อนุมัติแล้ว','p-done'],rejected:['ไม่อนุมัติ','p-late'],cancelled:['ยกเลิกแล้ว','p-cx']};
const rqPill=r=>{const s=RQS[r.status]||['-',''];return `<span class="pill ${s[1]}">${s[0]}</span>`};
const rqKind=r=>r.kind==='room'?'ขอใช้ห้อง':'ขอยืมอุปกรณ์';
const rqWhen=r=>r.kind==='room'?bWhen(r):`${thD(r.date)} – ${thD(r.due)}`;
const rqItems=r=>(r.lines||[]).map(x=>`${item(x.item).name} ×${x.qty}`).join(', ');
const pendRooms=()=>(S.reqs||[]).filter(r=>r.status==='pending'&&r.kind==='room'&&r.id!==AVX).map(r=>({id:'req:'+r.id,_pend:true,_req:r,room:r.room,d1:r.d1,t1:r.t1,d2:r.d2,t2:r.t2,name:r.name,dept:r.dept,purpose:r.purpose,type:r.type,ppl:r.ppl,no:'คำขอ '+rqNo(r),by:r.by}));
const isMine=b=>b&&(b.reqBy===(me()||'demo')||b.by===(me()||'demo'));

async function submitReq(kind,data,ev){const err=t=>{$(kind==='room'?'#bkErr':'#bErr').textContent=t};
 delete data.staff;delete data.staffBy;
 const r=JSON.parse(JSON.stringify({id:uid(),kind,status:'pending',by:me()||'demo',byName:myName(),at:new Date().toISOString(),...data,createdBy:me()||'demo'}));
 if(mode==='fb'){const sb=ev&&ev.submitter;if(sb)sb.disabled=true;
  try{const {FS,db}=fb;await FS.setDoc(FS.doc(db,'reqs',r.id),r);S.reqs=[...(S.reqs||[]).filter(x=>x.id!==r.id),r];mail('newreq',{id:r.id}).catch(()=>{})}
  catch(er){console.error(er);if(sb)sb.disabled=false;return err('ส่งคำขอไม่สำเร็จ: '+(er.code==='permission-denied'?'ไม่มีสิทธิ์':er.message))}
  if(sb)sb.disabled=false}
 else{S.reqs=[...(S.reqs||[]),r];save('ส่งคำขอแล้ว')}
 (kind==='room'?$('#fRoom'):$('#fBorrow')).reset();toast(`ส่ง${rqKind(r)} ${rqNo(r)} แล้ว — รอเจ้าหน้าที่อนุมัติ`);location.hash='#myreq';scrollTo(0,0)}

/* คำขอของฉัน */
function renderMyReq(){const box=$('#myReqList');if(!box)return;const L=(S.reqs||[]).filter(r=>r.by===(me()||'demo')).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
 box.innerHTML=L.length?L.map(r=>{const loan=r.loan&&S.loans.find(x=>x.id===r.loan),bk=r.booking&&(S.bookings||[]).find(x=>x.id===r.booking);
  const st=bk?bst(bk):'';
  return `<div class="mrq-c"><div class="mrq-h"><div><b>${rqKind(r)}</b> <span class="mono muted">${rqNo(r)}</span><small class="muted">ส่งเมื่อ ${esc(thDT(r.at))}</small></div>${rqPill(r)}</div>
  <div class="mrq-b">${r.kind==='room'?`<div><span class="muted">ห้อง</span>${esc(roomOf(r.room).name)}</div>`:''}<div><span class="muted">${r.kind==='room'?'วันเวลา':'ยืม – คืน'}</span>${esc(rqWhen(r))}</div><div class="w"><span class="muted">วัตถุประสงค์</span>${esc(r.purpose)}</div>${(r.lines||[]).length?`<div class="w"><span class="muted">อุปกรณ์</span>${esc(rqItems(r))}</div>`:''}</div>
  ${r.status==='rejected'?`<p class="mrq-n bad">เหตุผล: ${esc((r.decision&&r.decision.reason)||'-')}</p>`:''}
  ${r.status==='approved'?`<div class="mrq-r">${loan?`<span>ใบยืม <a href="#" data-view="${esc(loan.id)}" class="mono">${esc(loan.no)}</a> ${pill(loan)}${!loan.ret?` <small class="muted">กำหนดคืน ${thD(loan.due)} · คืนที่ส่วนคลังสินค้า</small>`:''}</span>`:''}${bk?`<span>ใบจอง <a href="#" data-rb-view="${esc(bk.id)}" class="mono">${esc(bk.no)}</a> ${bpill(bk)}</span>`:''}</div>`:''}
  <div class="actions" style="margin:8px 0 0">${r.status==='pending'?`<button class="btn g s" data-rq-cx="${esc(r.id)}">ยกเลิกคำขอ</button>`:''}${bk&&!bk.retReq&&!bk.done&&!bk.cancel&&(st==='use'||st==='over')?`<button class="btn r s" data-rb-ret="${esc(bk.id)}">แจ้งคืนห้อง</button>`:''}</div></div>`}).join('')
  :`<div class="empty-st"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v12H7l-3 3z"/></svg><b>ยังไม่มีคำขอ</b><span>กด "+ ขอยืมอุปกรณ์" หรือ "+ ขอใช้ห้อง" ด้านบน</span></div>`}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-rq-cx]');if(!b)return;
 if(!b.dataset.sure){b.dataset.sure=1;b.textContent='ยืนยันยกเลิก?';setTimeout(()=>{if(b.isConnected){delete b.dataset.sure;b.textContent='ยกเลิกคำขอ'}},3000);return}
 const r=(S.reqs||[]).find(x=>x.id===b.dataset.rqCx);if(!r||r.status!=='pending')return;const at=new Date().toISOString();
 if(mode==='fb'){try{const {FS,db}=fb;await FS.updateDoc(FS.doc(db,'reqs',r.id),{status:'cancelled',cancel:{at},updatedAt:at,updatedBy:me()});r.status='cancelled';r.cancel={at};render();toast('ยกเลิกคำขอแล้ว')}catch(er){toast('ยกเลิกไม่สำเร็จ: '+(er.code||er.message))}}
 else{r.status='cancelled';r.cancel={at};save('ยกเลิกคำขอแล้ว')}});

/* เจ้าหน้าที่: รายการคำขอ */
function rqvRows(){const q=($('#rqq').value||'').trim().toLowerCase(),st=$('#rqs').value,k=$('#rqk').value;
 return [...(S.reqs||[])].sort((a,b)=>String(b.at).localeCompare(String(a.at))).filter(r=>(!st||r.status===st)&&(!k||r.kind===k)&&(!q||[r.name,r.byName,r.dept,r.purpose,rqNo(r)].join(' ').toLowerCase().includes(q)))}
function renderUReqs(){const tb=$('#rqvList');if(!tb)return;const L=rqvRows();$('#rqvCount').textContent=L.length+' รายการ';
 tb.innerHTML=L.length?L.map(r=>`<tr><td data-l="คำขอ" class="mono">${rqNo(r)}<div class="muted" style="font-size:12.5px">${esc(thDT(r.at))}</div></td><td data-l="ประเภท">${rqKind(r)}${r.kind==='room'?`<div class="muted" style="font-size:13px">${esc(roomOf(r.room).name)}</div>`:''}</td><td data-l="ผู้ขอ">${esc(r.name)}<div class="muted" style="font-size:13px">${esc(r.dept)}</div></td><td data-l="วันเวลา">${esc(rqWhen(r))}</td><td data-l="รายละเอียด">${esc(r.purpose)}${(r.lines||[]).length?`<div class="muted" style="font-size:13px">${esc(rqItems(r))}</div>`:''}</td><td data-l="สถานะ">${rqPill(r)}${r.decision&&r.decision.staff?`<div class="muted" style="font-size:12.5px">${esc(pN(r.decision.staff,r.decision.by))}</div>`:''}</td><td>${r.status==='pending'&&isStaff()?`<button class="btn r s" data-rv="${esc(r.id)}">พิจารณา</button>`:`<button class="btn g s" data-rv="${esc(r.id)}">ดู</button>`}</td></tr>`).join(''):'<tr><td colspan="7" class="muted">ไม่มีคำขอ</td></tr>'}
['#rqq','#rqs','#rqk'].forEach(s=>$(s).addEventListener(s==='#rqq'?'input':'change',renderUReqs));
document.addEventListener('click',e=>{const a=e.target.closest('#nav a[href="#reqs"]');if(!a)return;$('#rqk').value=a.dataset.rqk||'';$('#rqs').value='pending';renderUReqs()});
function renderOvReq(){const box=$('#ovReq');if(!box)return;const P=(S.reqs||[]).filter(r=>r.status==='pending');const show=isStaff()&&P.length>0;box.hidden=!show;
 const c=$('#rqCnt2');if(c)c.textContent=isStaff()&&P.length?P.length:'';const c4=$('#rqCnt4');if(c4){const n4=P.filter(r=>r.kind==='loan').length;c4.textContent=isStaff()&&n4?n4:''}const c3=$('#rqCnt3');if(c3){const n3=P.filter(r=>r.kind==='room').length;c3.textContent=isStaff()&&n3?n3:''}
 if(!show)return;box.innerHTML=`<div class="sec-h"><h2>คำขอรออนุมัติ <span class="cnt" style="position:static">${P.length}</span></h2><a href="#reqs" class="muted">ดูทั้งหมด →</a></div>`+P.slice(0,5).map(r=>`<div class="ovrq-it"><span class="mono muted">${rqNo(r)}</span><b>${rqKind(r)}</b><span>${esc(r.name)} · ${esc(r.dept)}</span><span class="muted">${esc(rqWhen(r))}</span><button class="btn r s" data-rv="${esc(r.id)}">พิจารณา</button></div>`).join('')}

/* พิจารณาคำขอ */
let RV=null;
function openRv(id){const r=(S.reqs||[]).find(x=>x.id===id);if(!r)return;RV=r;AVX=r.id;const pend=r.status==='pending'&&isStaff();
 const lines=(r.lines||[]).map((x,i)=>{const it=item(x.item),a=avail(x.item);return `<tr><td>${pend?`<input type="checkbox" class="rv-on" data-i="${i}" checked aria-label="อนุมัติรายการนี้">`:''}</td><td>${esc(it.name)}<div class="muted mono" style="font-size:12.5px">${esc(it.asset)}</div></td><td>${pend?`<input type="number" class="rv-q" data-i="${i}" min="1" value="${esc(x.qty)}" style="width:70px">`:esc(x.qty)} ${esc(uL(it))}</td><td>${a>=x.qty?`<span class="pill p-done">ว่าง ${a}</span>`:`<span class="pill p-late">${a?'ว่างเพียง '+a:esc(itemState(it))}</span>`}</td></tr>`}).join('');
 let roomTxt='';if(r.kind==='room'){const X=clash(r.room,bS(r),bE(r));roomTxt=`<div class="rconf ${X.length?'bad':'ok'}" style="margin:8px 0">${X.length?'<b>ช่วงเวลาชน</b> — '+X.map(b=>esc(b.no+' '+bWhen(b))).join(', '):'<b>ห้องว่าง</b> ตามช่วงเวลาที่ขอ'}</div>`}
 AVX='';
 $('#rvTitle').textContent=`${rqKind(r)} ${rqNo(r)}`;const draftBtn=r.kind==='loan'?`<button class="btn g s" type="button" id="rvDraft">ดูใบยืม${r.status==='pending'?' (ร่าง)':''}</button>`:'';
 $('#rvBody').innerHTML=`${draftBtn?`<div class="rv-top">${draftBtn}<span class="muted">ข้อมูลที่ผู้ขอกรอกในรูปแบบใบยืมอุปกรณ์</span></div>`:''}<div class="rv-g">
  <div><span class="muted">ผู้ขอ</span>${esc(r.name)}${r.pos?' · '+esc(r.pos):''}</div><div><span class="muted">หน่วยงาน</span>${esc(r.dept)}</div>
  <div><span class="muted">เบอร์ติดต่อ</span>${esc(r.tel||'-')}</div><div><span class="muted">ส่งโดยบัญชี</span>${esc(r.byName||'')} <small class="muted">${esc(r.by)}</small></div>
  ${r.kind==='room'?`<div><span class="muted">ห้อง</span>${esc(roomOf(r.room).name)}</div><div><span class="muted">วันเวลา</span>${esc(bWhen(r))}</div><div><span class="muted">ประเภทงาน / ผู้เข้าใช้</span>${esc(r.type)} · ${esc(r.ppl)} คน</div><div><span class="muted">ระบบที่ต้องใช้</span>${esc((r.needs||[]).join(', ')||'-')}</div>`
   :`<div><span class="muted">วันที่ยืม</span>${thD(r.date)}</div><div><span class="muted">กำหนดคืน</span>${pend?`<input type="date" id="rv_due" value="${esc(r.due)}">`:thD(r.due)}</div>`}
  <div class="w"><span class="muted">วัตถุประสงค์</span>${esc(r.purpose)}</div>${r.wo?`<div><span class="muted">เลขที่ใบงานแจ้งซ่อม</span>${esc(r.wo)}</div>`:''}${r.note?`<div class="w"><span class="muted">หมายเหตุ</span>${esc(r.note)}</div>`:''}</div>
  ${roomTxt}
  ${lines?`<h3 class="rv-h">อุปกรณ์ที่ขอ${pend?' <small class="muted">(ติ๊กออกได้ถ้าไม่อนุมัติบางรายการ)</small>':''}</h3><table class="rv-t"><tbody>${lines}</tbody></table>`:''}
  ${r.decision?`<p class="mrq-n ${r.status==='rejected'?'bad':''}">${r.status==='approved'?'อนุมัติ':'ไม่อนุมัติ'}โดย ${esc(pN(r.decision.staff,r.decision.by))} เมื่อ ${esc(thDT(r.decision.at))}${r.decision.reason?' — '+esc(r.decision.reason):''}</p>`:''}
  ${pend?`<label class="rv-why"><span class="lbl">เหตุผล (จำเป็นเมื่อไม่อนุมัติ)</span><input id="rv_why" autocomplete="off"></label><p class="err" id="rvErr"></p>
  <div class="actions"><button class="btn r" id="rvOk" type="button">อนุมัติ</button><button class="btn r dng" id="rvNo" type="button">ไม่อนุมัติ</button></div>`:''}`;
 try{$('#rvdlg').showModal()}catch(e){$('#rvdlg').setAttribute('open','')}}
const rvClose=()=>{RV=null;try{$('#rvdlg').close()}catch(e){$('#rvdlg').removeAttribute('open')}};
$('#rvClose').addEventListener('click',rvClose);
document.addEventListener('click',e=>{const b=e.target.closest('[data-rv]');if(b){e.preventDefault();openRv(b.dataset.rv)}});
$('#rvdlg').addEventListener('click',async e=>{const r=RV;if(!r)return;const err=t=>{const x=$('#rvErr');if(x)x.textContent=t};
 if(e.target.closest('[data-view],[data-rb-view]')){rvClose();return}
 if(e.target.id==='rvDraft'){if(r.status==='approved'&&r.loan&&S.loans.some(l=>l.id===r.loan)){openDoc(r.loan);return}
  const sel=(r.lines||[]).map((x,i)=>{const on=document.querySelector(`.rv-on[data-i="${i}"]`),q=document.querySelector(`.rv-q[data-i="${i}"]`);return on&&!on.checked?null:{...x,qty:Math.max(1,parseInt(q&&q.value)||x.qty)}}).filter(Boolean);
  const d={_draft:1,no:'รออนุมัติ/'+be(r.date),date:r.date,due:($('#rv_due')||{}).value||r.due,name:r.name,dept:r.dept,pos:r.pos,tel:r.tel,purpose:r.purpose,wo:r.wo,lines:sel,staff:r.status==='pending'?myName():(r.decision&&r.decision.staff)||''};
  curDoc=d;$('#dTitle').textContent='ใบยืมอุปกรณ์ (ร่าง) — คำขอ '+rqNo(r);$('#paper').innerHTML=paperHTML(d);try{$('#dlg').showModal()}catch(er){$('#dlg').setAttribute('open','')}return}
 if(e.target.id==='rvNo'){const why=$('#rv_why').value.trim();if(!why)return err('กรุณาระบุเหตุผลที่ไม่อนุมัติ');e.target.disabled=true;
  const dec={at:new Date().toISOString(),by:me()||'demo',staff:myName(),reason:why};
  if(mode==='fb'){try{const {FS,db}=fb;await FS.updateDoc(FS.doc(db,'reqs',r.id),{status:'rejected',decision:dec,updatedAt:dec.at,updatedBy:me()});r.status='rejected';r.decision=dec;audit('ไม่อนุมัติ'+rqKind(r)+' '+rqNo(r)+' ของ '+r.name,['reqs/'+r.id]);mail('reqresult',{id:r.id}).catch(()=>{});rvClose();render();toast('บันทึก "ไม่อนุมัติ" แล้ว · แจ้งผู้ขอทางอีเมล')}catch(er){err('บันทึกไม่สำเร็จ: '+(er.code||er.message));e.target.disabled=false}}
  else{r.status='rejected';r.decision=dec;rvClose();save('ไม่อนุมัติคำขอ '+rqNo(r))}return}
 if(e.target.id!=='rvOk')return;
 const lines=(r.lines||[]).map((x,i)=>{const on=document.querySelector(`.rv-on[data-i="${i}"]`),q=document.querySelector(`.rv-q[data-i="${i}"]`);return on&&!on.checked?null:{...x,qty:Math.max(1,parseInt(q&&q.value)||x.qty)}}).filter(Boolean);
 if(r.kind==='loan'&&!lines.length)return err('ไม่มีรายการที่อนุมัติ — ถ้าไม่อนุมัติทั้งหมด ให้กด "ไม่อนุมัติ"');
 const due=r.kind==='loan'?($('#rv_due').value||r.due):r.d2;if(r.kind==='loan'&&due<r.date)return err('กำหนดคืนต้องไม่ก่อนวันที่ยืม');
 AVX=r.id;const need={};lines.forEach(x=>need[x.item]=(need[x.item]||0)+x.qty);
 for(const k in need)if(need[k]>avail(k)){const a=avail(k);AVX='';return err(`${item(k).name} ${a?'ว่างเพียง '+a:'ไม่พร้อมให้ยืม — '+itemState(item(k))} — ติ๊กออกหรือลดจำนวน`)}
 if(r.kind==='room'){const X=clash(r.room,bS(r),bE(r));if(X.length){AVX='';return err('ช่วงเวลาชนกับ '+X.map(b=>b.no).join(', ')+' — ไม่อนุมัติพร้อมเหตุผล หรือให้ผู้ขอส่งคำขอใหม่')}}
 AVX='';e.target.disabled=true;
 const at=new Date().toISOString(),dec={at,by:me()||'demo',staff:myName(),reason:$('#rv_why').value.trim()};
 const base={name:r.name,dept:r.dept,pos:r.pos||'',tel:r.tel||'',wo:r.wo||'',staff:myName(),staffBy:mode==='fb'?me():'',req:r.id,reqBy:r.by};
 const rm=r.kind==='room'?roomOf(r.room):null;
 const mkLoan=(lid,lno,bid,bno)=>({id:lid,no:lno,...base,date:r.kind==='room'?r.d1:r.date,due,purpose:r.kind==='room'?`ใช้ใน${rm.name} (ใบจอง ${bno}) — ${r.purpose}`:r.purpose,lines:lines.map(x=>({item:x.item,qty:x.qty,note:'',cond:''})),ret:null,booking:bid||''});
 const mkBook=(bid,bno,lid,lno)=>({id:bid,no:bno,...base,room:r.room,d1:r.d1,t1:r.t1,d2:r.d2,t2:r.t2,type:r.type,ppl:r.ppl,purpose:r.purpose,needs:r.needs||[],note:r.note||'',loan:lid,loanNo:lno,cancel:null,done:null});
 const y=be(r.kind==='room'?r.d1:r.date);
 if(mode==='fb'){try{const {FS,db}=fb;let L=null,B=null;
   await FS.runTransaction(db,async tx=>{const mref=FS.doc(db,'meta','state'),rref=FS.doc(db,'reqs',r.id),ms=await tx.get(mref),rs=await tx.get(rref);
    if(!rs.exists()||rs.data().status!=='pending')throw new Error('คำขอนี้ถูกพิจารณาหรือยกเลิกไปแล้ว');
    const seq=Object.assign({},(ms.exists()&&ms.data().seq)||{});let bid='',bno='',lid='',lno='';
    if(r.kind==='room'){const n=(+seq['RM'+y]||0)+1;seq['RM'+y]=n;bid=uid();bno='RM-'+String(n).padStart(3,'0')+'/'+y}
    if(lines.length){const n=(+seq[y]||0)+1;seq[y]=n;lid=uid();lno=String(n).padStart(3,'0')+'/'+y;L=JSON.parse(JSON.stringify({...mkLoan(lid,lno,bid,bno),createdBy:me(),createdAt:at}))}
    if(bid)B=JSON.parse(JSON.stringify({...mkBook(bid,bno,lid,lno),createdBy:me(),createdAt:at}));
    tx.set(mref,{seq},{merge:true});if(L)tx.set(FS.doc(db,'loans',lid),L);if(B)tx.set(FS.doc(db,'bookings',bid),B);
    tx.update(rref,{status:'approved',decision:dec,loan:lid,loanNo:lno,booking:bid,bookingNo:bno,updatedAt:at,updatedBy:me()})});
   if(L){LSET.open[L.id]=L;applyLoans()}if(B)S.bookings=[...(S.bookings||[]).filter(x=>x.id!==B.id),B].sort(bookSort);
   Object.assign(r,{status:'approved',decision:dec,loan:L?L.id:'',loanNo:L?L.no:'',booking:B?B.id:'',bookingNo:B?B.no:''});
   audit(`อนุมัติ${rqKind(r)} ${rqNo(r)} ของ ${r.name}`+(B?' → ใบจอง '+B.no:'')+(L?' → ใบยืม '+L.no:''),['reqs/'+r.id].concat(B?['bookings/'+B.id]:[]).concat(L?['loans/'+L.id]:[]));
   mail('reqresult',{id:r.id}).catch(()=>{});rvClose();render();toast('อนุมัติแล้ว'+(B?' · ใบจอง '+B.no:'')+(L?' · ใบยืม '+L.no:'')+' · แจ้งผู้ขอทางอีเมล');if(L)openDoc(L.id);else if(B)openBook(B.id)}
  catch(er){console.error(er);err('อนุมัติไม่สำเร็จ: '+(er.code==='permission-denied'?'ไม่มีสิทธิ์':er.message));e.target.disabled=false}return}
 let bid='',bno='',lid='',lno='';
 if(r.kind==='room'){S.seq['RM'+y]=(S.seq['RM'+y]||0)+1;bid=uid();bno='RM-'+String(S.seq['RM'+y]).padStart(3,'0')+'/'+y}
 if(lines.length){S.seq[y]=(S.seq[y]||0)+1;lid=uid();lno=String(S.seq[y]).padStart(3,'0')+'/'+y;S.loans.push(mkLoan(lid,lno,bid,bno))}
 if(bid)S.bookings=[...(S.bookings||[]),mkBook(bid,bno,lid,lno)];
 Object.assign(r,{status:'approved',decision:dec,loan:lid,loanNo:lno,booking:bid,bookingNo:bno});rvClose();save('อนุมัติแล้ว'+(bno?' · ใบจอง '+bno:'')+(lno?' · ใบยืม '+lno:''));if(lid)openDoc(lid);else if(bid)openBook(bid)});

/* ผู้ขอ: แจ้งคืนห้อง · เจ้าหน้าที่: ตรวจรับห้อง */
document.addEventListener('click',e=>{const b=e.target.closest('[data-rb-ret],[data-rb-chk]');if(!b)return;e.preventDefault();if(b.dataset.rbRet)openRd('ret',b.dataset.rbRet);else openRd('chk',b.dataset.rbChk)});

/* ---------- QR Code: สร้าง พิมพ์ และสแกน ---------- */
const APP_URL=()=>location.origin+location.pathname;
const qrLink=(k,v)=>APP_URL()+'#'+k+'='+encodeURIComponent(v);
function qrSvg(text){try{if(typeof qrcode!=='function')return '';const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:4,margin:0,scalable:true})}catch(e){return ''}}
function scanParse(t){t=String(t||'').trim();const m=t.match(/#(item|loan|room|booking)=([^&\s#]+)/);if(m)return {k:m[1],v:decodeURIComponent(m[2])};if(/^\d{6,}$/.test(t))return {k:'item',v:t};return {k:'raw',v:t}}
const itemByKey=a=>S.items.find(i=>String(i.asset)===String(a)||i.id===a||i.id==='a'+a);
const openLoansOf=id=>S.loans.filter(l=>!l.ret&&l.lines.some(x=>x.item===id));

/* ตัวสแกน (กล้องมือถือ) */
let SC=null,jsqrP=null;
const loadJsQR=()=>jsqrP||(jsqrP=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';s.onload=ok;s.onerror=()=>{jsqrP=null;no(new Error('load'))};document.head.appendChild(s)}));
function beep(ok){try{const A=window.__ac||(window.__ac=new (window.AudioContext||window.webkitAudioContext)()),o=A.createOscillator(),g=A.createGain();o.frequency.value=ok?1320:330;g.gain.value=.08;o.connect(g);g.connect(A.destination);o.start();o.stop(A.currentTime+(ok?.09:.22))}catch(e){}}
async function scanOpen(title,onCode){scanStop();SC={onCode,last:'',lastT:0,stream:null,t:null};
 $('#scTitle').textContent=title;$('#scLog').innerHTML='';$('#scIn').value='';$('#scMsg').className='sc-m';$('#scMsg').textContent='กำลังเปิดกล้อง…';
 try{$('#scdlg').showModal()}catch(e){$('#scdlg').setAttribute('open','')}
 const me_=SC;
 try{if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw Object.assign(new Error('nocam'),{name:'NoCam'});
  const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
  if(SC!==me_){st.getTracks().forEach(t=>t.stop());return}
  SC.stream=st;const v=$('#scVid');v.srcObject=st;await v.play().catch(()=>{});
  let det=null;if('BarcodeDetector' in window){try{const f=await BarcodeDetector.getSupportedFormats();if(f.includes('qr_code'))det=new BarcodeDetector({formats:['qr_code']})}catch(e){}}
  if(!det)await loadJsQR();
  $('#scMsg').textContent='เล็ง QR Code ให้อยู่ในกรอบ';
  const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});
  const tick=async()=>{if(SC!==me_||!SC.stream)return;let txt='';
   if(v.readyState>=2&&v.videoWidth){if(det){try{const r=await det.detect(v);if(r&&r[0])txt=r[0].rawValue}catch(e){}}
    else if(window.jsQR){const w=v.videoWidth,hh=v.videoHeight,s=Math.min(1,720/Math.max(w,hh));cv.width=Math.round(w*s);cv.height=Math.round(hh*s);cx.drawImage(v,0,0,cv.width,cv.height);const d=cx.getImageData(0,0,cv.width,cv.height);const r=jsQR(d.data,d.width,d.height,{inversionAttempts:'dontInvert'});if(r)txt=r.data}}
   if(txt){const n=Date.now();if(txt!==SC.last||n-SC.lastT>6000){SC.last=txt;SC.lastT=n;scanHit(txt)}}
   if(SC===me_)SC.t=setTimeout(tick,det?120:200)};
  tick()}
 catch(e){if(SC!==me_)return;$('#scMsg').className='sc-m bad';$('#scMsg').textContent=e.name==='NotAllowedError'?'ไม่ได้รับอนุญาตให้ใช้กล้อง — กดอนุญาตกล้องในการตั้งค่าเบราว์เซอร์ หรือพิมพ์เลขที่ทรัพย์สินด้านล่างแทน':'เปิดกล้องไม่ได้ในเครื่องนี้ — พิมพ์เลขที่ทรัพย์สินด้านล่างแทน';$('#scIn').focus()}}
function scanHit(txt){if(!SC)return;let r;try{r=SC.onCode(scanParse(txt))||{}}catch(e){console.error(e);r={ok:false,msg:'เกิดข้อผิดพลาด'}}
 if(navigator.vibrate)navigator.vibrate(r.ok?60:[80,60,80]);beep(r.ok);
 const li=document.createElement('li');li.className=r.ok?'ok':'bad';li.textContent=(r.ok?'✓ ':'✕ ')+(r.msg||'');$('#scLog').prepend(li);
 $('#scMsg').className='sc-m '+(r.ok?'ok':'bad');$('#scMsg').textContent=r.msg||'';
 if(r.close)setTimeout(scanClose,r.ok?650:0)}
function scanStop(){if(SC){clearTimeout(SC.t);if(SC.stream)SC.stream.getTracks().forEach(t=>t.stop())}SC=null;const v=$('#scVid');if(v)v.srcObject=null}
function scanClose(){scanStop();try{$('#scdlg').close()}catch(e){$('#scdlg').removeAttribute('open')}}
$('#scDone').addEventListener('click',scanClose);
$('#scdlg').addEventListener('close',scanStop);
$('#scForm').addEventListener('submit',e=>{e.preventDefault();const v=$('#scIn').value.trim();if(!v)return;$('#scIn').value='';scanHit(v);$('#scIn').focus()});

/* สแกนตอนยืม: เติมอุปกรณ์ลงรายการ */
function addToLines(tbSel,it){const tb=$(tbSel);if(!tb)return {ok:false,msg:'ไม่พบตารางรายการ'};const rows=[...tb.querySelectorAll('tr')];
 if(rows.some(tr=>tr.querySelector('.bi').value===it.id))return {ok:false,msg:`${it.name} (${it.asset}) อยู่ในรายการแล้ว`};
 if(!(avail(it.id)>0))return {ok:false,msg:`${it.name} (${it.asset}) ไม่พร้อมให้ยืม — ${itemState(it)}`};
 let tr=rows.find(r=>!r.querySelector('.bi').value);if(!tr){tb.insertAdjacentHTML('beforeend',lineRow(rows.length+1));tr=tb.lastElementChild}
 const s=tr.querySelector('.bi');s.value=it.id;s.dispatchEvent(new Event('change',{bubbles:true}));lockDup();syncBs();
 return {ok:true,msg:`เพิ่ม ${it.name} (${it.asset})`}}
const scanToLines=tbSel=>p=>{if(p.k==='loan')return {ok:false,msg:'นี่คือ QR ของใบยืม ใช้ตอนรับคืน'};if(p.k==='room')return {ok:false,msg:'นี่คือ QR ของห้อง ไม่ใช่อุปกรณ์'};
 const it=itemByKey(p.v);if(!it)return {ok:false,msg:`ไม่พบเลขที่ "${p.v}" ในทะเบียน`};return addToLines(tbSel,it)};
document.addEventListener('click',e=>{const b=e.target.closest('[data-scan]');if(!b)return;const t=b.dataset.scan;scanOpen(t==='#bkLines'?'สแกนอุปกรณ์ที่ยืมใช้ในห้อง':'สแกนอุปกรณ์ที่จะยืม',scanToLines(t))});

/* สแกนตอนคืน */
let RS=null;
function markRet(){if(!RS)return;const l=S.loans.find(x=>x.id===RS.loan);if(!l||!$('#fRet'))return;const rows=[...document.querySelectorAll('#fRet .rl')];
 l.lines.forEach((x,i)=>{const r=rows[i];if(r)r.classList.toggle('scanned',RS.got.has(x.item))});
 let c=$('#retScanC');if(!c){$('#fRet').insertAdjacentHTML('afterbegin','<p class="full ret-sc" id="retScanC"></p>');c=$('#retScanC')}
 const n=l.lines.filter(x=>RS.got.has(x.item)).length;c.innerHTML=`สแกนแล้ว <b>${n}/${l.lines.length}</b> รายการ${n<l.lines.length?' — ยังไม่ได้สแกน: '+esc(l.lines.filter(x=>!RS.got.has(x.item)).map(x=>item(x.item).name).join(', ')):' — ครบทุกชิ้น ✓'}`;c.classList.toggle('done',n===l.lines.length)}
function scanReturn(p){
 if(p.k==='loan'){const l=S.loans.find(x=>x.id===p.v);if(!l)return {ok:false,msg:'ไม่พบใบยืมนี้'};if(l.ret)return {ok:false,msg:`ใบยืม ${l.no} รับคืนไปแล้ว`};RS={loan:l.id,got:new Set()};openReturn(l.id);markRet();return {ok:true,msg:`เปิดใบยืม ${l.no} — สแกนอุปกรณ์ต่อได้`}}
 if(p.k!=='item')return {ok:false,msg:'ไม่ใช่ QR อุปกรณ์หรือใบยืม'};
 const it=itemByKey(p.v);if(!it)return {ok:false,msg:`ไม่พบเลขที่ "${p.v}" ในทะเบียน`};
 const L=openLoansOf(it.id);if(!L.length)return {ok:false,msg:`${it.name} (${it.asset}) ไม่ได้ถูกยืมอยู่`};
 let l=RS&&L.find(x=>x.id===RS.loan);
 if(!l){if(RS&&$('#fRet')&&S.loans.some(x=>x.id===RS.loan&&!x.ret))return {ok:false,msg:`${it.name} อยู่ในใบยืม ${L[0].no} ไม่ใช่ใบที่กำลังรับคืน — บันทึกใบนี้ก่อน`};l=L[0];RS={loan:l.id,got:new Set()};openReturn(l.id)}
 RS.got.add(it.id);markRet();const left=l.lines.filter(x=>!RS.got.has(x.item)).length;
 return {ok:true,msg:`${it.name} (${it.asset}) · ใบยืม ${l.no}${left?` · เหลืออีก ${left} รายการ`:' · ครบทุกชิ้นแล้ว'}`,close:!left}}
$('#scanRet').addEventListener('click',()=>{RS=null;scanOpen('สแกนอุปกรณ์หรือใบยืมที่จะรับคืน',scanReturn)});
addEventListener('hashchange',()=>{if(location.hash!=='#return')RS=null});

/* หน้าข้อมูลอุปกรณ์ (จาก QR หรือปุ่ม) */
function openItemCard(it){const st=itemState(it),L=openLoansOf(it.id),H=S.loans.filter(l=>l.lines.some(x=>x.item===it.id)).sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,5);
 $('#itTitle').textContent=it.name;
 $('#itBody').innerHTML=`<div class="it-top"><div class="it-qr">${qrSvg(qrLink('item',it.asset))}</div><div class="it-f">
  <div><span class="muted">เลขที่ทรัพย์สิน</span><b class="mono">${esc(it.asset)}</b></div>
  <div><span class="muted">หมวด</span>${esc(catL(it.cat))}</div>
  <div><span class="muted">ประเภทพลังงาน</span>${esc(it.energy||'-')}</div>
  <div><span class="muted">จำนวน</span>${esc(it.qty)} ${esc(uL(it))}</div>
  <div><span class="muted">สถานะ</span><span class="pill ${SP[st]||'p-dmg'}">${esc(st)}</span></div></div></div>
  ${L.length&&isReq()?`<div class="it-sec"><h3>กำลังถูกยืม</h3><p style="margin:0">คาดว่าจะคืนภายใน ${thD(L.map(l=>l.due).sort()[0])}</p></div>`:''}${L.length&&!isReq()?`<div class="it-sec"><h3>กำลังถูกยืม</h3>${L.map(l=>`<div class="it-ln"><a href="#" data-view="${esc(l.id)}" class="mono">${esc(l.no)}</a> ${esc(l.name)} · ${esc(l.dept)} · กำหนดคืน ${thD(l.due)} ${pill(l)}</div>`).join('')}</div>`:''}
  ${isReq()?'':`<div class="it-sec"><h3>ประวัติการยืมล่าสุด</h3>${H.length?H.map(l=>`<div class="it-ln"><a href="#" data-view="${esc(l.id)}" class="mono">${esc(l.no)}</a> ${thD(l.date)} · ${esc(l.name)} · ${esc(l.dept)} ${pill(l)}</div>`).join(''):'<p class="muted" style="margin:0">ยังไม่เคยถูกยืม</p>'}</div>`}
  <div class="actions">${canAsk()&&avail(it.id)>0?`<button class="btn r" type="button" data-it-borrow="${esc(it.id)}">ขอยืมชิ้นนี้</button>`:''}${canBook()&&!isMgr()?(L.length?`<button class="btn r" type="button" data-it-ret="${esc(L[0].id)}" data-it-id="${esc(it.id)}">รับคืนชิ้นนี้</button>`:''):''}<button class="btn g" type="button" data-it-qr="${esc(it.id)}">พิมพ์ QR</button></div>`;
 try{$('#itdlg').showModal()}catch(e){$('#itdlg').setAttribute('open','')}}
const itClose=()=>{try{$('#itdlg').close()}catch(e){$('#itdlg').removeAttribute('open')}};
$('#itClose').addEventListener('click',itClose);
$('#itdlg').addEventListener('click',e=>{const t=e.target;
 if(t.closest('[data-view]')){itClose();return}
 const b=t.closest('[data-it-borrow]');if(b){itClose();location.hash=isReq()?'#borrow':'#askloan';setTimeout(()=>{const r=addToLines('#bLines',IM[b.dataset.itBorrow]);toast(r.msg)},50);return}
 const r=t.closest('[data-it-ret]');if(r){itClose();RS={loan:r.dataset.itRet,got:new Set([r.dataset.itId])};openReturn(r.dataset.itRet);markRet();return}
 const q=t.closest('[data-it-qr]');if(q)printLabels([IM[q.dataset.itQr]],'QR '+IM[q.dataset.itQr].asset)});

/* พิมพ์สติกเกอร์ QR (A4 ดวงละ 4×3 ซม. · 4 คอลัมน์ × 8 แถว = 32 ดวง/แผ่น) */
function printWin(title,body,css){const w=window.open('','_blank');if(!w){toast('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ — อนุญาตป๊อปอัปก่อน');return}
 w.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>${esc(title)}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet"><style>*{box-sizing:border-box}body{margin:0;font-family:Sarabun,sans-serif;color:#000;background:#fff}svg{display:block;width:100%;height:100%}${css}</style></head><body>${body}<script>document.fonts.ready.then(()=>setTimeout(()=>print(),300))<\/script></body></html>`);w.document.close()}
function printLabels(list,title){list=list.filter(Boolean);if(!list.length){toast('ไม่มีอุปกรณ์ให้พิมพ์');return}
 if(typeof qrcode!=='function'){toast('โหลดตัวสร้าง QR ไม่สำเร็จ — ตรวจอินเทอร์เน็ตแล้วลองใหม่');return}
 const lab=it=>`<div class="lb"><div class="q">${qrSvg(qrLink('item',it.asset))}</div><div class="t"><div class="d">DAD · ${esc(String(it.cat||''))}</div><div class="n">${esc(it.name)}</div></div><div class="a">${esc(it.asset)}</div></div>`;
 printWin(title||'สติกเกอร์ QR',`<div class="sh">${list.map(lab).join('')}</div>`,
 `@page{size:A4;margin:10mm}.sh{display:grid;grid-template-columns:repeat(4,40mm);grid-auto-rows:30mm;gap:4mm 10mm}
 .lb{border:.2mm dashed #bbb;border-radius:1.5mm;padding:1.8mm 2mm;display:grid;grid-template-columns:20mm minmax(0,1fr);grid-template-rows:20mm auto;column-gap:1.8mm;row-gap:.8mm;overflow:hidden;break-inside:avoid}
 .q{width:20mm;height:20mm}.t{min-width:0;display:flex;flex-direction:column;gap:.5mm}
 .d{font-size:5.5pt;color:#555;letter-spacing:.2pt}
 .n{font-size:6.5pt;line-height:1.15;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}
 .a{grid-column:1/-1;font:600 9pt 'IBM Plex Mono',monospace;letter-spacing:.4pt;line-height:1;white-space:nowrap}`)}
function iRows(){const q=$('#iq').value.trim().toLowerCase(),c=$('#icf').value,en=$('#ief').value,st=$('#isf').value;return S.items.filter(i=>(!c||i.cat===c)&&(!en||i.energy===en)&&(!st||itemState(i)===st)&&(!q||(i.asset+' '+i.name).toLowerCase().includes(q)))}
$('#iQr').addEventListener('click',e=>{const L=iRows(),b=e.currentTarget;
 if(L.length>40&&!b.dataset.sure){b.dataset.sure=1;const o=b.innerHTML;b.textContent=`พิมพ์ ${L.length} ดวง (${Math.ceil(L.length/32)} แผ่น)? กดอีกครั้ง`;setTimeout(()=>{delete b.dataset.sure;b.innerHTML=o},4000);return}
 delete b.dataset.sure;printLabels(L,'สติกเกอร์ QR อุปกรณ์ '+L.length+' ดวง')});

/* ป้าย QR หน้าห้อง */
function printRoomPoster(r){if(typeof qrcode!=='function'){toast('โหลดตัวสร้าง QR ไม่สำเร็จ');return}
 printWin('ป้าย QR '+r.name,`<div class="pg"><div class="co">บริษัท ธนารักษ์พัฒนาสินทรัพย์ จำกัด</div><h1>${esc(r.name)}</h1>${r.loc?`<div class="loc">${esc(r.loc)}</div>`:''}<div class="q">${qrSvg(qrLink('room',r.id))}</div><p class="cta">สแกนเพื่อดูตารางการใช้ห้อง และจองห้อง</p><p class="ft">ระบบยืม-คืนอุปกรณ์ และจองห้องปฏิบัติงาน · ส่วนบริหารคลังสินค้า</p></div>`,
 `@page{size:A4;margin:16mm}.pg{text-align:center;padding-top:6mm}.co{font-size:14pt;color:#444}h1{font-size:40pt;margin:6mm 0 2mm;line-height:1.1}.loc{font-size:16pt;color:#444}.q{width:120mm;height:120mm;margin:12mm auto 8mm}.cta{font-size:22pt;font-weight:700;margin:0}.ft{font-size:11pt;color:#666;margin-top:14mm;border-top:.3mm solid #ccc;padding-top:4mm}`)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-rm-qr]');if(b){const r=rooms().find(x=>x.id===b.dataset.rmQr);if(r)printRoomPoster(r)}
 const q=e.target.closest('[data-iqr]');if(q&&IM[q.dataset.iqr])openItemCard(IM[q.dataset.iqr])});

/* ลิงก์จาก QR: #item= #loan= #room= */
let PEND=null;
function takeDeepLink(){const m=location.hash.match(/^#(item|loan|room)=(.+)$/);if(!m)return false;PEND={k:m[1],v:decodeURIComponent(m[2])};history.replaceState(null,'',location.pathname+location.search+'#overview');return true}
function runDeepLink(){if(!PEND||!S.items.length||(mode==='fb'&&!user))return;const p=PEND;PEND=null;
 if(p.k==='item'){const it=itemByKey(p.v);if(it)openItemCard(it);else toast('ไม่พบอุปกรณ์เลขที่ '+p.v)}
 else if(p.k==='loan'){const l=S.loans.find(x=>x.id===p.v);if(!l){toast('ไม่พบใบยืมนี้');return}if(!l.ret&&canBook()&&!isMgr()){RS={loan:l.id,got:new Set()};openReturn(l.id);markRet()}else openDoc(l.id)}
 else if(p.k==='room'){RC.room=p.v;RC.sel=today();RC.y=+today().slice(0,4);RC.m=+today().slice(5,7);location.hash='#rcal';setTimeout(renderRoomCal,30)}}

/* Dashboard: สถานะห้อง */
function renderRoomStat(){const box=$('#rmStat');if(!box)return;const n=nowS(),td=today();
 box.innerHTML=rooms().map(r=>{const B=(S.bookings||[]).filter(b=>b.room===r.id&&!b.cancel&&!b.done).sort(bookSort);
  const cur=B.find(b=>!b.retReq&&bS(b)<=n&&n<bE(b)),over=B.find(b=>!b.retReq&&bE(b)<=n),chk=B.filter(b=>b.retReq),next=B.find(b=>bS(b)>n),todayL=B.filter(b=>b.d1<=td&&b.d2>=td);
  const [cls,lab]=cur?['use','กำลังใช้งาน']:over?['over','รอบันทึกคืนห้อง']:['free','ว่าง'];
  const seg=b=>{const s=b.d1<td?0:(+b.t1.slice(0,2)*60+ +b.t1.slice(3)),e=b.d2>td?1440:(+b.t2.slice(0,2)*60+ +b.t2.slice(3));return `<i class="st-${bst(b)}" style="left:${s/14.4}%;width:${Math.max(.8,(e-s)/14.4)}%"></i>`};
  const nowP=(new Date().getHours()*60+new Date().getMinutes())/14.4;
  const info=(chk.length&&isStaff()?`<span class="rm-chk">รอตรวจรับห้อง: ${chk.map(b=>`<a href="#" data-rb-chk="${esc(b.id)}">${esc(b.no)}</a>`).join(', ')}</span>`:'')+(cur&&priv(cur)?`<b>มีผู้ใช้ห้องอยู่</b><span>ถึง ${esc(cur.t2)} น.</span>`:cur?`<b>${esc(cur.purpose)}</b><span>${esc(cur.name)} · ${esc(cur.dept)}</span><span>ถึง ${cur.d2===td?'':thD(cur.d2)+' '}${esc(cur.t2)} น. · <a href="#" data-rb-view="${esc(cur.id)}">${esc(cur.no)}</a></span>`
   :over?`<b>${esc(over.purpose)}</b><span>${esc(over.name)} · หมดเวลา ${esc(bWhen(over))}</span><span><a href="#" data-rb-done="${esc(over.id)}">บันทึกคืนห้อง →</a></span>`
   :`<b>พร้อมให้ใช้งาน</b><span>${todayL.length?`วันนี้มีการจอง ${todayL.length} รายการ`:'วันนี้ไม่มีการจอง'}</span>`);
  return `<div class="rm-c rm-${cls}"><div class="rm-w"><div class="rm-h"><div><span class="rm-n">${esc(r.name)}</span>${r.loc?`<small class="muted">${esc(r.loc)}</small>`:''}</div><span class="rm-s"><i></i>${lab}</span></div>
   <div class="rm-i">${info}</div>
   <div class="tl-bar sm" aria-hidden="true">${todayL.map(seg).join('')}<b class="tl-now" style="left:${nowP}%"></b></div><div class="tl-t sm" aria-hidden="true"><span style="left:0">00</span><span style="left:25%">06</span><span style="left:50%">12</span><span style="left:75%">18</span><span style="left:100%">24</span></div>
   <div class="rm-nx">${next?`ถัดไป: <b>${esc(bWhen(next))}</b>${priv(next)?'':' · '+esc(next.dept||next.name)}`:'<span class="muted">ยังไม่มีการจองถัดไป</span>'}${canAsk()?` <a href="#rbook" class="rm-bk rb-new">${isReq()?'+ ขอใช้ห้อง':'+ จองห้อง'}</a>`:''}</div></div></div>`}).join('')}

/* ---------- delegated clicks ---------- */
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-view],[data-ret],[data-edit],[data-del]');if(!t)return;
 e.preventDefault();const d=t.dataset;
 if(d.view)openDoc(d.view);
 else if(d.ret)openReturn(d.ret);
 else if(d.edit){const i=IM[d.edit];editId=i.id;$('#iPanel').style.display='';$('#iTitle').textContent='แก้ไข '+i.asset;msOpt('#i_cat',i.cat,catL(i.cat));msOpt('#i_energy',i.energy,i.energy);msOpt('#i_unit',i.unit||guessUnit(i.name),i.unit||guessUnit(i.name));for(const k of ['asset','cat','name','energy','qty','status','cond','acq'])$('#i_'+k).value=i[k]??'';$('#i_unit').value=i.unit||guessUnit(i.name);$('#i_unit').dataset.man=i.unit?1:'';syncDP();$('#iPanel').scrollIntoView({block:'start'});$('#i_name').focus()}
 else if(d.del){
  if(S.loans.some(l=>l.lines.some(x=>x.item===d.del))){toast('ลบไม่ได้ เพราะมีประวัติการยืม');return}
  if(t.dataset.sure){S.items=S.items.filter(x=>x.id!==d.del);IM=IX();save('ลบอุปกรณ์แล้ว')}else{t.dataset.sure=1;t.textContent='ยืนยันลบ?';t.classList.add('r');setTimeout(()=>{if(t.isConnected){delete t.dataset.sure;t.textContent='ลบ';t.classList.remove('r')}},3000)}
 }
});
$('#clearSample').addEventListener('click',e=>{
 const b=e.target;if(!b.dataset.sure){b.dataset.sure=1;b.textContent='กดอีกครั้งเพื่อยืนยัน (ลบใบยืมตัวอย่างทั้งหมด ทะเบียนอุปกรณ์คงเดิม)';return}
 S.loans.forEach(l=>l.lines.forEach(x=>{const it=IM[x.item];if(it&&x.cond==='dmg')it.cond='พร้อมใช้';if(it&&x.cond==='lost')it.status='พร้อมให้ยืม'}));
 (S.dmg||[]).filter(d=>S.loans.some(l=>l.id===d.loan)).forEach(d=>{const it=IM[d.item];if(it){it.cond='พร้อมใช้';it.status='พร้อมให้ยืม'}});S.dmg=(S.dmg||[]).filter(d=>!S.loans.some(l=>l.id===d.loan));S.loans=[];S.seq={};S.sample=false;save('ล้างใบยืมตัวอย่างแล้ว');
});
['#rpType','#rpYear','#rpSub'].forEach(s=>$(s).addEventListener('change',renderReport));
$('#rpPrint').addEventListener('click',()=>window.print());
$('#rpCsv').addEventListener('click',()=>{const P=rpPeriod(),q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const rows=[['เลขที่','วันที่ยืม','กำหนดคืน','วันที่คืน','ชื่อ-สกุล','หน่วยงาน','เลขที่ใบงานแจ้งซ่อม','วัตถุประสงค์','เลขที่ทรัพย์สิน','อุปกรณ์','จำนวน','หน่วยนับ','สภาพตอนคืน','สถานะใบยืม'],...rpRows.flatMap(l=>l.lines.map(x=>[l.no,toBE(l.date),toBE(l.due),toBE(l.ret?.date),l.name,l.dept,l.wo||'',l.purpose,item(x.item).asset,item(x.item).name,x.qty,uL(item(x.item)),{ok:'ปกติ',dmg:'ชำรุด',lost:'สูญหาย'}[x.cond]||'',ST[status(l)][0]]))];
 saveFile('รายงานการยืม_'+P.label.replace(/\s+/g,'_')+'.csv','\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n'),'text/csv;charset=utf-8')});
$('#q').addEventListener('input',renderRecords);$('#dq').addEventListener('input',renderDamaged);$('#dsf').addEventListener('change',renderDamaged);
$('#dCsv').addEventListener('click',async()=>{const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const rows=[['วันที่แจ้ง','เลขที่ทรัพย์สิน','ชื่อทรัพย์สิน','หมวด','ประเภท','รายละเอียด','ใบยืม','ผู้ยืม','หน่วยงาน','ผู้รับคืน','สถานะ','วันที่ปิดรายการ'],...(S.dmg||[]).map(d=>{const it=item(d.item),l=S.loans.find(x=>x.id===d.loan)||{};return [toBE(d.date),it.asset,it.name,catL(it.cat),d.type,d.detail,l.no,l.name,l.dept,d.by,d.status,toBE(d.done)]})];
 saveFile('รายงานอุปกรณ์ชำรุด_'+today()+'.csv','\ufeff'+rows.map(r=>r.map(q).join(',')).join('\r\n'),'text/csv;charset=utf-8')});$('#fs').addEventListener('change',renderRecords);

$('#hlogo').src=LOGO;mountDP(document);
function markReq(root){root.querySelectorAll('label').forEach(l=>{const i=l.querySelector('input[required],select[required],textarea[required]'),t=l.querySelector('.lbl');if(i&&t)t.classList.add('req')})}
markReq(document);{const t=$('#bLines').closest('div').querySelector('.lbl');if(t)t.classList.add('req')}
$('#fBorrow').insertAdjacentHTML('afterbegin','<p class="full reqnote">ช่องที่มีเครื่องหมาย <b>*</b> จำเป็นต้องกรอก</p>');
const tick=()=>{const d=new Date();$('#clock').textContent=d.toLocaleDateString('th-TH-u-ca-buddhist',{day:'numeric',month:'short',year:'numeric'})+' · '+pad(d.getHours())+':'+pad(d.getMinutes())};tick();setInterval(tick,30000);
resetBorrow();route();render();
$('#loadOld').addEventListener('click',loadOld);
$('#gIn').addEventListener('click',async()=>{const {AU,auth}=fb;const p=new AU.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});try{await AU.signInWithPopup(auth,p)}catch(e){if(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment')AU.signInWithRedirect(auth,p);else if(e.code!=='auth/popup-closed-by-user')toast('เข้าสู่ระบบไม่สำเร็จ: '+e.code)}});
const signOutFn=async()=>{if(!fb)return;try{await fb.AU.signOut(fb.auth)}catch(e){}try{await fb.FS.terminate(fb.db);await fb.FS.clearIndexedDbPersistence(fb.db)}catch(e){}try{localStorage.removeItem(LSK)}catch(e){}location.reload()};$('#gOut').addEventListener('click',signOutFn);$('#signOut').addEventListener('click',signOutFn);
$('#xlsx').addEventListener('change',e=>{const f=e.target.files[0];if(f)importXlsx(f);e.target.value=''});
$('#accAdd').addEventListener('click',()=>{const em=$('#accEmail').value.trim().toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){toast('รูปแบบอีเมลไม่ถูกต้อง');return}
 if(!rolesOk){toast('ต้อง Publish กฎ Firestore ฉบับล่าสุดก่อน');return}const r=$('#accRole').value,wm=$('#accMail').checked,nm=$('#accName').value.trim();$('#accEmail').value='';$('#accName').value='';setRole(em,r,`เพิ่ม ${nm?nm+' ('+em+')':em} เป็น${ROLE_TH[r]}`,nm).then(async ok=>{if(!ok||!wm||!CFG.mailUrl)return;const res=await mail('welcome',{email:em,name:nm});toast(res.ok?'ส่งอีเมลแจ้ง '+em+' แล้ว':'ส่งอีเมลไม่สำเร็จ: '+(res.error||''));if(res.ok)audit('ส่งอีเมลต้อนรับ '+em)})});
document.addEventListener('change',e=>{const t=e.target.closest&&e.target.closest('[data-accrole]');if(!t)return;const em=t.dataset.accrole;
 if(em===me()&&t.value!=='admin'&&!OWN.includes(me())){toast('เปลี่ยนสิทธิ์ของตัวเองไม่ได้');t.value=ROLES[em];return}setRole(em,t.value,`เปลี่ยน ${em} เป็น${ROLE_TH[t.value]}`)});
function pN(name,by){return (by&&NAMES[by])||(name&&NAMES[name])||name||''}
function myName(){if(mode!=='fb')return 'ผู้ใช้ทดลอง (โหมดสาธิต)';return (NAMES[me()]||'').trim()||(user&&user.displayName)||me()}
function setSelfStaff(){const e=$('#b_staff');if(!e)return;const n=myName();if(e.value!==n)e.value=n;e.title='ล็อกเป็นชื่อผู้ที่ล็อกอินอยู่: '+n+(mode==='fb'?' ('+me()+')':'')}
function saveName(t){const em=t.dataset.accname,v=t.value.trim();if(v===(NAMES[em]||''))return;if(!isAdm()){toast('เฉพาะผู้ดูแลระบบ');t.value=NAMES[em]||'';return}
 const {FS,db}=fb;FS.setDoc(FS.doc(db,'roles',em),{name:v.slice(0,100),by:me(),at:new Date().toISOString(),...(OWN.includes(em)?{role:'admin'}:{})},{merge:true}).then(()=>{NAMES[em]=v;setSelfStaff();audit(`ตั้งชื่อผู้ใช้ ${em} เป็น "${v}"`);toast('บันทึกชื่อแล้ว')}).catch(e=>{toast('บันทึกไม่สำเร็จ: '+(e.code||e.message));t.value=NAMES[em]||''})}
document.addEventListener('focusout',e=>{const t=e.target.closest&&e.target.closest('[data-accname]');if(t)saveName(t)});
document.addEventListener('keydown',e=>{const t=e.target.closest&&e.target.closest('[data-accname]');if(t&&e.key==='Enter'){e.preventDefault();t.blur()}if(t&&e.key==='Escape'){t.value=NAMES[t.dataset.accname]||'';t.blur()}});
document.addEventListener('click',e=>{const t=e.target.closest('[data-accdel]');if(!t)return;const em=t.dataset.accdel;
 if(!t.dataset.sure){t.dataset.sure=1;t.textContent='ยืนยัน?';return}setRole(em,'',`ลบสิทธิ์ ${em}`)});
$('#bkBtn').addEventListener('click',backup);
$('#v-settings').addEventListener('click',e=>{const a=e.target.closest('[data-ms-add]'),d=e.target.closest('[data-ms-del]'),p=e.target.closest('[data-ms-pull]');
 if(a)msAdd(a.dataset.msAdd);
 if(d){const k=d.dataset.msDel,v=d.dataset.v;
  if(k==='cats'){const n=S.items.filter(i=>i.cat===v).length;if(n){toast(`ลบไม่ได้ มีอุปกรณ์ในหมวด ${v} อยู่ ${n} รายการ`);return}}
  if(k==='units'){const n=S.items.filter(i=>i.unit===v).length;if(n){toast(`ลบไม่ได้ มีอุปกรณ์ใช้หน่วย "${v}" อยู่ ${n} รายการ`);return}}
  if(k==='energy'){const n=S.items.filter(i=>i.energy===v).length;if(n){toast(`ลบไม่ได้ มีอุปกรณ์ใช้ "${v}" อยู่ ${n} รายการ`);return}}
  if(!d.dataset.sure){d.dataset.sure=1;d.textContent='ลบ?';d.classList.add('sure');setTimeout(()=>{if(d.isConnected){delete d.dataset.sure;d.textContent='×';d.classList.remove('sure')}},3000);return}
  if(k==='cats'){const c={...MASTER.cats};delete c[v];MASTER.cats=c}else MASTER[k]=MASTER[k].filter(x=>x!==v);saveMaster('ลบ '+v)}
 if(p){const k=p.dataset.msPull,src=k==='depts'?S.loans.map(l=>l.dept):S.loans.flatMap(l=>[l.staff,l.ret&&l.ret.staff]);const add=[...new Set(src.filter(Boolean).map(s=>String(s).trim()))].filter(x=>!MASTER[k].includes(x));if(!add.length){toast('ไม่มีรายชื่อใหม่จากใบยืมเดิม');return}MASTER[k]=[...MASTER[k],...add];saveMaster(`ดึงรายชื่อจากใบยืมเดิม ${add.length} รายการ`)}});
$('#v-settings').addEventListener('keydown',e=>{if(e.key!=='Enter')return;const t=e.target;
 if(t.matches('.ms-cn')){e.preventDefault();const c=t.dataset.msCat,n=t.value.trim();if(!n||n===MASTER.cats[c])return;MASTER.cats={...MASTER.cats,[c]:n};saveMaster('แก้ชื่อหมวด '+c+' เป็น '+n);t.blur();return}
 const m=t.id&&t.id.match(/^msIn_(depts|staffs|energy|units|catc|catn)$/);if(m){e.preventDefault();msAdd(m[1].startsWith('cat')?'cats':m[1])}});$('#bkWarnGo').addEventListener('click',()=>backup());
$('#rsFile').addEventListener('change',e=>{const f=e.target.files[0];if(f)restorePick(f);e.target.value=''});
$('#rsGo').addEventListener('click',e=>restoreGo(e.target));
$('#auBtn').addEventListener('click',loadAudit);$('#mqBtn').addEventListener('click',loadQuota);
$('#rqList').addEventListener('click',async ev=>{const ok=ev.target.closest('[data-rqok]'),no=ev.target.closest('[data-rqno]');
 if(ok){const em=ok.dataset.rqok,sel=document.querySelector(`[data-rqrole="${CSS.escape(em)}"]`),r=sel?sel.value:'manager';ok.disabled=true;
  const done=await setRole(em,r,`อนุมัติคำขอ ${em} เป็น${ROLE_TH[r]}`,(REQS[em]&&REQS[em].name)||'');if(!done){ok.disabled=false;return}await rqDel(em);
  if(CFG.mailUrl&&$('#accMail')&&$('#accMail').checked){const res=await mail('welcome',{email:em,name:(NAMES[em]||'')});toast(res.ok?'อนุมัติแล้ว และส่งอีเมลแจ้ง '+em:'อนุมัติแล้ว แต่ส่งอีเมลไม่สำเร็จ: '+(res.error||''));if(res.ok)audit('ส่งอีเมลต้อนรับ '+em)}}
 if(no){const em=no.dataset.rqno;if(!confirm('ปฏิเสธคำขอของ '+em+' ?\nถ้าเขาล็อกอินเข้ามาอีก คำขอจะขึ้นใหม่'))return;if(await rqDel(em)){audit('ปฏิเสธคำขอเข้าใช้งาน '+em);toast('ปฏิเสธคำขอ '+em+' แล้ว')}}});
boot();

})();
