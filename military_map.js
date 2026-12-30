/* Новария — войска на глобальной карте: армии, флот, авиация (2D-модели), движение в реальном времени,
   управление касанием, бои, захват областей. Работает поверх SVG-карты из game.js (через NG.__mm). */
(function(root){
'use strict';
const GW=1000,GH=575,CELL=2,CW=500,CH=288;
/* Военный движок хранит координаты в стабильной сетке 1000x575; географическая карта может иметь другой размер. */
let worldW=GW,worldH=GH,scaleX=1,scaleY=1;
function syncWorldScale(){const g=env&&env.GEO;worldW=Math.max(1,Number(g&&g.W)||GW);worldH=Math.max(1,Number(g&&g.H)||GH);scaleX=worldW/GW;scaleY=worldH/GH}
const toSim=(p)=>p?{...p,x:Number(p.x)/scaleX,y:Number(p.y)/scaleY}:p;
const fromSim=(x,y)=>({x:x*scaleX,y:y*scaleY});
function regionAtSim(x,y){const r=env&&env.regionAt&&env.regionAt(x*scaleX,y*scaleY);return r?{...r,x:Number(r.x)/scaleX,y:Number(r.y)/scaleY}:null}
function warTargetsSim(w){return (env&&env.warTargets?env.warTargets(w)||[]:[]).map(t=>({...t,x:Number(t.x)/scaleX,y:Number(t.y)/scaleY}))}
const ME='me';
const SPEC={
 inf:{kind:'land',name:'Пехотная армия',icon:'🪖',spd:3.4,rg:4.5,px:28,cost:{money:200,army:3000}},
 tank:{kind:'land',name:'Танковая армия',icon:'🛡️',spd:4.8,rg:6,px:28,cost:{money:600,army:2000}},
 destroyer:{kind:'sea',name:'Эсминец',icon:'⚓',spd:6.2,rg:15,px:32,cost:{money:1900}},
 frigate:{kind:'sea',name:'Фрегат',icon:'🚢',spd:5.6,rg:13,px:30,cost:{money:1200}},
 carrier:{kind:'sea',name:'Авианосец',icon:'🛳️',spd:4.4,rg:9,px:38,cost:{money:5200}},
 submarine:{kind:'sea',name:'Подводная лодка',icon:'🌊',spd:4.8,rg:12,px:30,cost:{money:2300}},
fort:{kind:'land',name:'Укрепрайон',icon:'🛡',spd:0,rg:17,px:26,static:true},
 aabat:{kind:'land',name:'Батарея ПВО',icon:'🛡️',spd:1.5,rg:24,px:24,static:true,cost:{money:500}},
 fighter:{kind:'air',name:'Истребители',icon:'✈️',spd:24,rg:16,px:28,range:170,cost:{money:950}},
 bomber:{kind:'air',name:'Бомбардировщики',icon:'🛩️',spd:17,rg:7,px:32,range:230,cost:{money:1450}}
};
/* цена части для ИИ-страны: казна (m), сталь/топливо/энергия (s,f,e — запасы 0–100), личный состав (man) */
const ECOST={
 inf:{m:100,s:2,f:1,e:1,man:.8}, tank:{m:300,s:5,f:4,e:3,man:.5},
 destroyer:{m:950,s:9,f:6,e:4}, frigate:{m:600,s:6,f:4,e:3}, carrier:{m:2600,s:22,f:12,e:10}, submarine:{m:1150,s:10,f:6,e:5},
 fighter:{m:475,s:5,f:5,e:4}, bomber:{m:725,s:7,f:6,e:5},
 fort:{m:150,s:4,f:0,e:1}, aabat:{m:220,s:5,f:0,e:3}
};
/* оплата ИИ-страной: возвращает причину отказа или '' если оплачено */
/* порядок закупок ИИ: армия важнее флота и авиации, а под угрозой — прежде всего сухопутные части */
function buyOrder(defi,threat){const sc=k=>defi[k]*(k==='land'?1.6:1)+(threat&&k==='land'?1:0);return Object.keys(defi).filter(k=>defi[k]>0).sort((x,y)=>sc(y)-sc(x)||(x==='sea'?-1:1))}
/* доля дешёвой пехоты среди новых сухопутных частей: бедная или гибнущая страна берёт массой */
function landInfChance(poor,crisis){return crisis?.85:poor?.75:.6}
function ePay(nat,sub,opt){
 if(!nat)return '';const c=ECOST[sub];if(!c)return '';const rs=nat.rs&&nat.rs.st;let why='';
 const cash=Number(nat.treasury)||0,gdp=Math.max(1,Number(nat.gdp)||1),debt=Number(nat.debt)||0;
 /* Сначала проверяем ресурсы: отказ в закупке не должен оставлять ненужный долг. */
 if(rs&&(rs.steel<c.s||rs.fuel<c.f||rs.energy<c.e))why=rs.steel<c.s?'нет стали':rs.fuel<c.f?'нет топлива':'нет энергии';
 if(!why&&c.man&&(Number(nat.manpower)||0)<c.man+1)why='нет людей';
 const need=Math.max(0,c.m-cash);
 if(!why&&need>0){
  const emergency=!!(opt&&opt.defend);const ceiling=gdp*(emergency?10:1.5); // Обычный предел — 150% ВВП; при экстренной обороне — до 1000% ВВП.
  if(!nat.war||debt+need>ceiling)why='казна пуста, кредитный лимит исчерпан';
  else{
   /* Казна тратится полностью; кредит покрывает только недостающую часть покупки. */
   nat.debt=debt+need;nat.treasury=cash+need;if(emergency)nat.emergencyDebt=true;
   nat.fx=Math.min(950,(Number(nat.fx)||100)*(1+Math.min(.025,need/gdp*.08)));
   nat.warLoans=(nat.warLoans||0)+need;
   if(env&&env.aiEvent)env.aiEvent((opt&&opt.defend?'🆘 '+(nat.name||'Государство')+' берёт экстренный кредит на оборону страны: '+Math.round(need)+' на закупку ':'💳 '+(nat.name||'Государство')+' взяло военный кредит на '+Math.round(need)+' для закупки ')+(NAMES[sub]||sub)+' (долг '+Math.round(nat.debt/gdp*100)+'% ВВП');
  }
 }
 if(why)return why;
 nat.treasury-=c.m;if(rs){rs.steel-=c.s;rs.fuel-=c.f;rs.energy-=c.e}if(c.man)nat.manpower-=c.man;return ''}

/* урон в секунду: DM[кто][по кому] */
const DM={
 inf:{land:5,sea:0,air:.6}, tank:{land:8,sea:0,air:0},
 destroyer:{land:4,sea:7,air:3}, frigate:{land:3,sea:5,air:2.5}, carrier:{land:0,sea:3,air:1},
 submarine:{land:0,sea:10,air:0},
 fighter:{land:2,sea:2,air:9}, bomber:{land:10,sea:9,air:1},
 fort:{land:6.5,sea:5.5,air:1.2}, aabat:{land:0,sea:0,air:11}
};
const NAMES={inf:'пехотная армия',tank:'танковая армия',destroyer:'эскадра эсминцев',frigate:'отряд фрегатов',carrier:'авианосная группа',submarine:'подводная лодка',fort:'укрепрайон',aabat:'батарея ПВО',fighter:'истребительная эскадрилья',bomber:'бомбардировочная группа'};
const MM={units:[],garrisons:[],remoteUnits:[],seq:1,sel:null,mode:'move',speed:1,fx:[],log:[],bases:[],dirty:false,svg:null,ready:false,open:false,t:0,aiT:0};
let mask=null;                       /* 1 — суша */
let env=null;                        /* связь с игрой */
const rnd=(a,b)=>a+Math.random()*(b-a);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clampN=(v,a,b)=>Math.max(a,Math.min(b,v));

/* ---------- карта проходимости ---------- */
function setMask(m){mask=m;SEA=null}
/* Географические морские проходы. Координаты заданы по центру судоходного фарватера;
   они исправляют потерю узких проливов при растрировании береговой линии на сетку 500x288. */
const SEA_PASSAGES=[
 {name:'Датские проливы',points:[[57.7,8.5],[57.4,9.8],[56.7,10.6],[56.0,11.1],[55.4,10.9],[54.9,11.8],[54.7,13.2]]},
 {name:'Кильский канал',points:[[53.9,8.3],[54.0,9.0],[54.2,9.6],[54.4,10.1]]},
 {name:'Суэцкий канал',points:[[31.35,32.30],[31.0,32.34],[30.5,32.35],[30.0,32.55],[29.6,32.58]]},
 {name:'Босфор и Дарданеллы',points:[[41.35,29.0],[41.1,29.05],[40.85,28.95],[40.65,28.5],[40.45,27.8],[40.25,26.9],[40.05,26.45],[39.8,25.9]]},
 {name:'Гибралтар',points:[[36.2,-6.2],[36.0,-5.7],[35.9,-5.3],[35.8,-4.8]]},
 {name:'Ормуз',points:[[26.9,55.5],[26.6,56.1],[26.4,56.7],[26.2,57.3]]},
 {name:'Баб-эль-Мандеб',points:[[12.9,43.0],[12.6,43.3],[12.3,43.5],[12.0,43.4]]},
 {name:'Малаккский пролив',points:[[3.7,100.6],[3.0,101.3],[2.1,102.0],[1.3,102.8],[1.0,103.7]]},
 {name:'Панамский канал',points:[[9.7,-79.95],[9.3,-79.75],[9.0,-79.6],[8.7,-79.5]]},
 {name:'Керченский пролив',points:[[45.45,36.35],[45.3,36.55],[45.15,36.65]]},
 {name:'Коринфский канал',points:[[38.0,22.8],[37.95,22.95],[37.9,23.0]]}
];
function geoToCell(lat,lon){
 const merc=v=>Math.log(Math.tan(Math.PI/4+clampN(v,-58,80)*Math.PI/360));
 const yWorld=(worldH-(merc(80)-merc(-58))/(2*Math.PI)*worldW)/2+(merc(80)-merc(lat))/(2*Math.PI)*worldW;
 return cellOf(((lon+180)/360*worldW)/scaleX,yWorld/scaleY);
}
function seaPassageCellPaths(){
 syncWorldScale();
 return SEA_PASSAGES.map(p=>({name:p.name,cells:p.points.map(([lat,lon])=>geoToCell(lat,lon))}));
}
function carveSeaPassages(m){
 if(!m||m.length!==CW*CH)return m;
 seaPassageCellPaths().forEach(({cells})=>{
  for(let n=1;n<cells.length;n++){
   const a=cells[n-1],b=cells[n],ax=a%CW,ay=(a/CW)|0,bx=b%CW,by=(b/CW)|0,steps=Math.max(1,Math.max(Math.abs(bx-ax),Math.abs(by-ay))*3);
   for(let k=0;k<=steps;k++){
    const t=k/steps,cx=Math.round(ax+(bx-ax)*t),cy=Math.round(ay+(by-ay)*t);
    [[0,0],[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy])=>{const x=cx+dx,y=cy+dy;if(x>=0&&y>=0&&x<CW&&y<CH)m[y*CW+x]=0});
   }
  }
 });
 return m;
}
/* Морская связность. На грубой карте проливы (Датские, Босфор, Ла-Манш и т.п.) часто закрыты сушей, и порт оказывается
   в «кармане» воды, откуда не выплыть. Здесь вода делится на связные области; малые озёра становятся сушей,
   а карманы и внутренние моря прорываются каналом до другой воды, если суши между ними мало (как реальные проливы и каналы). */
let SEA=null;
function fixSea(m){
 carveSeaPassages(m);
 const N=CW*CH,lab=new Int32Array(N),sizes=[],MINK=40,REACH=16;
 const label=()=>{lab.fill(-1);sizes.length=0;const st=[];let c=0;
  for(let i=0;i<N;i++){if(m[i]!==0||lab[i]>=0)continue;let n=0;st.length=0;st.push(i);lab[i]=c;
   while(st.length){const a=st.pop();n++;const ax=a%CW,ay=(a/CW)|0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=ax+dx,ny=ay+dy;if(nx<0||ny<0||nx>=CW||ny>=CH)continue;const b=ny*CW+nx;if(m[b]===0&&lab[b]<0){lab[b]=c;st.push(b)}}}
   sizes.push(n);c++}
  return c};
 const bigMain=()=>{let b=0;sizes.forEach((s,i)=>{if(s>sizes[b])b=i});return b};
 for(let pass=0;pass<60;pass++){
  if(label()<2)break;
  const main=bigMain(),order=[];sizes.forEach((s,i)=>{if(i!==main&&s>=MINK)order.push(i)});
  order.sort((a,b)=>sizes[a]-sizes[b]);
  let carved=false;
  for(const c of order){
   const par=new Int32Array(N).fill(-2),dep=new Uint8Array(N);let q=[];
   for(let i=0;i<N;i++)if(lab[i]===c){par[i]=-1;q.push(i)}
   let hit=-1;
   for(let d=0;d<REACH&&hit<0&&q.length;d++){const nq=[];
    for(const a of q){const ax=a%CW,ay=(a/CW)|0;
     for(let dy=-1;dy<=1&&hit<0;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=ax+dx,ny=ay+dy;if(nx<0||ny<0||nx>=CW||ny>=CH)continue;const b=ny*CW+nx;if(par[b]!==-2)continue;
      if(m[b]===0){if(lab[b]!==c&&sizes[lab[b]]>=MINK){par[b]=a;hit=b;break}continue}
      par[b]=a;nq.push(b)}
     if(hit>=0)break}
    q=nq}
   if(hit>=0){let cur=par[hit];
    while(cur>=0&&par[cur]!==-1){const cx=cur%CW,cy=(cur/CW)|0;
     for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=cx+dx,ny=cy+dy;if(nx>=0&&ny>=0&&nx<CW&&ny<CH)m[ny*CW+nx]=0}
     cur=par[cur]}
    carved=true;break}}
  if(!carved)break}
 label();const main=bigMain();
 for(let i=0;i<N;i++)if(m[i]===0&&sizes[lab[i]]<MINK)m[i]=1;      /* мелкие озёра — не препятствие, просто суша */
 label();SEA={lab,main:bigMain(),sizes:sizes.slice()};
 return m}
function buildMask(){
 if(mask)return mask;
 const cv=document.createElement('canvas');cv.width=CW;cv.height=CH;
 const x=cv.getContext('2d',{willReadFrequently:true});x.scale(CW/worldW,CH/worldH);x.fillStyle='#000';
 Object.values(env.GEO.c).forEach(C=>{if(!C||!C.d)return;try{x.fill(new Path2D(C.d),'evenodd')}catch(e){}});
 const d=x.getImageData(0,0,CW,CH).data,m=new Uint8Array(CW*CH);
 for(let i=0;i<m.length;i++)m[i]=d[i*4+3]>110?1:0;
 try{fixSea(m)}catch(e){console.warn('MM fixSea',e)}
 mask=m;return m}
const cellOf=(x,y)=>{const cx=clampN(Math.floor(x/CELL),0,CW-1),cy=clampN(Math.floor(y/CELL),0,CH-1);return cy*CW+cx};
const okCell=(kind,i)=>kind==='air'?true:kind==='land'?mask[i]===1:mask[i]===0;
const cellPt=i=>[(i%CW)*CELL+CELL/2,Math.floor(i/CW)*CELL+CELL/2];
function isSeaPoint(x,y){return Number.isFinite(x)&&Number.isFinite(y)&&okCell('sea',cellOf(x,y))}
function nearestSeaPoint(x,y,maxR){const q=snap('sea',x,y,maxR||120,true);return q>=0?cellPt(q):null}
function snap(kind,x,y,maxR,main){
 if(main&&kind==='sea'&&SEA){const r=snapMain(x,y,maxR);if(r>=0)return r}
 const c0=cellOf(x,y);if(okCell(kind,c0))return c0;
 const cx=c0%CW,cy=Math.floor(c0/CW);
 for(let r=1;r<=maxR;r++){let best=-1,bd=1e9;
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=CW||ny>=CH)continue;const i=ny*CW+nx;if(okCell(kind,i)){const d=dx*dx+dy*dy;if(d<bd){bd=d;best=i}}}
  if(best>=0)return best}
 return -1}
function snapMain(x,y,maxR){
 const c0=cellOf(x,y),cx=c0%CW,cy=Math.floor(c0/CW),ok=i=>mask[i]===0&&SEA.lab[i]===SEA.main;
 if(ok(c0))return c0;
 for(let r=1;r<=maxR;r++){let best=-1,bd=1e9;
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=CW||ny>=CH)continue;const i=ny*CW+nx;if(ok(i)){const d=dx*dx+dy*dy;if(d<bd){bd=d;best=i}}}
  if(best>=0)return best}
 return -1}
function los(kind,a,b){if(!okCell(kind,cellOf(a[0],a[1]))||!okCell(kind,cellOf(b[0],b[1])))return false;const n=Math.ceil(dist(a,b)/(CELL*.6));for(let k=1;k<n;k++){const t=k/n;if(!okCell(kind,cellOf(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)))return false}return true}

/* ---------- поиск пути A* по сетке ---------- */
function findPath(kind,ax,ay,bx,by,maxSnap){
 if(kind==='air')return[[bx,by]];
 buildMask();
 const s=snap(kind,ax,ay,kind==='sea'?12:6),g=snap(kind,bx,by,maxSnap||16);
 if(s<0||g<0)return null;
 const N=CW*CH,G=new Float32Array(N).fill(1e9),from=new Int32Array(N).fill(-1),closed=new Uint8Array(N);
 const hx=[],hi=[];                              /* бинарная куча: ключ f и индекс */
 const push=(f,i)=>{let k=hx.length;hx.push(f);hi.push(i);while(k>0){const p=(k-1)>>1;if(hx[p]<=hx[k])break;[hx[p],hx[k]]=[hx[k],hx[p]];[hi[p],hi[k]]=[hi[k],hi[p]];k=p}};
 const pop=()=>{const r=hi[0],lf=hx.pop(),li=hi.pop();if(hx.length){hx[0]=lf;hi[0]=li;let k=0;for(;;){let l=2*k+1,rr=l+1,m=k;if(l<hx.length&&hx[l]<hx[m])m=l;if(rr<hx.length&&hx[rr]<hx[m])m=rr;if(m===k)break;[hx[m],hx[k]]=[hx[k],hx[m]];[hi[m],hi[k]]=[hi[k],hi[m]];k=m}}return r};
 const gx=g%CW,gy=Math.floor(g/CW);
 const h=i=>{const dx=Math.abs((i%CW)-gx),dy=Math.abs(Math.floor(i/CW)-gy);return Math.max(dx,dy)+.414*Math.min(dx,dy)};
 G[s]=0;push(h(s),s);let steps=0,found=false;
 while(hx.length&&steps++<160000){const i=pop();if(closed[i])continue;closed[i]=1;if(i===g){found=true;break}
  const cx=i%CW,cy=Math.floor(i/CW);
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=CW||ny>=CH)continue;const j=ny*CW+nx;if(closed[j]||!okCell(kind,j))continue;
   if(dx&&dy&&(!okCell(kind,cy*CW+nx)||!okCell(kind,ny*CW+cx)))continue;
   const ng=G[i]+(dx&&dy?1.414:1);if(ng<G[j]){G[j]=ng;from[j]=i;push(ng+h(j),j)}}}
 if(!found)return null;
 const cells=[];for(let i=g;i>=0;i=from[i]){cells.push(cellPt(i));if(i===s)break}
 cells.reverse();
 /* Route geometry starts on the validated raster cell, never from a stale off-land coordinate. */
 const pts=[...cells];
 if(pts.length===1)return[[bx,by]];
 /* спрямление по линии видимости */
 const out=[];let i=0;
 while(i<pts.length-1){let j=pts.length-1;while(j>i+1&&!los(kind,pts[i],pts[j]))j--;out.push(pts[j]);i=j}
 const last=out[out.length-1];
 if(last&&okCell(kind,cellOf(bx,by))&&dist(last,[bx,by])<CELL*3)out[out.length-1]=[bx,by];
 return out}

/* ---------- создание и состав ---------- */
function legionLabel(sub,number,own){
 const labels={inf:'Легион',tank:'Танковый легион',aabat:'Батарея',fort:'Укрепрайон',fighter:'Авиаэскадрилья',bomber:'Бомбардировочная группа',destroyer:'Эскадра',frigate:'Флотилия',carrier:'Авианосная группа',submarine:'Подводная эскадра'};
 return (labels[sub]||'Подразделение')+' №'+number+' · '+String(own||'');
}
function formationCount(sub){
 return sub==='inf'?8:sub==='tank'?3:(sub==='fighter'?3:sub==='bomber'?2:1);
}
function normalizeLegion(unit){
 if(!unit||!SPEC[unit.sub])return unit;
 const serial=Math.max(1,Number(unit.legionNo)||1);
 unit.legionNo=serial;
 unit.legionId=String(unit.legionId||('legion:'+unit.id));
 unit.legionName=String(unit.legionName||legionLabel(unit.sub,serial,unit.own)).slice(0,80);
 unit.formationCount=Math.max(1,Math.min(12,Math.round(Number(unit.formationCount)||formationCount(unit.sub))));
 return unit;
}
function mk(own,sub,x,y,extra){
 const S=SPEC[sub],id='mu'+(MM.seq++),serial=MM.units.filter(u=>u.own===own&&u.sub===sub).length+1;
 const u={id,own,sub,x,y,ang:0,hp:100,path:[],mission:'idle',base:null,fuel:S.range||0,cd:0,cap:0,name:'',
  legionId:'legion:'+id,legionNo:serial,legionName:legionLabel(sub,serial,own),formationCount:formationCount(sub)};
 if(extra)Object.assign(u,extra);normalizeLegion(u);MM.units.push(u);return u}
const kindOf=u=>SPEC[u.sub].kind;
const isEnemy=(a,b)=>a.own!==b.own&&(a.own===ME||b.own===ME||!!(env&&env.areHostile&&env.areHostile(a.own,b.own)));
function nearestBase(u){
 let best=null,bd=1e9;const sea=kindOf(u)==='sea';
 MM.bases.forEach(b=>{
  if(b.own&&b.own!==u.own)return;
  const x=sea?b.px:b.x,y=sea?b.py:b.y;
  if(!Number.isFinite(x)||!Number.isFinite(y)||(sea&&!isSeaPoint(x,y)))return;
  const d=dist([u.x,u.y],[x,y]);if(d<bd){bd=d;best=b}
 });
 return best;
}

/* ---------- приказы ---------- */
function say(t,own){MM.log.unshift(t);MM.log=MM.log.slice(0,6);if(own&&env&&env.toast)env.toast(t);MM.dirty=true}
function aiPathAllowed(u,path){
 if(!u||u.own===ME||!Array.isArray(path)||!env||!env.regionAt)return true;
 const allowed=(x,y)=>{const r=regionAtSim(x,y);return !r||r.owner===u.own||r.country===u.own||r.mine===true||!!(env.areHostile&&env.areHostile(u.own,r.owner))};
 for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],length=dist(a,b),steps=Math.max(1,Math.ceil(length/3));for(let s=0;s<=steps;s++){const t=s/steps;if(!allowed(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))return false}}
 return path.length===0||allowed(path[0][0],path[0][1]);
}
function orderMove(u,x,y,opt){
 const k=kindOf(u);opt=opt||{};if(!opt.auto){u.autoTgt=null;u.autoRoute=false}else u.autoRoute=true;
 if(k==='land'){
  buildMask();
  if(!okCell('land',cellOf(u.x,u.y))){const safe=snap('land',u.x,u.y,6);if(safe<0){if(opt.own)say('🪖 Армия находится вне доступной суши и не может начать движение',true);return false}const p=cellPt(safe);u.x=p[0];u.y=p[1]}
 }
 if(k==='air'){
  const base=u.base||nearestBase(u);if(!base)return false;
  const need=dist([u.x,u.y],[x,y])+dist([x,y],[base.x,base.y])+6;
  if(need>u.fuel&&opt.own){say('✈️ Вне радиуса: дальность — '+Math.round(SPEC[u.sub].range/2)+' ед. от базы',true);return false}
  u.path=[[x,y]];u.mission=opt.bomb?'bomb':'move';u.tgt=[x,y];return true}
 const p=findPath(k,u.x,u.y,x,y,opt.ai?(k==='sea'?24:18):(k==='sea'?14:5));
 if(opt.ai&&u.own!==ME&&k==='land'&&!aiPathAllowed(u,p))return false;
 if(!p||!p.length){if(opt.own)say(k==='sea'?'⚓ Корабли не могут туда плыть: нет морского пути':'🪖 Армия не может туда пройти: нет сухопутного пути',true);return false}
 u.path=p;u.mission='move';u.tgt=p[p.length-1];return true}
function orderStop(u){u.path=[];u.tgt=null;if(u.mission!=='rtb'||kindOf(u)!=='air')u.mission=kindOf(u)==='air'?'patrol':'idle'}
function orderRtb(u){const b=nearestBase(u);if(!b)return;const k=kindOf(u);
 if(k==='air'){u.path=[[b.x,b.y]];u.mission='rtb';u.tgt=[b.x,b.y];return}
 if(k==='sea'){orderMove(u,b.px,b.py,{own:u.own===ME});u.mission='rtb';return}
 orderMove(u,b.x,b.y,{own:u.own===ME})}

/* ---------- обновление ---------- */
function step(dt){
 MM.t+=dt;
 MM.units.forEach(u=>{
  const S=SPEC[u.sub],k=S.kind;
  if(k==='land'){if(u.fight>MM.t)u.fight=-99;if(!u.path.length&&MM.t-(u.fight||-99)>2)u.idleT=(u.idleT||0)+dt;else u.idleT=0;u.dug=u.idleT>6}
  /* топливо и возвращение */
  if(k==='air'){
   const b=u.base||nearestBase(u),onBase=b&&dist([u.x,u.y],[b.x,b.y])<5&&(u.mission==='idle'||u.mission==='rtb');
   if(onBase){u.fuel=Math.min(S.range,u.fuel+S.range*.35*dt);u.hp=Math.min(100,u.hp+6*dt);u.mission='idle';u.path=[]}
   else{
    if(b&&u.mission!=='rtb'&&u.fuel<dist([u.x,u.y],[b.x,b.y])*1.12+7){u.path=[[b.x,b.y]];u.mission='rtb';if(u.own===ME)say('✈️ '+u.name+': мало топлива, возвращаемся на базу')}
    if(u.mission==='patrol'||u.mission==='support'||u.mission==='bomb'&&!u.path.length)u.fuel-=S.spd*.28*dt;
    if(u.fuel<=0){u.hp=0;u.dead='fuel'}}}
  else if(k==='sea'){const b=nearestBase(u);if(b&&dist([u.x,u.y],[b.px,b.py])<8)u.hp=Math.min(100,u.hp+3*dt);if(u.mission==='blockade'&&!u.path.length){u.blockadeT=(u.blockadeT||0)+dt;if(u.blockadeT>=2){u.blockadeT=0;const bp=fromSim(u.x,u.y),ra=env&&env.blockadeTarget&&env.blockadeTarget(bp.x,bp.y);if(ra&&ra.enemyWar&&env.blockadeRegion)env.blockadeRegion(ra,u)}}}
  else{const b=nearestBase(u);if(b&&dist([u.x,u.y],[b.x,b.y])<6)u.hp=Math.min(100,u.hp+2.5*dt)}
  /* движение по маршруту */
  if(u.path.length){
   let terrainFactor=1;
   if(k==='land'&&env&&typeof env.regionAt==='function'){
    const tr=regionAtSim(u.x,u.y);const type=tr&&tr.terrain;
    terrainFactor=type==='mountain'?.58:type==='forest'?.78:type==='hill'?.86:type==='winter'?.76:type==='plantation'?.94:1;
   }
   let mv=S.spd*dt*(u.hp<35?.7:1)*terrainFactor;
   while(mv>0&&u.path.length){
    const p=u.path[0],d=dist([u.x,u.y],p);
    const a=Math.atan2(p[1]-u.y,p[0]-u.x);
    if(d>.01)u.ang+=((((a-u.ang)+Math.PI*3)%(Math.PI*2))-Math.PI)*Math.min(1,dt*(k==='air'?7:k==='sea'?3:6));
    if(d<=mv){u.x=p[0];u.y=p[1];mv-=d;if(k==='air')u.fuel-=d;u.path.shift()}
    else{u.x+=Math.cos(a)*mv;u.y+=Math.sin(a)*mv;if(k==='air')u.fuel-=mv;mv=0}}
   if(!u.path.length)arrive(u)}
 });
 /* визуальные следы: инверсия самолётов, кильватер кораблей, пыль армий, дым повреждённых, стройка укреплений */
 const V=MM.vis,onScr=(x,y)=>!V||(x>V.x-40&&x<V.x+V.w+40&&y>V.y-40&&y<V.y+V.h+40);
 MM.units.forEach(u=>{const S=SPEC[u.sub];if(!onScr(u.x,u.y))return;
  if(u.build){u.hp=Math.min(100,u.hp+3.2*dt);u.bT=(u.bT||0)-dt;if(u.bT<=0&&MM.fx.length<170){u.bT=.35;MM.fx.push({kind:'dust',x:u.x+rnd(-4,4),y:u.y+rnd(-2,3),s:1,t0:MM.t,life:.9})}if(u.hp>=100){u.build=0;addFx(u.x,u.y,'ping',1)}}
  if(S.static&&!u.build&&MM.t-(u.hurt||-99)>6)u.hp=Math.min(100,u.hp+1.1*dt);
  if(u.path.length&&MM.fx.length<160){u.trT=(u.trT||0)-dt;
   if(u.trT<=0){u.trT=S.kind==='air'?.16:S.kind==='sea'?.28:.4;
    const bx=u.x-Math.cos(u.ang)*5,by=u.y-Math.sin(u.ang)*5;
    MM.fx.push({kind:S.kind==='air'?'trail':S.kind==='sea'?'wake':'dust',x:bx,y:by,s:u.sub==='carrier'?1.4:1,t0:MM.t,life:S.kind==='air'?1.3:S.kind==='sea'?1.9:.9})}}
  if(u.hp<45&&u.hp>0&&MM.fx.length<165){u.smT=(u.smT||0)-dt;if(u.smT<=0){u.smT=.55;MM.fx.push({kind:'smoke',x:u.x+rnd(-1,1),y:u.y,s:.55,t0:MM.t,life:1.7});if(u.hp<22)MM.fx.push({kind:'fire',x:u.x+rnd(-2,2),y:u.y+rnd(-1,1),s:1,t0:MM.t,life:.5})}}
 });
 combat(dt);
 capture(dt);
 MM.units=MM.units.filter(u=>{if(u.hp>0)return true;
  const mine=u.own===ME;
  if(u.dead==='fuel')say((mine?'💀 Потеряно: ':'Противник потерял: ')+NAMES[u.sub]+' (без топлива)',mine);
  else say((mine?'💥 Уничтожено: ':'✅ Уничтожено у противника: ')+NAMES[u.sub],mine);
  {const kd=kindOf(u);MM.fx.push({kind:'ghost',sub:u.sub,own:u.own,x:u.x,y:u.y,ang:u.ang||0,dk:kd==='sea'?'sink':kd==='air'?'crash':'wreck',t0:MM.t,life:kd==='sea'?3.4:kd==='air'?1.7:2.2});
   addFx(u.x,u.y,'boom',kd==='air'?.8:1.5);if(kd!=='air')addFx(u.x,u.y,'smoke',1.6)}
  if(MM.sel===u.id)MM.sel=null;if(env&&env.lostUnit)env.lostUnit(u);return false});
 const addF=[];
 MM.fx=MM.fx.filter(f=>{if(MM.t-f.t0<f.life)return true;
  if(f.kind==='ghost'&&f.dk==='crash'){const a=1,ex=f.x+Math.cos(f.ang)*14,ey=f.y+Math.sin(f.ang)*14+6;addF.push({x:ex,y:ey,kind:'boom',s:1.5,t0:MM.t,life:FXLIFE.boom});addF.push({x:ex,y:ey,kind:'smoke',s:1.6,t0:MM.t,life:FXLIFE.smoke})}
  if(f.kind==='shot'){if(f.tk==='sea')addF.push({x:f.tx,y:f.ty,kind:'splash',s:1,t0:MM.t,life:.9});else if(f.tk==='land'&&f.after==='boom')addF.push({x:f.tx,y:f.ty,kind:'dust',s:1.7,t0:MM.t,life:1.1});addF.push({x:f.tx,y:f.ty,kind:f.after,s:f.as,t0:MM.t,life:FXLIFE[f.after]||.35});if(f.after==='boom'&&f.as>=.5)addF.push({x:f.tx,y:f.ty,kind:'smoke',s:1,t0:MM.t,life:FXLIFE.smoke})}
  return false});
 addF.forEach(f=>{if(MM.fx.length<150)MM.fx.push(f)});
}
function arrive(u){
 const k=kindOf(u);
 if(k==='air'){
  if(u.mission==='bomb'){bombRun(u)}
  else if(u.mission==='move')u.mission='patrol'}
 else if(u.mission==='move')u.mission='idle';
}
function bombRun(u){
 let hit=0;MM.units.forEach(t=>{if(!isEnemy(u,t)||kindOf(t)==='air')return;if(dist([u.x,u.y],[t.x,t.y])<10){t.hp-=38;hit++;addFx(t.x,t.y,'boom',1)}});
 addFx(u.x,u.y,'boom',1.6);
 const ra=regionAtSim(u.x,u.y);
 if(u.own===ME&&ra&&env.bombRegion)env.bombRegion(ra);
 if(u.own===ME)say('💣 Бомбардировка: '+(ra?ra.name:'цель')+(hit?` · поражено целей: ${hit}`:''),true);
 u.mission='rtb';const b=nearestBase(u);if(b)u.path=[[b.x,b.y]]}
const FXLIFE={boom:1.1,smoke:2.2,flash:.14};
function addFx(x,y,kind,s){if(MM.fx.length>140)MM.fx.splice(0,MM.fx.length-120);MM.fx.push({x,y,kind,s:s||1,t0:MM.t,life:FXLIFE[kind]||.35})}
/* выстрелы: для каждого рода войск свой снаряд (трассеры, снаряд, дуга, торпеда, бомба) */
const SHOT={inf:{cd:.32,life:.26,after:'hit',as:1},tank:{cd:1.1,life:.45,after:'boom',as:.5},destroyer:{cd:.9,life:.7,after:'boom',as:.55},fort:{cd:1.2,life:.6,after:'boom',as:.6},aabat:{cd:.4,life:.42,after:'hit',as:.9},frigate:{cd:.8,life:.65,after:'boom',as:.5},carrier:{cd:1.6,life:.6,after:'hit',as:1},submarine:{cd:3.4,life:1.5,after:'boom',as:.8},fighter:{cd:.5,life:.34,after:'hit',as:1},bomber:{cd:1.3,life:.8,after:'boom',as:.7}};
function shoot(a,t){const c=SHOT[a.sub];if(!c||MM.fx.length>110)return;
 if(MM.t-(a.shotT||-9)<c.cd)return;a.shotT=MM.t+rnd(0,.12);
 MM.fx.push({kind:'shot',tk:SPEC[t.sub].kind,sub:a.sub,mine:a.own===ME,x:a.x,y:a.y,tx:t.x+rnd(-1.2,1.2),ty:t.y+rnd(-1.2,1.2),t0:MM.t,life:c.life,after:c.after,as:c.as,seed:Math.random()});
 if(a.sub!=='submarine'&&a.sub!=='bomber')MM.fx.push({kind:'flash',x:a.x,y:a.y,t0:MM.t,life:.14,s:1});
 /* промахи: снаряды кораблей падают в воду рядом с целью */
 if(SPEC[t.sub].kind==='sea'&&(a.sub==='destroyer'||a.sub==='frigate'||a.sub==='carrier'||a.sub==='bomber')&&Math.random()<.45&&MM.fx.length<150)MM.fx.push({kind:'splash',x:t.x+rnd(-7,7),y:t.y+rnd(-7,7),s:.8,t0:MM.t+c.life*.8,life:.9})}
/* Пространственная сетка боя: сохраняет порядок отрядов, но не сравнивает каждую
   пару на глобальной карте. Радиус ячейки равен максимальной дальности атаки. */
const COMBAT_CELL=24;
function combatGrid(units){
 const grid=new Map();
 for(let i=0;i<units.length;i++){
  const u=units[i],cx=Math.floor(u.x/COMBAT_CELL),cy=Math.floor(u.y/COMBAT_CELL),key=cx+','+cy;
  let bucket=grid.get(key);if(!bucket)grid.set(key,bucket=[]);bucket.push(i);
 }
 return grid;
}
function combatNearby(grid,x,y,r){
 const out=[],x0=Math.floor((x-r)/COMBAT_CELL),x1=Math.floor((x+r)/COMBAT_CELL),
       y0=Math.floor((y-r)/COMBAT_CELL),y1=Math.floor((y+r)/COMBAT_CELL);
 for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){
  const bucket=grid.get(cx+','+cy);if(bucket)for(let i=0;i<bucket.length;i++)out.push(bucket[i]);
 }
 out.sort((a,b)=>a-b);return out;
}
function combat(dt){
 const U=MM.units,grid=combatGrid(U),focusLoad=new Map();
 for(let i=0;i<U.length;i++){const a=U[i];if(a.hp<=0)continue;const S=SPEC[a.sub];
  if(a.mission==='rtb'&&S.kind==='air'&&a.sub==='bomber')continue;
  let best=null,bd=1e9,bLoad=1e9;
  const nearby=combatNearby(grid,a.x,a.y,S.rg);
  for(let n=0;n<nearby.length;n++){const j=nearby[n],t=U[j];if(t.hp<=0||!isEnemy(a,t))continue;
   const dm=DM[a.sub][SPEC[t.sub].kind];if(!dm)continue;
   let d=dist([a.x,a.y],[t.x,t.y]);
   if(t.sub==='submarine'&&a.sub!=='submarine'&&d>7)continue;  /* лодку видно только вблизи */
   if(d<=S.rg){
    /* Распределяем огонь по доступным целям: не допускаем, чтобы целая армия
       мгновенно стирала одну ближайшую модель, пока остальные стоят без боя. */
    const load=focusLoad.get(t.id)||0;
    if(load<bLoad||(load===bLoad&&d<bd)){bLoad=load;bd=d;best=t}
   }}
  if(best){focusLoad.set(best.id,(focusLoad.get(best.id)||0)+1);
   let dmg=DM[a.sub][SPEC[best.sub].kind]*(.5+.5*a.hp/100)*dt*rnd(.7,1.3);
   if(a.sub==='fighter'&&best.sub==='bomber')dmg*=1.5;
   if(best.sub==='tank')dmg*=.85;
   if(best.sub==='fort')dmg*=.55;if(best.sub==='aabat')dmg*=.7;
   if(a.own===ME&&kindOf(a)==='land'&&combatNearby(grid,a.x,a.y,14).some(qi=>{const q=U[qi];return q.own===ME&&SPEC[q.sub].kind==='air'&&q.mission==='support'&&dist([q.x,q.y],[a.x,a.y])<14}))dmg*=1.18;
   if(SPEC[best.sub].kind==='land'){
    if(best.dug)dmg*=.85;if(best.fort)dmg*=.88;
    try{const tr=regionAtSim(best.x,best.y),tt=tr&&tr.terrain,cover=tt==='mountain'?1.42:tt==='forest'?1.24:tt==='winter'?1.18:tt==='hill'?1.13:tt==='plantation'?1.05:1;dmg/=cover}catch(e){}
   }
   best.hp-=dmg;a.fight=MM.t;best.hurt=MM.t;shoot(a,best);
   if(SPEC[best.sub].kind==='land'&&env&&env.battleDamage){try{const ra=regionAtSim(best.x,best.y);if(ra)env.battleDamage(ra,dmg,a)}catch(e){}}
   if(Math.random()<dt*3)addFx(best.x+rnd(-2,2),best.y+rnd(-2,2),'hit',1);
   /* истребители преследуют цель в воздухе */
   if(a.sub==='fighter'&&SPEC[best.sub].kind==='air'&&a.mission!=='rtb'&&a.fuel>dist([a.x,a.y],[best.x,best.y])+60)a.path=[[best.x,best.y]]}
 }
}
function capture(dt){
 if(!env||!env.regionAt)return;
 const units=MM.units,grid=combatGrid(units);
 units.forEach(u=>{
  if(kindOf(u)!=='land')return;
  u.capT=(u.capT||0)+dt;if(u.capT<.5)return;const dd=u.capT;u.capT=0;
  const ra=regionAtSim(u.x,u.y);if(!ra){u.cap=0;u.capId=null;return}
  /* Capture checks use the same spatial index as combat. This avoids scanning
     every enemy unit for every land unit when several fronts are active. */
  const contested=combatNearby(grid,u.x,u.y,10).some(index=>{
   const enemy=units[index];
   return enemy.hp>0&&isEnemy(u,enemy)&&kindOf(enemy)==='land'&&dist([u.x,u.y],[enemy.x,enemy.y])<10;
  });
  if(u.own===ME){
   if(!ra.enemyWar||ra.mine||contested||u.hp<20){if(!contested){u.cap=0;u.capId=null}return}
   if(u.capId!==ra.id){u.capId=ra.id;u.cap=0}
   u.cap+=dd;
   if(u.cap>=7){u.cap=0;u.capId=null;env.takeRegion(ra);addBase(ra);say('🚩 Захвачена область: '+ra.name,true);addFx(u.x,u.y,'flag',1)}
  }else{
   const hostile=!!(env.areHostile&&env.areHostile(u.own,ra.owner));
   if(!(ra.mine||ra.occupied||hostile)||ra.owner===u.own||contested)return;
   if(u.capId!==ra.id){u.capId=ra.id;u.cap=0}
   u.cap+=dd;
   if(u.cap>=14){
    u.cap=0;u.capId=null;
    const player=env.playerCountry?String(env.playerCountry()):'';
    if((ra.country===player||ra.mine)&&env.enemyRaid)env.enemyRaid(ra,u);
    else if(hostile&&env.captureWorldRegion)env.captureWorldRegion(ra,u);
    else if(env.enemyRaid)env.enemyRaid(ra,u);
    MM.bases=MM.bases.filter(b=>b.id!==ra.id);addFx(u.x,u.y,'flag',1);say('⚠️ '+u.own+' заняла область: '+ra.name,true)
   }
  }
 })}
function addBase(ra){
 if(!ra||!ra.id||MM.bases.some(b=>b.id===ra.id))return;
 const port=nearestSeaPoint(ra.x,ra.y,120);
 MM.bases.push({id:ra.id,name:ra.name,x:ra.x,y:ra.y,px:port?port[0]:null,py:port?port[1]:null,own:ME});
}

/* ---------- автоплан: реальные отряды сами идут к целям войны ---------- */
function autoCommand(){
 if(!env||!env.wars||!env.warTargets)return;
 const wars=env.wars().filter(w=>w.auto);if(!wars.length)return;
 const units=MM.units.filter(u=>u.own===ME&&kindOf(u)==='land'&&!SPEC[u.sub].static);if(!units.length)return;
 const bad=MM.autoBad||(MM.autoBad={});
 let tg=[];wars.forEach(w=>{try{tg=tg.concat(warTargetsSim(w))}catch(e){}});
 const free=tg.filter(t=>!t.occ&&!(bad[t.id]>MM.t));
 const byTid={};tg.forEach(t=>byTid[t.id]=t);
 const claimed={};units.forEach(u=>{if(u.autoTgt&&byTid[u.autoTgt]&&!byTid[u.autoTgt].occ)claimed[u.autoTgt]=(claimed[u.autoTgt]||0)+1});
 let budget=3,noPath=0;   /* не больше 3 расчётов пути за такт — чтобы не лагало */
 units.forEach(u=>{
  if(budget<=0)return;
  if(u.hp<30){u.autoTgt=null;if(!u.path.length&&u.mission!=='rtb'){const b=nearestBase(u);if(b&&dist([u.x,u.y],[b.x,b.y])>8){orderRtb(u);budget--}}return}
  if(u.mission==='rtb'&&u.hp<70)return;
  if(MM.t-(u.fight||-99)<2||u.cap>0)return;
  if(u.autoTgt){const t=byTid[u.autoTgt];if(t&&!t.occ&&u.path.length)return;u.autoTgt=null;u.autoRoute=false}
  else if(u.path.length)return;   /* ручной приказ игрока не трогаем, пока отряд идёт */
  let best=null,bs=1e18;
  free.forEach(t=>{const d=Math.hypot(t.x-u.x,t.y-u.y),sc=(t.pri?(t.pri-1)*400:300)+d+120*(claimed[t.id]||0);if(sc<bs){bs=sc;best=t}});
  if(!best)return;
  budget--;
  if(orderMove(u,best.x,best.y,{auto:true})){u.autoTgt=best.id;claimed[best.id]=(claimed[best.id]||0)+1}
  else{bad[best.id]=MM.t+45;noPath++}});
 if(noPath&&MM.t-(MM.autoWarnT||-99)>40){MM.autoWarnT=MM.t;say('🪖 Автоплан: к части целей нет сухопутного пути (за морем) — нужен флот или другая цель',true)}}

/* ---------- ИИ противника ---------- */
function aiThink(){
 if(!env||!env.wars)return;
 const difficulty=env.difficulty?env.difficulty():'normal';
 const aiScale=difficulty==='hard'?1.22:difficulty==='easy'?.78:1;
 const wars=env.wars().filter(w=>!w.won&&!w.dead&&!w.lost);
 const worldWars=(env.worldWars?env.worldWars():[]).filter(w=>w&&w.a&&w.b&&!w.ended);
 const worldNames=new Set(worldWars.flatMap(w=>[String(w.a).trim().toLowerCase(),String(w.b).trim().toLowerCase()]));
 const alive=new Set([...wars.map(w=>String(w.n||'').trim().toLowerCase()),...worldNames]);
 /* Не удаляем уже развёрнутые части из-за временного флага lost/dead:
    страна остаётся участником войны, пока война явно не завершена (won). */
 const declared=new Set([...(env.wars()||[]).filter(w=>!w.won).map(w=>String(w.n||'').trim().toLowerCase()),...worldNames]);
 wars.forEach(w=>{
  const stationed=(MM.garrisons||[]).filter(u=>u.own===w.n);
  if(stationed.length){
   const first=stationed[0],base=addEnemyBase(w.n,{x:first.x,y:first.y});
   stationed.forEach(g=>{if(!MM.units.some(u=>u.own===w.n&&u.sub===g.sub))mk(w.n,g.sub,g.x,g.y,{name:g.name,base:SPEC[g.sub].kind==='air'?base:null})});
   MM.garrisons=MM.garrisons.filter(u=>u.own!==w.n);
  }
  /* Если у страны не было мирных маркеров, разворачиваем начальные силы прямо при первом тике войны. */
  if(!MM.units.some(u=>u.own===w.n&&kindOf(u)==='land'&&!SPEC[u.sub].static))activateWarForces(w.n);
 });
 MM.units=MM.units.filter(u=>u.own===ME||alive.has(String(u.own||'').trim().toLowerCase())||declared.has(String(u.own||'').trim().toLowerCase()));
 MM.bases=MM.bases.filter(b=>!b.own||b.own===ME||alive.has(String(b.own||'').trim().toLowerCase())||declared.has(String(b.own||'').trim().toLowerCase()));
 wars.forEach(w=>{
  const mine=MM.units.filter(u=>u.own===w.n),nat=env.enemyNation&&env.enemyNation(w.n),pw=Math.max(20,Number(nat&&nat.power!=null?nat.power:w.enPow0)||50);
  const cap={land:Math.max(3,Math.round((4+Math.floor(pw/18))*aiScale)),sea:Math.max(1,Math.round((1+(pw>45?1:0))*aiScale)),air:Math.max(2,Math.round((2+(pw>55?1:0))*aiScale)),support:Math.max(1,Math.round((1+Math.floor(pw/90))*aiScale))};
  const cnt=k=>k==='support'?mine.filter(u=>u.sub==='aabat'||u.sub==='fort').length:mine.filter(u=>kindOf(u)===k&&!SPEC[u.sub].static).length;
  /* Доктрина «воюют армией»: если игрок стоит на земле врага или область уже потеряна, ИИ в первую очередь собирает сухопутную армию */
  let lostN=0;try{lostN=warTargetsSim(w).filter(t=>t.occ).length}catch(e){}
  const foeAll=MM.units.filter(u=>u.own===ME),invN=foeAll.filter(m=>kindOf(m)==='land'&&(()=>{const ra=regionAtSim(m.x,m.y);return !!ra&&ra.country===w.n})()).length;
  const borderTargets=warTargetsSim(w);
  const borderPressure=foeAll.some(m=>{
   if(kindOf(m)!=='land')return false;
   const ownRegion=regionAtSim(m.x,m.y);
   if(ownRegion&&ownRegion.country===w.n)return true;
   return borderTargets.some(t=>(t.x-m.x)*(t.x-m.x)+(t.y-m.y)*(t.y-m.y)<34*34);
  });
  const threat=invN>0||lostN>0||borderPressure,crisis=threat&&sumP(mine)<sumP(foeAll)*.7;
  if(threat){MM.shortLog=MM.shortLog||{};if(MM.t-(MM.shortLog['m'+w.n]||-999)>150){MM.shortLog['m'+w.n]=MM.t;say('🪖 '+w.n+' срочно наращивает армию для обороны'+(crisis?': стране грозит поражение, берёт кредиты':''))}}
  MM.spawnT=MM.spawnT||{};MM.spawnT[w.n]=(MM.spawnT[w.n]||0)-1.5;
  if(MM.spawnT[w.n]<=0){
   const sp=toSim(env.enemySpawn&&env.enemySpawn(w.n));
   if(sp){
    const eb=addEnemyBase(w.n,sp);
    const defi={land:(cap.land-cnt('land'))/cap.land,sea:(cap.sea-cnt('sea'))/cap.sea,air:(cap.air-cnt('air'))/cap.air,support:(cap.support-cnt('support'))/cap.support};
    /* перебираем роды войск по нехватке; если для одного нет места (нет выхода к морю), берём следующий */
    let pick='',sub=null,nm='',spot=null;
    const cands=buyOrder(defi,threat);
    for(const k of cands){
     if(k==='land'||k==='support'||k==='air'){spot=countryLandSpot(w.n,{x:sp.x+rnd(-6,6),y:sp.y+rnd(-6,6)},24)}
     else if(k==='sea'){const q=snap('sea',sp.x,sp.y,45,true);if(q>=0)spot=cellPt(q)}
     if(spot){pick=k;break}}
    if(pick==='land'){const poor=nat&&(Number(nat.treasury)||0)<ECOST.tank.m*1.5;sub=Math.random()<landInfChance(poor,crisis)?'inf':'tank';nm='Армия противника'}
    else if(pick==='sea'){const roll=Math.random();sub=roll<.25?'submarine':roll<.5?'frigate':roll<.82?'destroyer':'carrier';nm='Флот противника'}
    else if(pick==='air'){sub=cnt('air')%2?'bomber':'fighter';nm='Авиация противника'}
    else if(pick==='support'){sub='aabat';nm='Батарея ПВО противника'}
    /* расходы: враг платит казной, сталью, топливом, энергией и людьми, как игрок */
    let why='',paid=true;
    if(sub&&nat){why=ePay(nat,sub,{defend:threat});if(why)paid=false}
    if(sub&&!paid){MM.shortLog=MM.shortLog||{};if(MM.t-(MM.shortLog[w.n]||-999)>90){MM.shortLog[w.n]=MM.t;say('📉 '+w.n+' не может пополнить '+(pick==='sea'?'флот':pick==='air'?'авиацию':pick==='support'?'ПВО':'армию')+': '+why)}}
    else if(sub){
     if(pick==='air')mk(w.n,sub,spot[0],spot[1],{name:nm,base:eb})
     else mk(w.n,sub,spot[0],spot[1],{name:nm,base:null})}
    /* промышленность определяет темп: слабая индустрия — медленнее */
    const ind=nat&&Number(nat.industry)>0?Math.max(.4,Math.min(3,Number(nat.industry))):1;
    MM.spawnT[w.n]=(paid?22:30)*(crisis?.6:threat?.8:1)/(ind*aiScale)}
  }
 });
 const mine=MM.units.filter(u=>u.own===ME);
 wars.forEach(w=>{try{commander(w,mine)}catch(err){console.warn('MM commander',err)}});
 try{worldWarThink(worldWars,new Set(wars.map(w=>String(w.n))))}catch(err){console.warn('MM world-war commander',err)}
 try{seedWorldGarrisons()}catch(e){console.warn('MM restore garrisons',e)}
}
function worldWarThink(wars,playerWarNames=new Set()){
 if(!env||!env.worldWarTargets||!Array.isArray(wars)||!wars.length)return;
 MM.worldWarSpawned=MM.worldWarSpawned||{};
 MM.worldWarRecruitAt=MM.worldWarRecruitAt||{};
 const activeKeys=new Set(wars.map(w=>String(w.id||[w.a,w.b].sort().join('|'))));
 const activeNations=new Set(wars.flatMap(w=>[String(w.a),String(w.b)]));
 Object.keys(MM.worldWarSpawned).forEach(key=>{if(!activeKeys.has(key))delete MM.worldWarSpawned[key]});
 Object.keys(MM.worldWarRecruitAt).forEach(name=>{if(!activeNations.has(name))delete MM.worldWarRecruitAt[name]});
 let routeBudget=18;
 const start=Number(MM.worldWarCursor)||0;
 for(let offset=0;offset<wars.length&&routeBudget>0;offset++){
  const w=wars[(start+offset)%wars.length],key=String(w.id||[w.a,w.b].sort().join('|')),spawned=MM.worldWarSpawned[key]||(MM.worldWarSpawned[key]=[]);
  const sides=[w.a,w.b];
  sides.forEach(name=>{
   const hasLand=MM.units.some(u=>u.own===name&&kindOf(u)==='land'&&!SPEC[u.sub].static);
   if(hasLand){if(!spawned.includes(name))spawned.push(name);return}
   if(!spawned.includes(name)&&activateWarForces(name)>0)spawned.push(name);
  });
  sides.forEach(name=>{
   if(playerWarNames.has(String(name))||routeBudget<=0)return;
   let land=MM.units.filter(u=>u.own===name&&kindOf(u)==='land'&&!SPEC[u.sub].static&&u.hp>0);
   const nation=env.enemyNation?env.enemyNation(name):null;
   if(nation&&env.recruitWorldUnit&&MM.t-(Number(MM.worldWarRecruitAt[name])||-99)>=30){
    const power=Math.max(1,Number(nation.power)||1);
    const plan={inf:Math.min(4,1+Math.floor(power/55)),tank:Math.min(2,1+Math.floor(power/100))};
    let recruited=false,attempted=false;
    for(const sub of ['inf','tank']){
     const have=MM.units.filter(u=>u.own===name&&u.sub===sub&&u.hp>0).length;
     if(have>=plan[sub])continue;
     const reference=MM.bases.find(b=>b.own===name)||land[0];
     if(!reference){attempted=true;break}
     const spawn=countryLandSpot(name,{x:reference.x,y:reference.y},32);
     if(!spawn){attempted=true;break}
     attempted=true;
     if(!env.recruitWorldUnit(name,sub))continue;
     const unit=mk(name,sub,spawn[0],spawn[1],{mission:'idle',name:(sub==='inf'?'Пехота ':'Танки ')+name});
     if(unit){unit.worldReinforcement=true;recruited=true;MM.dirty=true}
     break;
    }
    if(attempted)MM.worldWarRecruitAt[name]=MM.t;
    if(recruited)land=MM.units.filter(u=>u.own===name&&kindOf(u)==='land'&&!SPEC[u.sub].static&&u.hp>0);
   }
   if(!land.length)return;
   const targets=(env.worldWarTargets(w,name)||[]).map(t=>({...t,...toSim({x:t.x,y:t.y})}));
   if(!targets.length)return;
   let budget=2;
   land.sort((a,b)=>b.hp-a.hp);
   land.forEach(u=>{
    if(routeBudget<=0||budget<=0||u.path.length||u.cap>0||u.hp<30||MM.t-(u.worldOrderT||-99)<5)return;
    const candidates=targets.slice().sort((a,b)=>dist([u.x,u.y],[a.x,a.y])-dist([u.x,u.y],[b.x,b.y]));
    for(const target of candidates.slice(0,3)){
     if(routeBudget<=0)break;
     routeBudget--;
     if(orderMove(u,target.x,target.y,{ai:true})){
      u.worldOrderT=MM.t;u.worldTarget=target.id||null;budget--;MM.dirty=true;break;
     }
    }
   });
  });
 }
 MM.worldWarCursor=(start+1)%wars.length;
}
/* ---------- ИИ-командир: оборона, концентрация сил, засады, отступление и самообучение тактики ---------- */
function addEnemyBase(n,sp){
 const bs=MM.bases.filter(b=>b.own===n);
 let near=null,nd=1e9;bs.forEach(b=>{const d=dist([b.x,b.y],[sp.x,sp.y]);if(d<nd){nd=d;near=b}});
 if(near&&nd<14)return near;
 if(bs.length>=4)return near;
 const port=nearestSeaPoint(sp.x,sp.y,60);
 const b={id:'eb:'+n+':'+bs.length,name:'Оборона: '+n,x:sp.x,y:sp.y,px:port?port[0]:null,py:port?port[1]:null,own:n};MM.bases.push(b);return b}
const TACT=['defend','attack','raid','turtle'];
const VAL={inf:1,tank:1.6,destroyer:1.8,frigate:1.3,carrier:3,submarine:1.9,fighter:1.5,bomber:1.7,fort:1.3,aabat:.8};
const pwr=u=>(VAL[u.sub]||1)*Math.max(0,u.hp)/100;
const sumP=a=>a.reduce((s,u)=>s+pwr(u),0);
function tBrain(){const st=env.S();if(!st.mmBrain||typeof st.mmBrain!=='object')st.mmBrain={q:{},n:{},steps:0};return st.mmBrain}
function tPrior(c,a){const P=c.split('|'),r=P[0],th=P[1],air=P[2];let v={defend:.4,attack:.35,raid:.3,turtle:.2}[a];
 if(th==='near'){if(a==='defend')v+=.3;if(a==='attack')v-=.15}
 if(r==='strong'){if(a==='attack')v+=.3;if(a==='turtle')v-=.15}
 if(r==='weak'){if(a==='turtle')v+=.25;if(a==='defend')v+=.1;if(a==='attack')v-=.2}
 if(air==='airDown'&&a==='raid')v+=.2;
 return v}
function tPick(c){if(Math.random()<.12)return TACT[Math.floor(Math.random()*TACT.length)];
 const b=tBrain();let best='defend',bv=-9;
 TACT.forEach(a=>{const k=c+'|'+a,n=b.n[k]||0,pr=tPrior(c,a),q=b.q[k]==null?pr:(b.q[k]*n+pr*2)/(n+2);if(q>bv){bv=q;best=a}});
 return best}
function tLearn(c,a,rew){const b=tBrain(),k=c+'|'+a;b.n[k]=(b.n[k]||0)+1;const q=b.q[k]==null?tPrior(c,a):b.q[k];b.q[k]=q+.25*(rew-q);b.steps++;MM.dirty=true}
MM.war=MM.war||{};
function go(u,x,y){
 if(u.aiTgt&&u.path.length&&dist(u.aiTgt,[x,y])<12)return true;
 u.aiTgt=[x,y];u.aiT=MM.t;
 let ok=orderMove(u,x,y,{ai:true});
 if(!ok&&kindOf(u)==='land'){const q=snap('land',x,y,36);if(q>=0){const p=cellPt(q);ok=orderMove(u,p[0],p[1],{ai:true})}}
 return ok}
function commander(w,mine){
 const my=MM.units.filter(u=>u.own===w.n);if(!my.length)return;
 const bases=MM.bases.filter(b=>b.own===w.n);
 const home=bases[0]||{x:my[0].x,y:my[0].y,px:my[0].x,py:my[0].y};
 const st=MM.war[w.n]=MM.war[w.n]||{tact:'defend',t:-99,c:'',hp:null};
 if(st.t>MM.t)st.t=-99;
 const inTerr=p=>{const ra=regionAtSim(p.x,p.y);return !!ra&&ra.country===w.n};
 /* Evaluate only the opposing forces on this country's front. Global enemy totals can
    make an AI nation defend forever because distant player armies distort its ratio. */
 const localMine=mine.filter(m=>{
  const ra=regionAtSim(m.x,m.y);
  return !!(ra&&ra.country===w.n)||bases.some(b=>dist([m.x,m.y],[b.x,b.y])<170)||my.some(u=>dist([m.x,m.y],[u.x,u.y])<110);
 });
 my.forEach(u=>{u.fort=kindOf(u)==='land'&&inTerr(u)});
 const mL=localMine.filter(m=>kindOf(m)==='land'),mS=localMine.filter(m=>kindOf(m)==='sea'),mA=localMine.filter(m=>kindOf(m)==='air');
 const invaders=mL.filter(inTerr).concat(mS.filter(m=>bases.some(b=>dist([m.x,m.y],[b.px,b.py])<40)));
 let lostTargets=[];try{lostTargets=warTargetsSim(w).filter(t=>t.occ)}catch(e){}
 const near=invaders.length>0||lostTargets.length>0||localMine.some(m=>kindOf(m)!=='air'&&dist([m.x,m.y],[home.x,home.y])<55);
 const ePow=sumP(my),mPow=sumP(localMine)+.1,myFi=mA.filter(m=>m.sub==='fighter').length,eFi=my.filter(u=>u.sub==='fighter').length;
 const ctx=(ePow/mPow>1.4?'strong':ePow/mPow<.7?'weak':'even')+'|'+(near?'near':'far')+'|'+(myFi>eFi?'airDown':'airUp');
 /* раз в 12 с: оценка прошлой тактики по результату боёв и выбор новой */
 if(MM.t-st.t>(env.difficulty&&env.difficulty()==='hard'?8:env.difficulty&&env.difficulty()==='easy'?18:12)){
  const eHP=my.reduce((a,u)=>a+u.hp,0),mHP=localMine.reduce((a,u)=>a+u.hp,0);
  if(st.hp){const dE=st.hp[0]-eHP,dM=st.hp[1]-mHP;tLearn(st.c,st.tact,clampN(.5+.5*(dM-dE)/(100*Math.max(2,my.length)),0,1))}
  st.c=ctx;st.tact=tPick(ctx);st.hp=[eHP,mHP];st.t=MM.t}
 /* Решение о наступлении/обороне зависит от реального соотношения сухопутных сил.
    Нейросеть выбирает тактику в обычной ситуации; при явном перевесе включается доктрина. */
 const forceRatio=ePow/Math.max(.1,mPow);
 /* Итоговая доктрина войны: 70% — реальное соотношение сил армий,
    30% — решение обучаемой тактической нейросети. */
 const forceSignal=clampN((ePow-mPow)/Math.max(1,ePow+mPow),-1,1);
 const nnSignal=st.tact==='attack'?1:st.tact==='raid'?.35:st.tact==='turtle'?-0.4:-1;
 const strategicScore=.7*forceSignal+.3*nnSignal;
 if(!near&&forceRatio>.35)st.tact='attack';
 else if(strategicScore>.15)st.tact='attack';
 else if(near&&forceRatio<.9)st.tact='defend';
 const nearest=(u,arr)=>{let b=null;arr.forEach(m=>{const d=dist([u.x,u.y],[m.x,m.y]);if(!b||d<b.d)b={m,d}});return b};
 /* отступление раненых на базу (лечатся у базы) */
 my.forEach(u=>{if(SPEC[u.sub].static)return;if(u.hp<30)u.heal=true;else if(u.hp>=75)u.heal=false;
  if(!u.heal)return;const k=kindOf(u);
  if(k==='air'){if(u.mission!=='rtb')orderRtb(u);return}
  const b=nearestBase(u);if(b&&(u.hp<=30||MM.t-(u.fight||-99)>1))go(u,k==='sea'?b.px:b.x,k==='sea'?b.py:b.y)});
 /* --- строительство обороны: укрепрайоны на угрожаемых направлениях и ПВО у баз (за счёт казны и ресурсов страны) --- */
 const nat=env.enemyNation&&env.enemyNation(w.n),pw0=Math.max(20,Number(nat&&nat.power!=null?nat.power:w.enPow0)||50);
 const forts=my.filter(u=>u.sub==='fort'),aas=my.filter(u=>u.sub==='aabat'),anchors=bases.length?bases:[home];
 if(MM.t-(st.bT||-99)>26){
  st.bT=MM.t;
  const thr=mine.filter(m=>kindOf(m)!=='air'&&(inTerr(m)||anchors.some(b=>dist([m.x,m.y],[b.x,b.y])<135))).sort((p,q)=>dist([p.x,p.y],[home.x,home.y])-dist([q.x,q.y],[home.x,home.y]));
  let want=null,at=null;
  if(mA.length&&aas.length<Math.min(3,1+Math.floor(pw0/60))){
   const bb=anchors.find(b=>!aas.some(a=>dist([a.x,a.y],[b.x,b.y])<32));
   if(bb){want='aabat';at=[bb.x+rnd(-5,5),bb.y+rnd(-5,5)]}}
  if(!want&&forts.length<Math.min(6,2+Math.floor(pw0/45))&&(thr.length||forts.length<1)){
   if(thr.length){const t0=thr[0],an=anchors.slice().sort((p,q)=>dist([p.x,p.y],[t0.x,t0.y])-dist([q.x,q.y],[t0.x,t0.y]))[0];
    const dx=t0.x-an.x,dy=t0.y-an.y,d=Math.hypot(dx,dy)||1,off=Math.min(38,d*.72);at=[an.x+dx/d*off,an.y+dy/d*off]}
   else at=[home.x+rnd(-8,8),home.y+rnd(-8,8)];
   if(!forts.some(f=>dist([f.x,f.y],at)<20))want='fort'}
  if(want&&at){const q=snap('land',at[0],at[1],8);
   if(q>=0){const pt=cellPt(q),why=ePay(nat,want);
    if(!why){mk(w.n,want,pt[0],pt[1],{name:want==='fort'?'Укрепрайон':'Батарея ПВО',build:1,hp:30});addFx(pt[0],pt[1],'ping',1);
     say('🏗 '+w.n+' возводит '+(want==='fort'?'укрепрайон':'батарею ПВО')+(want==='aabat'?' против вашей авиации':thr.length?' на угрожаемом направлении':' у столицы'))}
    else{MM.shortLog=MM.shortLog||{};if(MM.t-(MM.shortLog['d'+w.n]||-999)>120){MM.shortLog['d'+w.n]=MM.t;say('📉 '+w.n+' не может достроить оборону: '+why)}}}}}
 /* --- суша: оборона территории, сбор в кулак, наступление, окапывание --- */
 const L=my.filter(u=>kindOf(u)==='land'&&!u.heal&&!SPEC[u.sub].static);
 if(L.length){
  const c=[L.reduce((a,u)=>a+u.x,0)/L.length,L.reduce((a,u)=>a+u.y,0)/L.length];
  const defending=invaders.some(i=>kindOf(i)==='land')||lostTargets.length>0;
  let tgt=null;
  if(invaders.some(i=>kindOf(i)==='land'))tgt=invaders.filter(i=>kindOf(i)==='land').sort((p,q)=>dist([p.x,p.y],[home.x,home.y])-dist([q.x,q.y],[home.x,home.y]))[0];
  else if(lostTargets.length){const t=lostTargets.slice().sort((a,b)=>dist([a.x,a.y],[home.x,home.y])-dist([b.x,b.y],[home.x,home.y]))[0];tgt={x:t.x,y:t.y,occ:true};}
  else if(st.tact==='attack'){
   tgt=nearest({x:c[0],y:c[1]},mL);tgt=tgt?tgt.m:null;
   if(!tgt&&env.enemyTargets){
    const targets=(env.enemyTargets(w)||[]).map(t=>({...t,...toSim({x:t.x,y:t.y})}));
    const target=nearest({x:c[0],y:c[1]},targets);if(target)tgt=target.m;
   }
   if(!tgt){const mb=MM.bases.filter(b=>b.own===ME).sort((p,q)=>dist(c,[p.x,p.y])-dist(c,[q.x,q.y]))[0];if(mb)tgt={x:mb.x,y:mb.y}}
  }
  const order=L.slice().sort((p,q)=>tgt?dist([p.x,p.y],[tgt.x,tgt.y])-dist([q.x,q.y],[tgt.x,tgt.y]):0);
  const send=defending?Math.max(2,Math.ceil(order.length*.75)):(order.length>=3?Math.ceil(order.length*.75):order.length);   /* при наступлении четверть армии остаётся в резерве */
  /* глубокая оборона: если вторжение сильнее — отходим под защиту укрепрайона и бьём оттуда */
  let fallback=null;
  if(defending&&tgt){const loc=sumP(localMine.filter(m=>dist([m.x,m.y],[tgt.x,tgt.y])<40)),ours=sumP(L.filter(q=>dist([q.x,q.y],[tgt.x,tgt.y])<70)),
    fo=forts.filter(f=>f.hp>35).sort((p,q)=>dist([p.x,p.y],[tgt.x,tgt.y])-dist([q.x,q.y],[tgt.x,tgt.y]))[0],ral=fo||home;
   if(loc>ours*1.35&&dist([tgt.x,tgt.y],[ral.x,ral.y])>(fo?SPEC.fort.rg-3:18)){fallback=ral;
    if(MM.t-(st.fbT||-99)>45){st.fbT=MM.t;say('🛡 '+w.n+' отводит армию к '+(fo?'укрепрайону':'базе')+' и ждёт вторжение под огнём')}}}
  order.forEach((u,i)=>{
   if(MM.t-(u.fight||-99)<1.5&&!(fallback&&u.hp<45))return;                       /* в бою — стоим и бьём */
   if(fallback){go(u,fallback.x+rnd(-5,5),fallback.y+rnd(-5,5));return}
   if(tgt&&i<send){
    const dT=dist([u.x,u.y],[tgt.x,tgt.y]);
    if(!defending){
     const loc=sumP(localMine.filter(m=>dist([m.x,m.y],[tgt.x,tgt.y])<30)),ours=sumP(L.filter(q=>dist([q.x,q.y],[tgt.x,tgt.y])<60));
     if(loc>ours*2.2&&dT<55)return;                         /* не лезем на превосходящие силы — окапываемся */
     if(L.length>1&&dT>40&&dist([u.x,u.y],c)>40){go(u,c[0],c[1]);return}   /* сначала собираем армию */
    }
    go(u,tgt.x,tgt.y);return}
   const b=nearestBase(u);if(!tgt&&b&&dist([u.x,u.y],[b.x,b.y])>90)go(u,b.x+rnd(-6,6),b.y+rnd(-6,6))   /* иначе держим позицию и окапываемся */
  })}
 /* --- флот: оборона побережья, засады подлодок, не лезет на превосходящих --- */
 const SEA=my.filter(u=>kindOf(u)==='sea'&&!u.heal);
 SEA.forEach(u=>{
  if(MM.t-(u.fight||-99)<1.2)return;
  const b=nearestBase(u),pp=b?[b.px,b.py]:[home.px,home.py],tg=nearest(u,mS);
  if(u.sub==='submarine'){if(tg&&tg.d<45&&st.tact!=='turtle')go(u,tg.m.x,tg.m.y);return}
  if(st.tact==='turtle'){if(dist([u.x,u.y],pp)>25)go(u,pp[0],pp[1]);return}
  const threat=tg&&bases.some(q=>dist([tg.m.x,tg.m.y],[q.px,q.py])<75);
  if(tg&&(threat||(st.tact==='attack'&&tg.d<120)||(st.tact==='raid'&&tg.d<150))){
   const lp=sumP(mS.filter(m=>dist([m.x,m.y],[tg.m.x,tg.m.y])<35)),mp=sumP(SEA.filter(s=>dist([s.x,s.y],[tg.m.x,tg.m.y])<60));
   if(threat||mp*2.2>=lp)go(u,tg.m.x,tg.m.y);else if(dist([u.x,u.y],pp)>25)go(u,pp[0],pp[1]);
   return}
  if(dist([u.x,u.y],pp)>30)go(u,pp[0]+rnd(-10,10),pp[1]+rnd(-6,6))   /* патруль у порта */
 });
 /* --- авиация: перехват, прикрытие, бомбёжка уязвимых целей без прикрытия истребителей --- */
 my.filter(u=>kindOf(u)==='air'&&!u.heal).forEach(u=>{
  const b=u.base||nearestBase(u);if(!b||u.mission==='rtb')return;
  if(!(u.mission==='idle'||(u.mission==='patrol'&&!u.path.length)))return;
  const S=SPEC[u.sub],R=S.range*.42;if(u.fuel<S.range*.7)return;
  if(u.sub==='fighter'){
   const ta=mA.filter(m=>dist([b.x,b.y],[m.x,m.y])<R).sort((p,q)=>dist([b.x,b.y],[p.x,p.y])-dist([b.x,b.y],[q.x,q.y]))[0];
   if(ta&&(myFi<=eFi*2.5||near)){u.path=[[ta.x,ta.y]];u.mission='move';return}              /* перехват */
   if((st.tact==='attack'||st.tact==='raid')&&L.length){const cx=L.reduce((a,q)=>a+q.x,0)/L.length,cy=L.reduce((a,q)=>a+q.y,0)/L.length;
    if(dist([b.x,b.y],[cx,cy])<R&&MM.t-(u.aiT||-99)>10){u.aiT=MM.t;u.path=[[cx,cy]];u.mission='move'}}   /* прикрытие армии */
   return}
  if(st.tact==='turtle'||MM.t-(u.aiT||-99)<8)return;
  const cand=mine.filter(m=>kindOf(m)!=='air'&&dist([b.x,b.y],[m.x,m.y])<R).map(m=>{
   const danger=mA.filter(f=>f.sub==='fighter'&&dist([f.x,f.y],[m.x,m.y])<45).length,inside=inTerr(m)?2:0;
   return{m,score:(VAL[m.sub]||1)+inside-danger*1.5}}).sort((p,q)=>q.score-p.score)[0];
  if(!cand||cand.score<.6)return;
  if(st.tact==='defend'&&!inTerr(cand.m))return;
  u.aiT=MM.t;u.path=[[cand.m.x,cand.m.y]];u.mission='bomb';u.tgt=[cand.m.x,cand.m.y]
 });
}

/* ---------- старт и состав игрока ---------- */
function seedPlayer(){
 const home=MM.bases[0],player=String(env&&env.playerCountry?env.playerCountry():'');
 if(!home||!player)return;
 const landHome=countryLandSpot(player,{x:home.x,y:home.y},64);
 if(!landHome){say('⚠️ Не найдена территория игрока на карте. Стартовые войска не размещены.',true);return}
 home.x=landHome[0];home.y=landHome[1];
 const port=nearestSeaPoint(home.x,home.y,120);
 home.px=port?port[0]:null;home.py=port?port[1]:null;
 const pl=(sub,i,name)=>{
  const kind=SPEC[sub].kind;let x=home.x,y=home.y;
  if(kind==='sea'){
   if(!port)return null;
   const q=snap('sea',port[0]+i*3,port[1]+i*2,12,true);if(q<0)return null;
   const c=cellPt(q);x=c[0];y=c[1];
  }else if(kind==='land'){
   const spot=countryLandSpot(player,{x:home.x+rnd(-8,8),y:home.y+rnd(-8,8)},20)||landHome;
   x=spot[0];y=spot[1];
  }else{x=home.x+i*2.2;y=home.y+(i%2?1.6:-1.6)}
  return mk(ME,sub,x,y,{name,base:kind==='air'?home:null});
 };
 pl('inf',0,'1-я армия');pl('inf',1,'2-я армия');pl('tank',2,'1-я танковая армия');
 pl('destroyer',0,'Эсминец Флота');pl('frigate',1,'Фрегат Флота');
 pl('fighter',0,'Истребители 1');pl('fighter',1,'Истребители 2');pl('bomber',2,'Бомбардировщики 1');
}
/* На глобальной карте показываем только армию игрока и страны, с которыми идёт активная война.
   Мирные гарнизоны остаются в памяти движка и автоматически разворачиваются при объявлении войны,
   но не засоряют карту маркерами всех государств. Сетевые игроки сохраняют отдельный режим отображения. */
function visibleArmyUnits(){
 /* Показываем войска игрока и только тех стран, которые воюют с ним.
    Мирные гарнизоны и отдельные войны ИИ продолжают существовать в симуляции,
    но не засоряют стратегическую карту игрока. */
 const player=String(env&&env.playerCountry?env.playerCountry():ME);
 const opponents=new Set();
 (env&&env.wars?env.wars():[]).forEach(w=>{
  if(w&&!w.won&&!w.dead&&!w.lost&&w.n)opponents.add(String(w.n));
 });
 (env&&env.worldWars?env.worldWars():[]).forEach(w=>{
  if(!w||w.ended)return;
  const a=String(w.a||''),b=String(w.b||'');
  if(a===player&&b)opponents.add(b);
  else if(b===player&&a)opponents.add(a);
 });
 return (MM.units||[]).filter(u=>u&&SPEC[u.sub]&&(u.own===ME||u.own===player||opponents.has(String(u.own))))
  .concat((MM.remoteUnits||[]).filter(u=>u&&u.remote&&SPEC[u.sub]));
}
function worldCountryEntries(){
 const entries=[];
 if(env&&typeof env.worldCountries==='function'){
  try{const rows=env.worldCountries();if(Array.isArray(rows))rows.forEach(row=>{if(row&&row.name&&row.geometry)entries.push({name:String(row.name),iso:String(row.iso||''),geometry:row.geometry})})}catch(e){console.warn('MM world countries',e)}
 }
 if(!entries.length){
  Object.values(env&&env.GEO&&env.GEO.c||{}).forEach(C=>{
   const name=C&&(C.name||C.country);if(name&&C.regs)entries.push({name:String(name),iso:String(C.iso||''),geometry:C});
  });
 }
 return entries;
}
function worldStatsFor(name){
 const nation=env&&env.enemyNation?env.enemyNation(name):null;
 const units=(MM.units||[]).filter(u=>u&&u.own===name&&u.hp>0&&SPEC[u.sub]);
 const garrisons=(MM.garrisons||[]).filter(u=>u&&u.own===name&&u.garrison&&SPEC[u.sub]);
 if(!nation&&!units.length&&!garrisons.length)return null;
 const count=predicate=>units.filter(u=>predicate(u)).length;
 return{
  power:Math.max(0,Number(nation&&nation.power)||0),
  manpower:Math.max(0,Number(nation&&nation.manpower)||0),
  aa:Math.max(0,Number(nation&&nation.aa)||0),
  morale:clampN(Number(nation&&nation.morale)||0,0,100),
  exhaustion:clampN(Number(nation&&nation.exhaustion)||0,0,100),
  gdp:Math.max(0,Number(nation&&nation.gdp)||0),
  treasury:Number(nation&&nation.treasury)||0,
  debt:Math.max(0,Number(nation&&nation.debt)||0),
  population:Math.max(0,Number(nation&&nation.pop)||0),
  stability:clampN(Number(nation&&nation.stability)||0,0,100),
  mapUnits:units.length+garrisons.length,
  activeUnits:units.length,
  garrisonMarkers:garrisons.length,
  infantry:count(u=>u.sub==='inf'),
  tanks:count(u=>u.sub==='tank'),
  aircraft:count(u=>SPEC[u.sub].kind==='air'&&!SPEC[u.sub].static),
  navy:count(u=>SPEC[u.sub].kind==='sea'),
  antiAir:count(u=>u.sub==='aabat'),
  updatedAt:Number(env&&env.monthIndex?env.monthIndex():0)
 };
}
function syncWorldMilitaryStats(unit,name){
 const stats=worldStatsFor(name);if(!stats)return;
 unit.worldStats=stats;
 unit.name='Гарнизон '+name;
}
function seedWorldGarrisons(){
 MM.garrisons=MM.garrisons||[];
 const active=new Set([...(env&&env.wars?env.wars():[]).filter(w=>!w.won&&!w.dead&&!w.lost).map(w=>String(w.n)),...((env&&env.worldWars?env.worldWars():[]).flatMap(w=>[String(w.a),String(w.b)]))]);
 const player=env&&env.playerCountry?String(env.playerCountry()):'';
 const countries=worldCountryEntries();
 const seen=new Set();
 countries.forEach(({name,geometry})=>{
  if(!name||name===ME||name===player||seen.has(name))return;
  seen.add(name);
  if(active.has(name))return;
  const existing=MM.garrisons.find(u=>u.own===name&&u.garrison);
  if(existing){syncWorldMilitaryStats(existing,name);return}
  if(MM.units.some(u=>u.own===name))return;
  const regs=(geometry.regs||[]).filter(r=>Number.isFinite(r.cx)&&Number.isFinite(r.cy)).sort((a,b)=>(b.s||0)-(a.s||0));
  if(!regs.length)return;
  const candidates=regs.slice(0,Math.min(24,regs.length));
  let point=null;
  for(const region of candidates){
   const preferred=toSim({x:region.cx,y:region.cy});
   point=countryLandSpot(name,preferred,24);
   if(point)break;
  }
  if(!point){
   const preferred=toSim({x:regs[0].cx,y:regs[0].cy});
   const cell=snap('land',preferred.x,preferred.y,14);
   if(cell>=0){
    const candidate=cellPt(cell),actual=regionAtSim(candidate[0],candidate[1]);
    if(actual&&String(actual.owner||actual.country||'')===String(name))point=candidate;
   }
  }
  if(!point)return;
  const add=(sub,x,y,label)=>{
   const unit=normalizeLegion({id:'g:'+name+':'+sub,own:name,sub,x,y,ang:0,hp:100,path:[],mission:'idle',fuel:SPEC[sub].range||0,name:label,garrison:true,legionNo:1});
   syncWorldMilitaryStats(unit,name);
   MM.garrisons.push(unit);
  };
  add('inf',point[0],point[1],'Гарнизон '+name);
 });
 MM.garrisons=MM.garrisons.filter(u=>u&&u.garrison&&u.own!==player&&seen.has(String(u.own)));
}
function refreshWorldMilitary(){
 seedWorldGarrisons();
}
/* Находим клетку суши строго внутри территории указанной страны.
   snap() ищет ближайшую сушу глобально, поэтому его результат обязательно перепроверяется
   через географию провинций: иначе войска могут появиться у соседей или у игрока. */
function countryLandSpot(name,preferred,radius){
 if(!name||!env)return null;
 const p=preferred&&Number.isFinite(preferred.x)&&Number.isFinite(preferred.y)?preferred:null;
 /* Запасной поиск нужен не только когда GEO отсутствует, но и когда GEO.c частично загружен
    или не содержит запись страны. При наличии regionAt точка принимается только после
    проверки владельца: это не позволяет спавнить подкрепления на нейтральной/чужой земле. */
 const belongsToCountry=ra=>!!ra&&String(ra.owner||ra.country||'')===String(name);
 const fallback=()=>{
  if(!p)return null;
  const q=snap('land',p.x,p.y,Math.max(18,Number(radius)||30));
  if(q<0)return null;
  const pt=cellPt(q),ra=regionAtSim(pt[0],pt[1]);
  return env.GEO?(belongsToCountry(ra)?pt:null):(!ra||belongsToCountry(ra)?pt:null);
 };
 if(!env.GEO)return fallback();
 const countries=Object.values(env.GEO.c||{}),iso=env.countryISO?String(env.countryISO(name)||''):String(name);
 const C=(env.GEO.c&&(env.GEO.c[name]||env.GEO.c[iso]))||countries.find(c=>c&&(c.name===name||c.iso===iso));
 const regs=(C&&C.regs||[]).filter(r=>Number.isFinite(r.cx)&&Number.isFinite(r.cy));
 if(!regs.length)return fallback();
 const ranked=regs.slice().sort((a,b)=>{
  if(p){const da=(a.cx/scaleX-p.x)**2+(a.cy/scaleY-p.y)**2,db=(b.cx/scaleX-p.x)**2+(b.cy/scaleY-p.y)**2;return da-db}
  return (b.s||0)-(a.s||0);
 });
 const candidates=[];
 const preferredMatchesCountry=p&&ranked.some(r=>Math.hypot(r.cx/scaleX-p.x,r.cy/scaleY-p.y)<=Math.max(90,(Number(radius)||30)*3));
 if(preferredMatchesCountry)candidates.push(p);
 ranked.slice(0,Math.min(48,ranked.length)).forEach(r=>candidates.push(toSim({x:r.cx,y:r.cy})));
 const rad=Math.max(18,Number(radius)||30);
 for(const c of candidates){
  const direct=regionAtSim(c.x,c.y);
  if(belongsToCountry(direct)&&okCell('land',cellOf(c.x,c.y)))return[c.x,c.y];
  const q=snap('land',c.x,c.y,rad);
  if(q<0)continue;
  const pt=cellPt(q),ra=regionAtSim(pt[0],pt[1]);
  if(belongsToCountry(ra))return[pt[0],pt[1]];
 }
 return fallback();
}
function activateWarForces(name){
 if(!name||!env||!MM.ready)return 0;
 const already=MM.units.filter(u=>u.own===name);
 const garrison=(MM.garrisons||[]).filter(u=>u.own===name);
 if(garrison.length){
  const first=garrison[0],base=addEnemyBase(name,{x:first.x,y:first.y});
  garrison.forEach(u=>{
   const spot=SPEC[u.sub].kind==='land'?countryLandSpot(name,{x:u.x,y:u.y},32):[u.x,u.y];
   if(spot)mk(name,u.sub,spot[0],spot[1],{name:u.name,base:SPEC[u.sub].kind==='air'?base:null});
  });
  MM.garrisons=MM.garrisons.filter(u=>u.own!==name);
 }
 /* GEO.c в разных наборах карты индексируется то названием, то ISO-кодом. */
 const countries=Object.values(env.GEO&&env.GEO.c||{});
 const C=(env.GEO&&env.GEO.c&&env.GEO.c[name])||countries.find(c=>c&&(c.name===name||c.iso===name));
 const regs=(C&&C.regs||[]).filter(r=>Number.isFinite(r.cx)&&Number.isFinite(r.cy));
 let sp=null;
 try{if(env.enemySpawn)sp=toSim(env.enemySpawn(name))}catch(e){}
 if(!sp&&regs.length){const r=regs.slice().sort((a,b)=>(b.s||0)-(a.s||0))[0];sp=toSim({x:r.cx,y:r.cy})}
 if(!sp&&already.length)sp={x:already[0].x,y:already[0].y};
 if(!sp)return MM.units.filter(u=>u.own===name).length;
 const ensure=(sub,x,y,label)=>{
  if(MM.units.some(u=>u.own===name&&u.sub===sub))return;
  const q=mk(name,sub,x,y,{name:label,base:SPEC[sub].kind==='air'?base:null});
  q.fuel=SPEC[sub].range||q.fuel;return q;
 };
 const land=(dx,dy)=>countryLandSpot(name,{x:sp.x+dx,y:sp.y+dy},Math.max(24,Math.hypot(dx,dy)+16));
 /* Координата столицы может оказаться на воде/границе: пробуем соседние крупные провинции. */
 let anchor=sp,p1=land(0,0);
 if(!p1&&regs.length){const ranked=regs.slice().sort((a,b)=>(b.s||0)-(a.s||0));for(const r of ranked.slice(0,24)){const q0=toSim({x:r.cx,y:r.cy});const q=snap('land',q0.x,q0.y,28);if(q>=0){anchor=q0;p1=cellPt(q);break}}}
 if(anchor!==sp){sp=anchor;}
 const base=addEnemyBase(name,sp);
 const p2=land(5,4),p3=land(-5,-4);
 if(p1&&!MM.units.some(u=>u.own===name&&SPEC[u.sub].kind==='land'&&!SPEC[u.sub].static))ensure('inf',p1[0],p1[1],'Пехота '+name);
 if(p2&&!MM.units.some(u=>u.own===name&&u.sub==='tank'))ensure('tank',p2[0],p2[1],'Танки '+name);
 if(p3&&!MM.units.some(u=>u.own===name&&u.sub==='aabat'))ensure('aabat',p3[0],p3[1],'ПВО '+name);
 const air=land(2,-3)||p1||p2;
 if(air){ensure('fighter',air[0],air[1],'Истребители '+name);ensure('bomber',air[0]+.8,air[1]+.8,'Бомбардировщики '+name)}
 let sea=-1;
 for(const r of regs.slice(0,Math.min(regs.length,12))){
  const rp=toSim({x:r.cx,y:r.cy});if(!rp)continue;
  sea=snap('sea',rp.x,rp.y,40,true);if(sea>=0)break;
 }
 if(sea>=0){const q=cellPt(sea);ensure('destroyer',q[0],q[1],'Эсминец '+name);ensure('submarine',q[0]+.8,q[1]+.8,'Подлодка '+name)}
 /* SVG перерисуется следующим кадром, не блокируем обработчик объявления войны. */
 MM.dirty=true;MM.hsig=null;
 return MM.units.filter(u=>u.own===name).length;
}
function ensureFleet(){
 const st=env.S();if(!st.milmap)st.milmap={};
 if(st.milmap.fleetGiven)return;
 if(MM.units.some(u=>u.own===ME&&SPEC[u.sub].kind==='sea'))return;
 const home=MM.bases[0];if(!home||!isSeaPoint(home.px,home.py))return say('⚓ Нет подтверждённой морской базы: флот не размещён на суше',true);
 const fleet=[['destroyer','Эсминец Флота',0],['frigate','Фрегат Флота',1]].map(([sub,name,i])=>{const q=snap('sea',home.px+i*3,home.py+i*2,12,true);if(q<0)return null;const c=cellPt(q);return mk(ME,sub,c[0],c[1],{name})}).filter(Boolean);
 if(!fleet.length)return;st.milmap.fleetGiven=true;
 MM.dirty=true;say('⚓ Выдан стартовый флот: эсминец и фрегат',true)}
function deploy(sub){
 const S=SPEC[sub],c=S.cost;if(!c||!env)return;const st=env.S();
 if(c.money&&st.money<c.money)return say('Не хватает денег: нужно '+c.money,true);
 if(c.army&&st.army-c.army<5000)return say('Не хватает личного состава',true);
 const home=MM.bases[0];if(!home)return;
 const kind=S.kind,n=MM.units.filter(u=>u.own===ME&&u.sub===sub).length+1;
 let x=home.x,y=home.y;
 if(kind==='sea'){if(!isSeaPoint(home.px,home.py))return say('⚓ У страны нет подтверждённой морской базы',true);const q=snap('sea',home.px,home.py,12,true);if(q<0)return say('⚓ Нет доступной морской клетки для размещения флота',true);const c0=cellPt(q);x=c0[0];y=c0[1]}
 else if(kind==='land'){const player=String(env.playerCountry?env.playerCountry():'');const p=countryLandSpot(player,{x:x+rnd(-4,4),y:y+rnd(-4,4)},20);if(!p)return say('Нет свободной провинции на вашей территории для размещения',true);x=p[0];y=p[1]}
 if(c.money)st.money-=c.money;if(c.army)st.army-=c.army;
 const u=mk(ME,sub,x,y,{name:S.name+' '+n,base:kind==='air'?home:null});
 MM.sel=u.id;MM.dirty=true;env.save();say('➕ Сформировано: '+u.name,true)}
function deployProduced(uid){
 const st=env.S(),pu=(st.militaryUnits||[]).find(x=>x.id===uid);if(!pu||pu.onMap)return;
 const sub=SPEC[pu.type]?pu.type:null;if(!sub)return;
 const home=MM.bases[0];if(!home)return;const S=SPEC[sub],kind=S.kind;
 let x=home.x,y=home.y;
 if(kind==='sea'){if(!isSeaPoint(home.px,home.py))return say('⚓ У страны нет подтверждённой морской базы',true);const q=snap('sea',home.px,home.py,12,true);if(q<0)return say('⚓ Нет доступной морской клетки для размещения флота',true);const c0=cellPt(q);x=c0[0];y=c0[1]}
 else if(kind==='land'){const player=String(env.playerCountry?env.playerCountry():'');const p=countryLandSpot(player,{x,y},20);if(!p)return say('Нет свободной провинции на вашей территории для размещения',true);x=p[0];y=p[1]}
 const u=mk(ME,sub,x,y,{name:pu.name,base:kind==='air'?home:null,pid:uid});pu.onMap=u.id;MM.sel=u.id;MM.dirty=true;env.save();say('🚀 На карте: '+pu.name,true)}

/* ---------- тап по карте ---------- */
function toMap(e){const svg=MM.svg;if(!svg||!svg.getScreenCTM)return null;const m=svg.getScreenCTM();if(!m)return null;const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const q=pt.matrixTransform(m.inverse());return{x:q.x/scaleX,y:q.y/scaleY}}
function unitsPerPx(){const svg=MM.svg,r=svg.getBoundingClientRect(),vb=svg.viewBox.baseVal;return vb&&r.width?vb.width/r.width/scaleX:1}
function hit(p,own){const up=unitsPerPx();let best=null,bd=1e9;
 visibleArmyUnits().forEach(u=>{if((own===ME)!==(u.own===ME)||u.hid)return;const d=dist([p.x,p.y],[u.x,u.y]),r=(SPEC[u.sub].px*.9)*(MM.zf||1)*up*1.25;if(d<r&&d<bd){bd=d;best=u}});return best}
function handleTap(e){
 if(!MM.ready||!MM.svg)return false;
 const p=toMap(e);if(!p)return false;
 if(MM.mode==='placeAA'){const q=snap('land',p.x,p.y,8);if(q<0){say('🛡️ ПВО можно размещать только на суше',true);return true}const st=env.S();if((st.money||0)<500){say('Не хватает 500 млн для батареи ПВО',true);return true}const c=cellPt(q);st.money-=500;const aa=mk(ME,'aabat',c[0],c[1],{name:'Батарея ПВО'});MM.sel=aa.id;MM.mode='move';MM.dirty=true;env.save();say('🛡️ Батарея ПВО размещена. Выберите её и задайте новую позицию при необходимости.',true);paintHud(true);return true}
 const own=hit(p,ME);
 if(own){MM.inspect=null;const grp=(MM.clusters&&MM.clusters[own.id])||[own];
  if(grp.length>1){const mine=grp.filter(x=>x.own===ME),i=mine.findIndex(x=>x.id===MM.sel),nx=mine[(i+1)%mine.length];MM.sel=nx.id;say('Группа: '+grp.length+' частей рядом — выбрано: '+nx.name+'. Приблизьте карту или нажмите ещё раз для следующей.');MM.mode='move';MM.dirty=true;paintHud(true);return true}
  MM.sel=MM.sel===own.id?null:own.id;MM.mode='move';MM.dirty=true;paintHud(true);return true}
 const enemy=hit(p,'enemy');
 const u=byId(MM.sel);
 if(!u){if(enemy){MM.inspect=enemy.id;paintHud(true);return true}MM.inspect=null;MM.sel=null;return false}
 const en=enemy,tx=en?en.x:p.x,ty=en?en.y:p.y;
 let ok=false;
 if(MM.mode==='blockade'&&SPEC[u.sub].kind==='sea'){ok=orderMove(u,tx,ty,{own:true});if(ok)u.mission='blockade'}
 else if(MM.mode==='support'&&SPEC[u.sub].kind==='air'){ok=orderMove(u,tx,ty,{own:true});if(ok)u.mission='support'}
 else ok=orderMove(u,tx,ty,{own:true,bomb:MM.mode==='bomb'&&u.sub==='bomber'});
 if(ok){addFx(tx,ty,'ping',1);if(['bomb','support','blockade'].includes(MM.mode))MM.mode='move'}
 MM.dirty=true;paintHud(true);return true}
const byId=id=>MM.units.find(u=>u.id===id)||(MM.garrisons||[]).find(u=>u.id===id)||(MM.remoteUnits||[]).find(u=>u.id===id);

/* ---------- 2D-модели ---------- */
const COL={me:'#2f6fd0',en:'#d33a45'};
function ownerColor(own){return own===ME?COL.me:COL.en}
const sym=pts=>pts.concat(pts.slice(0,-1).reverse().map(p=>[p[0],-p[1]])).map((p,i)=>(i?'L':'M')+p[0]+' '+p[1]).join('')+'Z';
function soldierFigure(x,y,c){
 return `<g class="mm-soldier" transform="translate(${x} ${y})">
  <ellipse cx="0" cy="3.8" rx="3.8" ry="2" fill="#071522" opacity=".42"/>
  <path d="M-1.8 1.8L-2.8 5.2M1.8 1.8L2.8 5.2" stroke="#17202a" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M-2.7 -2.4Q-3.4 -0.4 -2 2.2L2 2.2Q3.4 -.4 2.7 -2.4Z" fill="${c}" stroke="#17202a" stroke-width=".8"/>
  <path d="M-2.6 -1.1L-4.8 1.3M2.6 -1.1L4.8 1.3" stroke="${c}" stroke-width="1.2" stroke-linecap="round"/>
  <path d="M-2.8 -1.8L-4.5 -4.6L-3.5 -5.1L-.9 -2.9" fill="#263746" stroke="#fff" stroke-width=".45"/>
  <circle cx="0" cy="-4.1" r="2.05" fill="#d7c6a4" stroke="#17202a" stroke-width=".65"/>
  <path d="M-2.1 -4.6Q0 -7.3 2.1 -4.6L1.6 -3.6H-1.6Z" fill="#33495a" stroke="#fff" stroke-width=".55"/>
  <path d="M3.2 -2.5L6.5 -6.4" stroke="#17202a" stroke-width="1.25" stroke-linecap="round"/>
  <path d="M3.2 -2.5L6.5 -6.4" stroke="#d6e0e8" stroke-width=".55" stroke-linecap="round"/>
 </g>`;
}
function tankFigure(x,y,c){
 return `<g class="mm-vehicle" transform="translate(${x} ${y})">
  <ellipse cx="0" cy="2" rx="7.2" ry="4.2" fill="#071522" opacity=".38"/>
  <rect x="-7" y="-5" width="14" height="10" rx="2.5" fill="#26333a" stroke="#fff" stroke-width=".8"/>
  <rect x="-4.9" y="-4.2" width="9.8" height="8.4" rx="2" fill="${c}" stroke="#17202a" stroke-width=".75"/>
  <path d="M-4 -3.2H4M-4 3.2H4" stroke="#d8e1e8" stroke-width=".7" opacity=".8"/>
  <rect x="-2.7" y="-2.4" width="5.4" height="4.8" rx="1.5" fill="#42525c" stroke="#fff" stroke-width=".55"/>
  <path d="M0 0L0 -7.8" stroke="#26333a" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M-5.8 -5V5M5.8 -5V5" stroke="#a8b5bd" stroke-width=".7"/>
 </g>`;
}
function planeFigure(x,y,c){
 return `<g class="mm-aircraft" transform="translate(${x} ${y})">
  <path d="M0 -8L2 -1L7 2L7 4L2 3L1 8L-1 8L-2 3L-7 4L-7 2L-2 -1Z" fill="${c}" stroke="#fff" stroke-width=".75" stroke-linejoin="round"/>
  <path d="M0 -5V5" stroke="#17202a" stroke-width=".65"/>
 </g>`;
}
function sprite(sub,own){
 const c=ownerColor(own),st='stroke="#fff" stroke-width="1.1" stroke-linejoin="round"';
 switch(sub){
  case'inf':{
   const positions=[[-12,-6],[-4,-6],[4,-6],[12,-6],[-12,7],[-4,7],[4,7],[12,7]];
   return `<g class="mm-legion-formation">${positions.map(([x,y])=>soldierFigure(x,y,c)).join('')}</g>`;
  }
  case'tank':return `<g class="mm-tank-formation">${[[-8,-4],[8,-4],[0,8]].map(([x,y])=>tankFigure(x,y,c)).join('')}</g>`;
  case'fort':return `<rect x="-11" y="-8" width="22" height="16" rx="3" fill="${c}" ${st}/><path d="M-7 4a7 7 0 0 1 14 0z" fill="#fff"/><rect x="3" y="-3.2" width="11" height="2.6" rx="1" fill="#fff"/><path d="M-9 -5.5h18" stroke="#fff" stroke-width="1" stroke-dasharray="2 2" opacity=".6"/>`;
  case'aabat':return `<circle r="10" fill="${c}" ${st}/><path d="M-4 4L-8 -8M0 4L0 -10M4 4L8 -8" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle r="2.4" cy="4" fill="#fff"/>`;
  case'destroyer':case'frigate':return `<path d="M-12 -3.2L6 -3.2L12.5 0L6 3.2L-12 3.2Z" fill="${c}" ${st}/><rect x="-3" y="-1.8" width="5" height="3.6" rx=".8" fill="#fff"/><circle cx="-8" cy="0" r="1.9" fill="#fff"/><circle cx="6" cy="0" r="1.6" fill="#fff"/><path d="M-12 0h-5" stroke="#fff" stroke-width="1" opacity=".5"/>`;
  case'carrier':return `<path d="M-13 -5L9 -5L13 -2.4V2.4L9 5L-13 5Z" fill="${c}" ${st}/><path d="M-11 0h20" stroke="#fff" stroke-width="1" stroke-dasharray="3 2.4"/><rect x="1" y="-5.4" width="5" height="3.2" fill="#fff"/><path d="M-9 -2.6l3 2.6-3 2.6" fill="none" stroke="#fff" stroke-width=".9"/>`;
  case'submarine':return `<ellipse cx="0" cy="0" rx="12" ry="3.1" fill="${c}" ${st}/><rect x="-2" y="-4.6" width="5" height="3.6" rx="1" fill="#fff"/><path d="M-12 0l-3 -2.4v4.8z" fill="${c}" ${st}/>`;
  case'fighter':return `<g class="mm-air-formation">${[[-7,0],[7,0],[0,7]].map(([x,y])=>planeFigure(x,y,c)).join('')}</g>`;
  case'bomber':return `<g class="mm-air-formation">${[[-5,0],[5,0]].map(([x,y])=>planeFigure(x,y,c)).join('')}</g>`;
 }return''}
const MAX_CLUSTER_LEGIONS=8;
function canJoinCluster(group){return Array.isArray(group)&&group.length<MAX_CLUSTER_LEGIONS;}
function clusterSprite(group){
 if(!group||group.length<=1)return sprite(group&&group[0]?group[0].sub:'inf',group&&group[0]?group[0].own:ME);
 const slots=[[-15,-10],[15,-10],[-15,10],[15,10],[-30,0],[30,0],[-30,-18],[30,18]];
 return group.slice(0,MAX_CLUSTER_LEGIONS).map((u,i)=>{const p=slots[i]||[0,0];return `<g class="mm-legion-unit" transform="translate(${p[0]} ${p[1]}) scale(.48)">${sprite(u.sub,u.own)}</g>`}).join('');
}

const NS='http://www.w3.org/2000/svg';
let L={g:null,paths:null,els:{},fx:null,rng:null,bases:null,pvo:null,pvosig:''};
function ensureLayer(svg){
 if(L.g&&L.g.isConnected&&L.g.parentNode===svg){if(svg.lastChild!==L.g&&MM.t-(L.last||0)>2){L.last=MM.t;svg.appendChild(L.g)}return}
 const g=document.createElementNS(NS,'g');g.id='milmap';g.setAttribute('pointer-events','none');g.setAttribute('transform',`scale(${scaleX} ${scaleY})`);
 g.innerHTML='<g id="mm-pvo"></g><g id="mm-bases"></g><g id="mm-range"></g><g id="mm-paths"></g><g id="mm-units"></g><g id="mm-fx"></g>';
 svg.appendChild(g);L={g,units:g.querySelector('#mm-units'),paths:g.querySelector('#mm-paths'),fx:g.querySelector('#mm-fx'),rng:g.querySelector('#mm-range'),bases:g.querySelector('#mm-bases'),pvo:g.querySelector('#mm-pvo'),pvosig:'',els:{}}}
function shotSvg(f,a,z){
 const lp=p=>[f.x+(f.tx-f.x)*p,f.y+(f.ty-f.y)*p],dx=f.tx-f.x,dy=f.ty-f.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len,n2=v=>v.toFixed(2);
 const col=f.mine?'#ffe27a':'#ff9a8a',ln=(p0,p1,w,c,o,extra)=>{const A=lp(p0),B=lp(p1);return `<line x1="${n2(A[0])}" y1="${n2(A[1])}" x2="${n2(B[0])}" y2="${n2(B[1])}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity="${o}" vector-effect="non-scaling-stroke" ${extra||''}/>`};
 const dot=(P,r,c)=>`<circle cx="${n2(P[0])}" cy="${n2(P[1])}" r="${n2(r)}" fill="${c}"/>`;
 switch(f.sub){
  case'inf':case'fighter':case'aabat':{let o='';const k=f.sub==='inf'?2:f.sub==='aabat'?4:3;
   for(let i=0;i<k;i++){const off=(i-(k-1)/2)*z*1.5,p1=clampN(a+i*.09,0,1),p0=clampN(p1-.32,0,1);const A=lp(p0),B=lp(p1);
    o+=`<line x1="${n2(A[0]+nx*off)}" y1="${n2(A[1]+ny*off)}" x2="${n2(B[0]+nx*off)}" y2="${n2(B[1]+ny*off)}" stroke="${col}" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`}
   return o}
  case'tank':{const H=lp(a);return ln(clampN(a-.3,0,1),a,1.8,'#ffd9a0',.8)+dot(H,z*1.8,'#fff3b0')}
  case'destroyer':case'frigate':case'carrier':case'fort':{
   const pt=p=>{const h=Math.sin(Math.PI*p)*len*.12,q=lp(p);return[q[0]+nx*h,q[1]+ny*h]};
   const P=[a-.18,a-.12,a-.06,a].map(p=>pt(clampN(p,0,1)));
   return `<polyline points="${P.map(q=>n2(q[0])+','+n2(q[1])).join(' ')}" fill="none" stroke="#ffd27a" stroke-width="1.6" stroke-dasharray="2 2" opacity=".85" vector-effect="non-scaling-stroke"/>`+dot(P[3],z*2,'#fff3b0')}
  case'submarine':return ln(0,a,1.6,'#cfe8ff',.65,'stroke-dasharray="2 2"')+dot(lp(a),z*1.8,'#9fd0ff');
  case'bomber':{const T=[f.tx,f.ty],r=z*(7*(1-a)+1.6);return `<circle cx="${n2(T[0])}" cy="${n2(T[1])}" r="${n2(r*1.6)}" fill="none" stroke="#fff" stroke-width="1" opacity="${n2(.5*a)}" vector-effect="non-scaling-stroke"/>`+dot(T,r,'#1c1f26')}
 }return''}
function paint(){
 const svg=MM.svg;if(!svg||!svg.isConnected)return;ensureLayer(svg);
 const r=svg.getBoundingClientRect();if(!r.width)return;const vb=svg.viewBox.baseVal,up=vb.width/r.width/scaleX,zoom=Math.max(1,GW/(vb.width/scaleX)),zoomAlpha=clampN((zoom-1.04)/.58,0,1);MM.vis={x:vb.x/scaleX,y:vb.y/scaleY,w:vb.width/scaleX,h:vb.height/scaleY};
 /* Статические маркеры ПВО стран мира: один–три на страну, не участвуют в физике подразделений. */
 const pvos=MM.pvoMarkers||[];const pSig=pvos.length+'|'+(MM.pvoSig||'')+'|'+up.toFixed(2);if(L.pvosig!==pSig){L.pvosig=pSig;const k=up*9/10;L.pvo.innerHTML=pvos.map(p=>`<g transform="translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${k.toFixed(4)})" opacity="${(.92*zoomAlpha).toFixed(2)}" pointer-events="none"><path d="M0 -8L7 -5V1Q6 6 0 9Q-6 6-7 1V-5Z" fill="#172d3d" stroke="#b8e1ff" stroke-width="1.4"/><path d="M-3 0H3M0 -3V3" stroke="#b8e1ff" stroke-width="1.5"/><title>ПВО: ${String(p.name||'').replace(/[&<>"]/g,'')}</title></g>`).join('')}
 /* базы */
 const sig=MM.bases.map(b=>b.id).join(',')+'|'+up.toFixed(3)+'|'+zoomAlpha.toFixed(2);
 if(L.bsig!==sig){L.bsig=sig;const k=up*13/10;L.bases.innerHTML=MM.bases.map(b=>{const c=(b.own&&b.own!==ME)?'#ff8a8a':'#f5d889';return `<g transform="translate(${b.x} ${b.y}) scale(${k})" opacity="${zoomAlpha.toFixed(2)}"><path d="M0 -9L8 6H-8Z" fill="#12233a" stroke="${c}" stroke-width="1.4"/><path d="M0 -3v6M-3 1h6" stroke="${c}" stroke-width="1.2"/></g>`}).join('')}
 /* юниты */
 const seen={};
 /* масштаб значков зависит от зума: на общем виде мелкие, при приближении крупнее */
 const zf=clampN(.72+.20*Math.log2(zoom),.72,1.35);MM.zf=zf;
 /* группировка: части, слипающиеся на экране, сворачиваются в один значок со счётчиком */
 const all=visibleArmyUnits(),lead={},cl={};
 const thr=26*zf;
 /* Не кластеризуем и не сортируем войска за пределами видимой части карты. */
 const margin=48*up,V0=MM.vis;
 const order=all.filter(u=>u.x>=V0.x-margin&&u.x<=V0.x+V0.w+margin&&u.y>=V0.y-margin&&u.y<=V0.y+V0.h+margin)
  .slice().sort((a,b)=>(b.id===MM.sel)-(a.id===MM.sel)||(a.own===ME?0:1)-(b.own===ME?0:1));
 all.forEach(u=>{seen[u.id]=1;if(u.x<V0.x-margin||u.x>V0.x+V0.w+margin||u.y<V0.y-margin||u.y>V0.y+V0.h+margin){u.hid=true;const old=L.els[u.id];if(old)old.g.setAttribute('display','none')}});
 const buckets=new Map();
 order.forEach(u=>{const ux=u.x/up,uy=u.y/up,bx=Math.floor(ux/thr),by=Math.floor(uy/thr),side=u.own===ME?'m':'e:'+String(u.own);let g=null;
  for(let dy=-1;dy<=1&&!g;dy++)for(let dx=-1;dx<=1&&!g;dx++){
   const a=buckets.get(side+':'+(bx+dx)+':'+(by+dy));if(!a)continue;
   for(const l of a)if(canJoinCluster(cl[l.id])&&Math.hypot(l.x/up-ux,l.y/up-uy)<thr){g=l;break}
  }
  if(g){lead[u.id]=g.id;cl[g.id].push(u)}
  else{lead[u.id]=u.id;cl[u.id]=[u];const key=side+':'+bx+':'+by,a=buckets.get(key)||[];a.push(u);buckets.set(key,a)}
 });
 MM.clusters=cl;MM.leadOf=lead;
 order.forEach(u=>{const isLead=lead[u.id]===u.id,grp=cl[lead[u.id]]||[u];
  const V=MM.vis,margin=24*up,visible=u.x>=V.x-margin&&u.x<=V.x+V.w+margin&&u.y>=V.y-margin&&u.y<=V.y+V.h+margin;
  if(!visible){const old=L.els[u.id];if(old)old.g.setAttribute('display','none');u.hid=true;return}
  const S=SPEC[u.sub];let e=L.els[u.id];
  if(!e){const g=document.createElementNS(NS,'g');g.innerHTML=`<title class="mm-title"></title><circle class="mm-ring" r="0" fill="none" stroke="#ffd76a" stroke-width="2"/><g class="mm-spr">${sprite(u.sub,u.own)}</g><g class="mm-bar"><rect x="-11" y="0" width="22" height="3.2" rx="1.2" fill="#000a"/><rect class="mm-hp" x="-11" y="0" width="22" height="3.2" rx="1.2" fill="#4ad66d"/></g><circle class="mm-cap" r="0" fill="none" stroke="#fff" stroke-width="2.2" stroke-dasharray="0 100"/><g class="mm-cnt" display="none"><circle cx="11" cy="-10" r="6.5" fill="#f5d889" stroke="#12233a" stroke-width="1"/><text class="mm-cn" x="11" y="-7" text-anchor="middle" font-size="9" font-weight="700" fill="#12233a"></text></g>`;L.units.appendChild(g);e=L.els[u.id]={g,spr:g.querySelector('.mm-spr'),hp:g.querySelector('.mm-hp'),bar:g.querySelector('.mm-bar'),ring:g.querySelector('.mm-ring'),cap:g.querySelector('.mm-cap'),cnt:g.querySelector('.mm-cnt'),cn:g.querySelector('.mm-cn')}}
  const groupSignature=grp.map(x=>x.id+':'+x.sub+':'+x.own).join('|');
  if(e.spr._groupSignature!==groupSignature){e.spr.innerHTML=clusterSprite(grp);e.spr._groupSignature=groupSignature}
  const title=e.g.querySelector('.mm-title');
  if(title)title.textContent=grp.map(x=>x.legionName||x.name||SPEC[x.sub].name).join(' / ');
  const showAtZoom=true; // Свои и вражеские формирования остаются видимыми на любом уровне масштаба.
  e.g.setAttribute('display',isLead&&showAtZoom?'':'none');u.hid=!(isLead&&showAtZoom);
  if(isLead&&grp.length>1){e.cnt.setAttribute('display','');e.cn.textContent=grp.length}else e.cnt.setAttribute('display','none');
  if(!isLead)return;
  const k=up*S.px/24*zf;
  const fighting=MM.t-(u.fight||-99)<.25&&S.kind!=='air',airFight=S.kind==='air'&&MM.t-(u.fight||-99)<.6,jx=fighting?Math.sin(MM.t*55+u.x)*.55*up:airFight?Math.sin(MM.t*9+u.y)*1.1*up:0,jy=fighting?Math.cos(MM.t*47+u.y)*.55*up:airFight?Math.cos(MM.t*8+u.x)*1.1*up:0;
  e.g.setAttribute('transform',`translate(${(u.x+jx).toFixed(2)} ${(u.y+jy).toFixed(2)}) scale(${k.toFixed(4)})`);
  e.spr.setAttribute('opacity',MM.t-(u.hurt||-99)<.12?'.5':'1');
  const kind=S.kind;
  if(kind==='land'){e.spr.setAttribute('transform','')}
  else{const deg=u.ang*180/Math.PI;e.spr.setAttribute('transform',`rotate(${deg.toFixed(1)})`+(airFight?` scale(1 ${Math.cos(MM.t*12+u.x).toFixed(2)})`:''))}
  e.bar.setAttribute('transform',`translate(0 ${kind==='land'?12:kind==='sea'?9:10})`);
  e.hp.setAttribute('width',(22*clampN(u.hp,0,100)/100).toFixed(1));e.hp.setAttribute('fill',u.hp>60?'#4ad66d':u.hp>30?'#f0c040':'#e0443e');
  const sel=MM.sel===u.id;e.ring.setAttribute('r',sel?(S.px*.62*zf).toFixed(1):'0');
  if(u.cap>0&&u.capId){e.cap.setAttribute('r','17');e.cap.setAttribute('stroke-dasharray',(Math.min(1,u.cap/7)*106.8).toFixed(1)+' 200')}else e.cap.setAttribute('r','0')});
 Object.keys(L.els).forEach(id=>{if(!seen[id]){L.els[id].g.remove();delete L.els[id]}});
 /* маршрут и радиус выбранного */
 const u=byId(MM.sel);let pd='',rg='';
 if(u&&u.own===ME){
  if(u.path.length){const route=`<path d="M${u.x} ${u.y}${u.path.map(p=>'L'+p[0]+' '+p[1]).join('')}" fill="none" stroke="#ffd76a" stroke-width="1.6" stroke-dasharray="4 3" vector-effect="non-scaling-stroke" opacity=".9"/>`;pd=route+(!u.autoRoute&&!u.autoTgt?`<circle cx="${u.path[u.path.length-1][0]}" cy="${u.path[u.path.length-1][1]}" r="${(up*5).toFixed(2)}" fill="#ffd76a" opacity=".85"/>`:'')}
  if(kindOf(u)==='air'){const b=u.base||nearestBase(u);if(b)rg=`<circle cx="${b.x}" cy="${b.y}" r="${SPEC[u.sub].range/2}" fill="#ffd76a10" stroke="#ffd76a" stroke-width="1" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/>`}}
 if(pd!==L.pds){L.pds=pd;L.paths.innerHTML=pd}if(rg!==L.rgs){L.rgs=rg;L.rng.innerHTML=rg}
 /* эффекты */
 const z=up*zf,m30=30*up,V=MM.vis,inV=(x,y)=>x>V.x-m30&&x<V.x+V.w+m30&&y>V.y-m30&&y<V.y+V.h+m30;
 let fxHtml=MM.fx.map(f=>{const a=(MM.t-f.t0)/f.life;
  if(f.kind==='shot'){if(!inV(f.x,f.y)&&!inV(f.tx,f.ty))return'';return shotSvg(f,clampN(a,0,1),z)}
  if(a<0)return'';
  if(!inV(f.x,f.y))return'';
  if(f.kind==='trail')return `<circle cx="${f.x.toFixed(2)}" cy="${f.y.toFixed(2)}" r="${(z*(1.1+a*2.4)).toFixed(2)}" fill="#fff" opacity="${(.5*(1-a)).toFixed(2)}"/>`;
  if(f.kind==='wake'){const rr=z*(1.6+a*4.2)*f.s;return `<circle cx="${f.x.toFixed(2)}" cy="${f.y.toFixed(2)}" r="${rr.toFixed(2)}" fill="none" stroke="#dff1ff" stroke-width="1.3" opacity="${(.55*(1-a)).toFixed(2)}" vector-effect="non-scaling-stroke"/><circle cx="${f.x.toFixed(2)}" cy="${f.y.toFixed(2)}" r="${(z*1.3*f.s).toFixed(2)}" fill="#e8f6ff" opacity="${(.35*(1-a)).toFixed(2)}"/>`}
  if(f.kind==='dust')return `<circle cx="${f.x.toFixed(2)}" cy="${(f.y-a*z*3).toFixed(2)}" r="${(z*(1.4+a*3.6)*f.s).toFixed(2)}" fill="#b89d72" opacity="${(.42*(1-a)).toFixed(2)}"/>`;
  if(f.kind==='splash'){let o=`<circle cx="${f.x.toFixed(2)}" cy="${f.y.toFixed(2)}" r="${(z*(2+a*9)*f.s).toFixed(2)}" fill="none" stroke="#e9f7ff" stroke-width="1.6" opacity="${(.9*(1-a)).toFixed(2)}" vector-effect="non-scaling-stroke"/>`;
   for(let i=0;i<5;i++){const an=i*1.26+1,h=Math.sin(Math.PI*Math.min(1,a*1.3)),rr=z*(2+a*7)*f.s;o+=`<circle cx="${(f.x+Math.cos(an)*rr*.7).toFixed(2)}" cy="${(f.y+Math.sin(an)*rr*.7-h*z*6*f.s).toFixed(2)}" r="${(z*.9).toFixed(2)}" fill="#fff" opacity="${(1-a).toFixed(2)}"/>`}
   return o}
  if(f.kind==='fire'){const fl=.7+.3*Math.sin(MM.t*30+f.x);return `<circle cx="${f.x.toFixed(2)}" cy="${(f.y-a*z*4).toFixed(2)}" r="${(z*(2.2-a)*fl).toFixed(2)}" fill="#ff7a1a" opacity="${(.85*(1-a)).toFixed(2)}"/><circle cx="${f.x.toFixed(2)}" cy="${(f.y-a*z*4).toFixed(2)}" r="${(z*1.1*fl).toFixed(2)}" fill="#ffe27a" opacity="${(1-a).toFixed(2)}"/>`}
  if(f.kind==='ghost'){const S=SPEC[f.sub],k=up*S.px/24*zf,sp=sprite(f.sub,f.own),X=f.x,Y=f.y;
   if(f.dk==='sink'){const deg=f.ang*180/Math.PI+a*32,op=Math.max(0,1-a*a),sc=k*(1-.3*a);
    return `<circle cx="${X}" cy="${Y}" r="${(z*(5+a*12)).toFixed(2)}" fill="#071018" opacity="${(.5*Math.min(1,a*3)*(1-a*.4)).toFixed(2)}"/><g transform="translate(${X.toFixed(2)} ${Y.toFixed(2)}) scale(${sc.toFixed(4)})"><g transform="rotate(${deg.toFixed(1)})" opacity="${op.toFixed(2)}">${sp}</g></g>`+(a<.55?`<circle cx="${(X+Math.sin(MM.t*20)*z).toFixed(2)}" cy="${(Y-a*z*6).toFixed(2)}" r="${(z*2.4*(1-a)).toFixed(2)}" fill="#ff8a1f" opacity=".8"/>`:'')+`<circle cx="${(X+z*3).toFixed(2)}" cy="${(Y-z*4*a).toFixed(2)}" r="${(z*1.2).toFixed(2)}" fill="#fff" opacity="${(.5*(1-a)).toFixed(2)}"/>`}
   if(f.dk==='crash'){const px=X+Math.cos(f.ang)*a*14,py=Y+Math.sin(f.ang)*a*14+a*a*6,deg=f.ang*180/Math.PI+a*640,sc=k*(1-.55*a);let tr='';
    for(let i=1;i<=5;i++){const b=Math.max(0,a-i*.06);tr+=`<circle cx="${(X+Math.cos(f.ang)*b*14).toFixed(2)}" cy="${(Y+Math.sin(f.ang)*b*14+b*b*6).toFixed(2)}" r="${(z*(1.6+i*.5)).toFixed(2)}" fill="${i<3?'#ff9a2e':'#2b2f36'}" opacity="${(.7-i*.1).toFixed(2)}"/>`}
    return tr+`<g transform="translate(${px.toFixed(2)} ${py.toFixed(2)}) scale(${sc.toFixed(4)})"><g transform="rotate(${deg.toFixed(1)})">${sp}</g></g>`}
   return `<g transform="translate(${X.toFixed(2)} ${Y.toFixed(2)}) scale(${k.toFixed(4)})" opacity="${(.55*(1-a)).toFixed(2)}" style="filter:grayscale(1) brightness(.6)">${sp}</g><circle cx="${X.toFixed(2)}" cy="${(Y-a*z*5).toFixed(2)}" r="${(z*(2+a*3)).toFixed(2)}" fill="#2b2f36" opacity="${(.5*(1-a)).toFixed(2)}"/>`}
  if(f.kind==='flash')return `<circle cx="${f.x}" cy="${f.y}" r="${(z*(2.5+a*4)).toFixed(2)}" fill="#fff3b0" opacity="${(1-a).toFixed(2)}"/>`;
  if(f.kind==='smoke'){const cy=f.y-a*z*11*f.s,r=z*(3+a*8)*f.s;return `<circle cx="${f.x}" cy="${cy.toFixed(2)}" r="${r.toFixed(2)}" fill="#2b2f36" opacity="${(.5*(1-a)).toFixed(2)}"/><circle cx="${(f.x+z*2).toFixed(2)}" cy="${(cy-z*3).toFixed(2)}" r="${(r*.7).toFixed(2)}" fill="#454b55" opacity="${(.4*(1-a)).toFixed(2)}"/>`}
  const s=up*((f.kind==='boom'||f.kind==='hit')?zf:1)*(f.kind==='boom'?18:f.kind==='hit'?8:f.kind==='ping'?16:14)*f.s;
  if(f.kind==='boom')return `<circle cx="${f.x}" cy="${f.y}" r="${(s*(.6+a*1.8)).toFixed(2)}" fill="none" stroke="#fff" stroke-width="1.4" opacity="${(.6*(1-a)).toFixed(2)}" vector-effect="non-scaling-stroke"/><circle cx="${f.x}" cy="${f.y}" r="${(s*(.3+a)).toFixed(2)}" fill="#ff9d2e" opacity="${(.85*(1-a)).toFixed(2)}"/><circle cx="${f.x}" cy="${f.y}" r="${(s*(.15+a*.5)).toFixed(2)}" fill="#fff3b0" opacity="${(1-a).toFixed(2)}"/>`;
  if(f.kind==='ping')return `<circle cx="${f.x}" cy="${f.y}" r="${(s*(.2+a)).toFixed(2)}" fill="none" stroke="#ffd76a" stroke-width="1.6" opacity="${(1-a).toFixed(2)}" vector-effect="non-scaling-stroke"/>`;
  if(f.kind==='flag')return `<circle cx="${f.x}" cy="${f.y}" r="${(s*(.3+a)).toFixed(2)}" fill="none" stroke="#fff" stroke-width="2" opacity="${(1-a).toFixed(2)}" vector-effect="non-scaling-stroke"/>`;
  return `<circle cx="${f.x}" cy="${f.y}" r="${(s*(.3+a*.6)).toFixed(2)}" fill="#ffe27a" opacity="${(.9*(1-a)).toFixed(2)}"/>`}).join('');
 /* солдаты в бою и окопы: перебежки вокруг армии, траншея у окопавшихся */
 let extra='';
 MM.units.forEach(u=>{const S=SPEC[u.sub];if(S.kind!=='land'||u.hid||!inV(u.x,u.y))return;
  const R=z*(S.px/24)*12;
  if(u.dug&&!S.static)extra+=`<ellipse cx="${u.x.toFixed(2)}" cy="${(u.y+R*.55).toFixed(2)}" rx="${(R*1.1).toFixed(2)}" ry="${(R*.38).toFixed(2)}" fill="none" stroke="#7a6038" stroke-width="2" stroke-dasharray="4 2" opacity=".85" vector-effect="non-scaling-stroke"/>`;
  /* Декоративные вращающиеся точки и жёлтые кольца убраны: визуальные эффекты не изображают отдельные боевые единицы. */});
 fxHtml+=extra;if(fxHtml!==L.fxs){L.fxs=fxHtml;L.fx.innerHTML=fxHtml}
}

/* ---------- панель управления ---------- */
function hud(){
 const box=env&&env.WMAP&&env.WMAP.box;if(!box)return null;
 let f=box.querySelector('.mm-fab');
 if(!f){f=document.createElement('button');f.className='mm-fab';f.textContent='🪖 Войска';f.setAttribute('onclick','H.mmToggle()');
  ['pointerdown','pointerup','click','touchstart'].forEach(t=>f.addEventListener(t,ev=>ev.stopPropagation()));box.appendChild(f)}
 let af=box.querySelector('.mm-ars-fab');
 if(!af){af=document.createElement('button');af.className='mm-fab mm-ars-fab';af.textContent='💣 Арсенал';af.setAttribute('onclick','H.mmArsenal()');
  ['pointerdown','pointerup','click','touchstart'].forEach(t=>af.addEventListener(t,ev=>ev.stopPropagation()));box.appendChild(af)}
 let p=document.getElementById('mm-panel');
 if(!p){p=document.createElement('div');p.id='mm-panel';p.className='mm-panel';p.hidden=true;
  ['pointerdown','pointerup','click','touchstart','wheel'].forEach(t=>p.addEventListener(t,ev=>ev.stopPropagation()));document.body.appendChild(p)}
 let tc=box.querySelector('.mm-time-controls');
 if(!tc){tc=document.createElement('div');tc.className='mm-time-controls';tc.innerHTML='<button type="button" data-mm-time="pause" aria-label="Пауза">Ⅱ</button><button type="button" data-mm-time="play" aria-label="Старт">▶</button><span class="mm-clock"></span>';tc.addEventListener('pointerdown',ev=>ev.stopPropagation());tc.addEventListener('click',ev=>{ev.stopPropagation();const a=ev.target.closest('[data-mm-time]');if(!a)return;const fn=a.dataset.mmTime==='pause'?'pause':'play';if(env&&typeof env[fn]==='function')env[fn]();MM.speed=a.dataset.mmTime==='pause'?0:1;MM.dirty=true;paintHud(true)});box.appendChild(tc)}
 return{p,fab:f}}
const bar=(v,m,c)=>`<span class="mm-b"><i style="width:${clampN(v/m*100,0,100)}%;background:${c}"></i></span>`;
const MISS={idle:'на месте',move:'в движении',patrol:'патрулирует',bomb:'идёт на цель',rtb:'возвращается'};
const MM_MON=['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
function paintClock(){try{const st=env&&env.S&&env.S();if(!st)return;document.querySelectorAll('.mm-clock').forEach(el=>{const mi=(+st.month||0)%12,tot=((+st.year||1)-1)*12+(+st.month||0);el.textContent=`${st.year||1} г · ${MM_MON[mi]} · ${tot} мес`})}catch(e){}}
if(typeof document!=='undefined')setInterval(()=>{if(!document.hidden)paintClock()},700);
function paintHud(force){if(force)paintClock();
 const h=hud();if(!h)return;const p=h.p,fab=h.fab;
 const mine=MM.units.filter(u=>u.own===ME);
 if(!MM.open){fab.textContent='🪖 Войска · '+mine.length;p.hidden=true;return}
 const foeUnits=visibleArmyUnits().filter(u=>u.own!==ME),foes=foeUnits.length;
 const u=byId(MM.sel),inspected=byId(MM.inspect);
 const forceKey=foeUnits.map(x=>x.own+':'+x.sub+':'+Math.round(x.hp/10)).join(',');
 const sig=[MM.open,MM.sel,MM.inspect,MM.mode,MM.speed,mine.map(x=>x.id+Math.round(x.hp/5)+x.mission+(x.fuel?Math.round(x.fuel/8):0)).join(),foes,forceKey,MM.log.join('|'),MM.depOpen?Math.floor(env.S().money/50):env.S().money].join('~');
 if(!force&&sig===MM.hsig)return;MM.hsig=sig;
 fab.textContent='🪖 Войска · '+mine.length+(foes?' · враг '+foes:'');
 p.hidden=!MM.open;if(!MM.open)return;
 const chips=mine.map(x=>`<button class="mm-chip${x.id===MM.sel?' on':''}" title="${x.legionName||x.name}" onclick="H.mmSel('${x.id}')">${SPEC[x.sub].icon}<small>${x.legionNo||1} · ${Math.round(x.hp)}%</small></button>`).join('');
 let card=MM.mode==='placeAA'?'<p class="mm-hint">🛡️ Режим размещения ПВО: нажмите на любую сушу, чтобы установить батарею за 500 млн.</p>':'<p class="mm-hint">Нажмите на свою часть на карте (или значок ниже), затем нажмите точку на карте — отряд пойдёт туда сам.</p>';
 if(inspected&&inspected.own!==ME&&!u){const S=SPEC[inspected.sub],stats=worldStatsFor(inspected.own);card=`<div class="mm-card mm-enemy-card"><b>🔎 ${S.icon} ${inspected.legionName||inspected.name||S.name}</b><small>${inspected.country||inspected.own} · ${S.kind==='land'?'суша':S.kind==='sea'?'море':'воздух'} · ${MISS[inspected.mission]||'на позиции'}</small><div>Состояние ${bar(inspected.hp,100,'#e0443e')}</div>${stats?`<small>Сила государства: <b>${Math.round(stats.power)}</b> · людской резерв: <b>${Math.round(stats.manpower)}</b> · ПВО: <b>${stats.aa.toFixed(1)}</b> · мораль ${Math.round(stats.morale)}% · истощение ${Math.round(stats.exhaustion)}%</small><small>Население ${stats.population.toFixed(1)} млн · ВВП ${Math.round(stats.gdp)} · казна ${Math.round(stats.treasury)} · долг ${Math.round(stats.debt)} · стабильность ${Math.round(stats.stability)}%</small><small>На карте: <b>${stats.activeUnits}</b> действующих частей · резервных маркеров ${stats.garrisonMarkers} · пехота ${stats.infantry} · танки ${stats.tanks} · авиация ${stats.aircraft} · флот ${stats.navy} · ПВО-батареи ${stats.antiAir}</small>`:''}<small>Это подразделение противника. Его приказы доступны только ИИ.</small></div>`}
 if(u&&u.own===ME){const S=SPEC[u.sub],air=S.kind==='air';
  card=`<div class="mm-card"><b>${S.icon} ${u.legionName||u.name}</b><small>${u.name||S.name}</small><small>${MISS[u.mission]||''} · ${S.kind==='land'?'суша':S.kind==='sea'?'море':'воздух'}</small>
  <div>Состояние ${bar(u.hp,100,'#4ad66d')}</div>${air?`<div>Топливо ${bar(u.fuel,S.range,'#5aa9ff')} <small>радиус ${Math.round(S.range/2)}</small></div>`:''}
  <div class="mm-row"><button onclick="H.mmStop()">⛔ Стоп</button><button onclick="H.mmRtb()">🏠 На базу</button>${u.sub==='bomber'?`<button class="${MM.mode==='bomb'?'on':''}" onclick="H.mmMode('bomb')">💣 Бомбить</button>`:''}${S.kind==='sea'?`<button class="${MM.mode==='blockade'?'on':''}" onclick="H.mmMode('blockade')">⚓ Блокада</button>`:''}${S.kind==='air'?`<button class="${MM.mode==='support'?'on':''}" onclick="H.mmMode('support')">🤝 Поддержка</button>`:''}<button onclick="H.mmSel(null)">✕</button></div></div>`}
 const dep=['inf','tank','aabat','destroyer','frigate','carrier','submarine','fighter','bomber'].map(k=>`<button onclick="H.mmDeploy('${k}')" ${SPEC[k].cost?'':'hidden'}>${SPEC[k].icon} ${SPEC[k].name}<small>${SPEC[k].cost.money} 💰${SPEC[k].cost.army?' · '+SPEC[k].cost.army+' чел.':''}</small></button>`).join('');
 const st=env.S(),prod=(st.militaryUnits||[]).filter(x=>!x.onMap&&SPEC[x.type]).map(x=>`<button onclick="H.mmDeployProd('${x.id}')">${x.icon} ${x.name} → на карту</button>`).join('');
 const sc0=p.scrollTop;p.innerHTML=`<div class="mm-top"><span>Скорость</span>${[0,1,2,4].map(s=>`<button class="${MM.speed===s?'on':''}" onclick="H.mmSpeed(${s})">${s?s+'×':'⏸'}</button>`).join('')}<button onclick="H.mmToggle()">✕</button></div>
 <div class="mm-chips">${chips||'<small>Нет частей</small>'}</div>${card}
 ${foes?'<div class="mm-card"><b>Силы противника на карте · '+foes+'</b>'+Array.from(foeUnits.reduce((a,x)=>{const k=String(x.country||x.own)+'|'+x.sub;a.set(k,(a.get(k)||0)+1);return a},new Map()).entries()).map(([k,n])=>{const q=k.split('|');return '<div class="mm-enemy-row">'+(SPEC[q[1]]?SPEC[q[1]].icon:'⚔️')+' '+q[0]+' — '+(SPEC[q[1]]?SPEC[q[1]].name:q[1])+': <b>'+n+'</b></div>'}).join('')+'</div>':''}
 <details id="mm-dep"${MM.depOpen?' open':''} ontoggle="MilMap.depToggle(this.open)"><summary>➕ Сформировать часть</summary><div class="mm-dep">${dep}${prod?'<hr>'+prod:''}</div></details>
 <div class="mm-log">${MM.log.map(x=>'<div>'+x+'</div>').join('')}</div>`;p.scrollTop=sc0}

/* ---------- сохранение ---------- */
function snapshot(){return{v:1,fleetGiven:true,seq:MM.seq,speed:MM.speed,bases:MM.bases,worldWarSpawned:MM.worldWarSpawned||{},worldWarRecruitAt:MM.worldWarRecruitAt||{},units:MM.units.map(u=>({...u,base:u.base?(u.base.id?u.base.id:{...u.base}):null}))}}
function restore(o){
 MM.seq=o.seq||1;MM.speed=o.speed==null?1:o.speed;MM.bases=o.bases||[];MM.worldWarSpawned=o.worldWarSpawned&&typeof o.worldWarSpawned==='object'?o.worldWarSpawned:{};MM.worldWarRecruitAt=o.worldWarRecruitAt&&typeof o.worldWarRecruitAt==='object'?o.worldWarRecruitAt:{}
 MM.units=(o.units||[]).filter(u=>SPEC[u.sub]).map(u=>{let b=null;if(SPEC[u.sub].kind==='air'){b=typeof u.base==='string'?(MM.bases.find(x=>x.id===u.base)||MM.bases[0]||null):(u.base&&typeof u.base==='object'?u.base:(MM.bases[0]||null))}const legacyAuto=!!u.autoTgt;return normalizeLegion({...u,base:b,path:u.path||[],autoRoute:!!(u.autoRoute||legacyAuto),autoTgt:u.autoTgt||null})})}
function persist(){if(!env||!MM.dirty)return;MM.dirty=false;try{const st=env.S();st.milmap=snapshot();env.save()}catch(e){}}

function repairRestoredPlacements(){
 const player=String(env&&env.playerCountry?env.playerCountry():'');
 let home=MM.bases.find(b=>b&&b.id==='home')||null,validHome=false,anchor=null;
 try{anchor=toSim(env&&env.homeAnchor&&env.homeAnchor())}catch(e){}
 if(player&&anchor){
  const land=countryLandSpot(player,{x:anchor.x,y:anchor.y},64);
  if(land){
   const port=nearestSeaPoint(land[0],land[1],120);
   if(!home){home={id:'home',name:'Столица',own:ME};MM.bases.unshift(home)}
   Object.assign(home,{x:land[0],y:land[1],px:port?port[0]:null,py:port?port[1]:null,own:ME});
   validHome=true;
  }
 }
 if(!validHome){MM.bases=MM.bases.filter(b=>b&&b.id!=='home');home=null}
 if(home){MM.bases=MM.bases.filter(b=>b!==home);MM.bases.unshift(home)}
 const invalidSea=[],invalidLand=[];
 MM.units.forEach(u=>{
  const kind=kindOf(u);
  if(kind==='sea'){
   if(!isSeaPoint(u.x,u.y)){
    let port=nearestSeaPoint(u.x,u.y,120);
    if(!port&&home&&isSeaPoint(home.px,home.py))port=[home.px,home.py];
    if(port){u.x=port[0];u.y=port[1];u.path=[];u.tgt=null;u.mission='idle'}
    else invalidSea.push(u);
   }
   return;
  }
  if(kind!=='land')return;
  const ra=regionAtSim(u.x,u.y),owner=u.own===ME?player:u.own;
  const valid=!!(ra&&(ra.owner===owner||(env&&env.areHostile&&env.areHostile(u.own,ra.owner))));
  if(valid)return;
  const spot=countryLandSpot(owner,{x:u.x,y:u.y},64)||(u.own===ME&&home?[home.x,home.y]:null);
  if(spot){u.x=spot[0];u.y=spot[1];u.path=[];u.tgt=null;u.cap=0;u.capId=null;u.mission='idle'}
  else invalidLand.push(u);
 });
 if(invalidSea.length||invalidLand.length){
  const invalid=new Set([...invalidSea,...invalidLand]);
  MM.units=MM.units.filter(u=>!invalid.has(u));
  if(invalidSea.some(u=>u.own===ME))say('⚠️ Часть флота не восстановлена: в доступной области не найдено море.',true);
  if(invalidLand.some(u=>u.own===ME))say('⚠️ Часть армии не восстановлена: у страны не найдено принадлежащей ей территории.',true);
 }
 MM.units.filter(u=>kindOf(u)==='air'&&u.own===ME).forEach(u=>{if(home)u.base=home});
}
/* ---------- запуск ---------- */
let raf=0,last=0,lastPaint=0,lastHud=0,acc=0,simAcc=0,saveT=0,lastWorldSync=0;const IS_MOBILE=!!(root.navigator&&/Android|iPhone|iPad|Mobile/i.test(root.navigator.userAgent||''));
function frame(ts){
 if(!document.hidden)raf=requestAnimationFrame(frame);else{raf=0;return}
 const dt=Math.min(.12,(ts-last)/1000||0);last=ts;if(!MM.ready)return;
 if(ts-lastWorldSync>=4000){lastWorldSync=ts;try{refreshWorldMilitary()}catch(e){console.warn('MM world sync',e)}}
 const running=!(env&&typeof env.isRunning==='function')||env.isRunning();
 const warCount=(env&&typeof env.wars==='function'?env.wars().filter(w=>!w.won&&!w.dead&&!w.lost).length:0)+(env&&typeof env.worldWars==='function'?env.worldWars().length:0);
 /* Мирные гарнизоны скрыты и не участвуют в симуляции — считаем только активные части. */
 const forceLoad=MM.units.length+(MM.remoteUnits||[]).length;
 if(running){
  /* Адаптивная частота: обычная скорость в мирное время, снижение только при большом числе активных частей. */
  const tick=IS_MOBILE?(forceLoad>=240?1/12:forceLoad>=150?1/15:forceLoad>=90?1/20:1/30):1/45;simAcc=Math.min(.16,simAcc+dt);let loops=0;
  while(simAcc>=tick&&loops++<(IS_MOBILE?2:4)){let remain=tick*MM.speed;simAcc-=tick;while(remain>0){const sd=Math.min(.08,remain);step(sd);acc+=sd;remain-=sd;
    /* При больших армиях ИИ планирует реже, чтобы оставить процессор для движения и отрисовки карты. */
    const aiInterval=forceLoad>=240?7:forceLoad>=150?5.5:forceLoad>=90?4:(warCount>=10?4.5:warCount>=5?3:1.5);
    if(acc>=aiInterval){acc=0;try{autoCommand()}catch(e){console.warn('MM auto',e)}try{aiThink()}catch(e){console.warn('MM ai',e)}}
   }
  }
 }else simAcc=0;
 /* Частота SVG-отрисовки зависит от реальной нагрузки активных частей, не скрытых гарнизонов. */
 const baseFrame=IS_MOBILE?(warCount>=5?125:90):(warCount>=10?150:warCount>=5?110:83);
 const loadFrame=IS_MOBILE?(forceLoad>=240?220:forceLoad>=150?180:forceLoad>=90?140:baseFrame):(forceLoad>=240?145:forceLoad>=150?125:forceLoad>=90?105:baseFrame);
 const frameMs=running?Math.max(baseFrame,loadFrame):500;
 if(ts-lastPaint>=frameMs){lastPaint=ts;paint();if(ts-lastHud>500||MM.hsig===null){lastHud=ts;paintHud(false)}}
 saveT+=dt;if(saveT>4){saveT=0;persist()}
 if(MM.fx.length>(IS_MOBILE?36:150))MM.fx.splice(0,MM.fx.length-(IS_MOBILE?36:150));
}
function attach(){
 if(!MM.visBound){MM.visBound=true;document.addEventListener('visibilitychange',()=>{if(!document.hidden&&MM.ready&&!raf){last=performance.now();raf=requestAnimationFrame(frame)}})}
 const G=window.NG&&NG.__mm;if(!G)return;
 if(!G.WMAP.node||G.GEO.st!=='ready')return;
 if(MM.svg===G.WMAP.node&&MM.ready)return;
 env=G.env();MM.svg=G.WMAP.node;syncWorldScale();
 buildMask();
 const st=env.S();
 if(!MM.ready){
  const home=toSim(env.homeAnchor&&env.homeAnchor());
  MM.bases=[];if(home){const land=countryLandSpot(String(env.playerCountry?env.playerCountry():''),home,64);if(land){const port=nearestSeaPoint(land[0],land[1],120);MM.bases.push({id:'home',name:home.name,x:land[0],y:land[1],px:port?port[0]:null,py:port?port[1]:null,own:ME})}}
  MM.pvoMarkers=[];MM.pvoSig='';
  try{refreshWorldMilitary()}catch(e){console.warn('MM world garrisons',e)}
  if(st.milmap&&st.milmap.units&&st.milmap.units.length)restore(st.milmap);
  else{seedPlayer();MM.dirty=true}
  repairRestoredPlacements();
  /* Удаляем только устаревшие иностранные части из старых сохранений; игрока и текущих участников войн сохраняем. */
  const activeOwners=new Set((env.wars?env.wars():[]).filter(w=>!w.won&&!w.dead&&!w.lost).map(w=>w.n));
  MM.units=MM.units.filter(u=>u.own===ME||activeOwners.has(u.own));
  MM.units=MM.units.filter(u=>{if(SPEC[u.sub].kind!=='sea'||okCell('sea',cellOf(u.x,u.y)))return true;const q=snap('sea',u.x,u.y,80,true);if(q<0)return false;const c=cellPt(q);u.x=c[0];u.y=c[1];u.path=[];return true});   /* корабль, оказавшийся на суше, возвращается в воду */
  try{ensureFleet()}catch(e){console.warn('MM fleet',e)}
  MM.ready=true;
  /* Если война уже идёт до первого открытия карты, разворачиваем силы врага сразу,
     даже когда игровая пауза включена и обычный AI tick ещё не запускался. */
  try{(env.wars?env.wars():[]).filter(w=>w&&!w.won&&!w.dead&&!w.lost).forEach(w=>activateWarForces(w.n))}catch(e){console.warn('MM initial war deployment',e)}
  if(!raf){last=performance.now();raf=requestAnimationFrame(frame)}}
 L={g:null,els:{}};hud();paintHud(true)}

const API={
 toggle(){MM.open=!MM.open;paintHud(true)},
 sel(id){MM.sel=id||null;MM.inspect=null;MM.mode='move';paintHud(true)},
 stop(){const u=byId(MM.sel);if(u){orderStop(u);paintHud(true)}},
 rtb(){const u=byId(MM.sel);if(u){orderRtb(u);paintHud(true)}},
 mode(m){MM.mode=MM.mode===m?'move':m;if(MM.mode==='bomb')say('💣 Нажмите на карте цель бомбардировки',true);else if(MM.mode==='blockade')say('⚓ Выберите морскую точку у вражеского побережья',true);else if(MM.mode==='support')say('🤝 Выберите точку для воздушной поддержки',true);paintHud(true)},
 speed(s){MM.speed=s;MM.dirty=true;paintHud(true)},
 deploy(sub){if(sub==='aabat'){MM.mode='placeAA';say('🛡️ Выберите точку на суше для размещения батареи ПВО · 500 млн',true);paintHud(true);return}deploy(sub)},deployProd:deployProduced
};
const core={MM,SPEC,DM,ECOST,ePay,buyOrder,landInfChance,legionLabel,formationCount,normalizeLegion,getUnitById:byId,renderLegionSprite:sprite,renderClusterSprite:clusterSprite,canJoinCluster,countryLandSpot,seedPlayer,repairRestoredPlacements,nearestSeaPoint,isSeaPoint,seedWorldGarrisons,refreshWorldMilitary,visibleArmyUnits,seaPassages:SEA_PASSAGES,seaPassageCellPaths,carveSeaPassages,isWaterCell(i){buildMask();return Number.isInteger(i)&&i>=0&&i<CW*CH&&mask[i]===0},autoCommand,paint,fixSea,setMask,findPath,step,combat,mk,orderMove,orderStop,orderRtb,aiThink,activateWar:activateWarForces,aiPathAllowed,canAdvance:e=>!(e&&typeof e.isRunning==='function')||!!e.isRunning(),setEnv:e=>{env=e},cellOf,snap,addBase,nearestBase,capture,setNetworkState(player,units,country){if(!player)return;const owner='mp:'+String(player);const keep=(MM.remoteUnits||[]).filter(u=>u.own!==owner);(Array.isArray(units)?units:[]).forEach((u,i)=>{if(!SPEC[u.sub]||!Number.isFinite(+u.x)||!Number.isFinite(+u.y))return;const remote=normalizeLegion({id:owner+':'+String(u.id||i),own:owner,country:String(country||'Игрок').slice(0,48),sub:u.sub,x:clampN(+u.x,0,GW),y:clampN(+u.y,0,GH),ang:Number(u.ang)||0,hp:clampN(Number(u.hp)||0,0,100),path:[],mission:String(u.mission||'idle'),fuel:Number(u.fuel)||0,name:String(u.name||country||'Игрок').slice(0,32),remote:true,legionNo:i+1});remote.legionName=legionLabel(u.sub,i+1,remote.country);keep.push(remote)});MM.remoteUnits=keep;},clearNetworkState(){MM.remoteUnits=[];MM.sel=null;paint();paintHud(true)}};
if(typeof module!=='undefined'&&module.exports){module.exports=core}
if(typeof window!=='undefined'&&root===window){
 window.MilMap={depToggle(o){MM.depOpen=!!o},handleTap,attach,core,setNetworkState:core.setNetworkState,clearNetworkState:core.clearNetworkState};
 const H=window.H=window.H||{};
 H.mmToggle=API.toggle;H.mmSel=API.sel;H.mmStop=API.stop;H.mmRtb=API.rtb;H.mmMode=API.mode;H.mmSpeed=API.speed;H.mmDeploy=API.deploy;H.mmDeployProd=API.deployProd;
 H.mmOpen=()=>{
  /* переходим на вкладку «Карта», ждём пока карта построится, разворачиваем её на весь экран и открываем панель войск */
  const btn=document.querySelector('#tabs [data-tab="map"]');
  if(btn)btn.click();else if(window.goTab)window.goTab('map');
  let tries=0;
  const tm=setInterval(()=>{
    tries++;
    const G=window.NG&&NG.__mm,slot=document.getElementById('wm-slot');
    const ok=!!(G&&G.WMAP&&G.WMAP.node&&G.WMAP.box&&G.GEO&&G.GEO.st==='ready'&&slot&&slot.contains(G.WMAP.box));
    if(ok||tries>50){
      clearInterval(tm);
      try{if(ok&&!G.WMAP.full&&H.wz)H.wz('full')}catch(e){}
      try{attach()}catch(e){}
      MM.open=true;paintHud(true);
      try{window.scrollTo(0,0)}catch(e){}
    }
  },150);
};
 setInterval(()=>{try{attach()}catch(e){console.warn('MilMap',e)}},1500);
 window.addEventListener('pagehide',()=>{try{if(raf)cancelAnimationFrame(raf);raf=0;persist()}catch(e){}});
}
})(typeof window!=='undefined'?window:globalThis);
