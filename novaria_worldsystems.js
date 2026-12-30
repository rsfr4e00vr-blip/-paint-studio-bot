/* Novaria World Systems v2.0 — region-linked infrastructure, recovery, global policy and adaptive AI. */
(function(w){'use strict';
const clamp=(v,a=0,b=100)=>Math.max(a,Math.min(b,Number(v)||0)),num=(v,d=0)=>Number.isFinite(+v)?+v:d;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TYPES=[['housing','Жилой фонд',1,1],['power','Энергетика',1.55,2],['water','Водоснабжение',1.25,2],['industry','Заводы',1.9,1],['hospital','Больницы',1.45,2],['transport','Дороги и транспорт',1.35,2],['bridge','Мосты',1.2,1],['communications','Связь',1.1,1],['education','Образование',.9,1],
 ['port','Морской порт',2.1,2],['airport','Аэропорт',2.35,2],['warehouse','Склады и логистика',1.3,2]];
const DOC={balanced:'Сбалансированная',defensive:'Оборонительная',economic:'Экономическая',technology:'Технологическая',humanitarian:'Гуманитарная'};
function fresh(){return{version:2,doctrine:'balanced',influence:20,techRace:0,techLevel:0,orgs:[],spies:{},counterIntel:1,crises:[],history:[],aiMemory:{},recoveryBudget:0,program:false,operations:[],coupAttempts:0,summit:0,worldStanding:30,lastTick:-1}}
function ensure(S){
 if(!S||!Array.isArray(S.regions))return null;
 S.novaria=S.novaria&&typeof S.novaria==='object'?S.novaria:fresh();
 const N=S.novaria;Object.assign(N,{...fresh(),...N});
 if(!Array.isArray(S.foreignInvestments))S.foreignInvestments=[];
 if(!Number.isFinite(+S.foreignInvestmentSeq))S.foreignInvestmentSeq=1;
 ['orgs','crises','history','operations'].forEach(k=>{if(!Array.isArray(N[k]))N[k]=[]});
 if(!N.spies||typeof N.spies!=='object')N.spies={};
 if(!N.aiMemory||typeof N.aiMemory!=='object')N.aiMemory={};
 if(!DOC[N.doctrine])N.doctrine='balanced';
 S.regions.forEach((r,ri)=>{
  if(!r||typeof r!=='object')return;
  if(!Array.isArray(r.assets))r.assets=[];
  // Backward-compatible city record: old saves gain metadata without losing their regions.
  if(!r.city||typeof r.city!=='object')r.city={name:r.capital||r.cityName||r.name||`Город ${ri+1}`,population:Math.max(0,num(r.urbanPopulation,Math.round(num(r.pop,1e6)*.42))),urbanization:42,level:1};
  r.city.name=String(r.city.name||r.name||`Город ${ri+1}`);
  r.city.population=Math.max(0,num(r.city.population,Math.round(num(r.pop,1e6)*.42)));
  r.city.urbanization=clamp(r.city.urbanization,0,100);
  r.city.level=Math.round(clamp(r.city.level||1,1,10));
  const existing=new Set(r.assets.map(a=>a&&a.type).filter(Boolean));
  TYPES.forEach(t=>{if(!existing.has(t[0]))r.assets.push({id:`r${ri}-${t[0]}`,type:t[0],name:`${t[1]} · ${r.name||`Регион ${ri+1}`}`,condition:100,repair:0,priority:t[3],baseCost:Math.max(30,Math.round(Math.max(1,num(r.pop,1e6)/1e6)*100*t[2])),history:[]})});
  r.assets.forEach((a,ai)=>{
   if(!a||typeof a!=='object')return;
   if(!a.id)a.id=`r${ri}-${a.type||'asset'}-${ai}`;
   if(!a.name)a.name=`${a.type||'Объект'} · ${r.name||`Регион ${ri+1}`}`;
   a.condition=clamp(a.condition);if(a.constructionProgress==null)a.constructionProgress=100;a.constructionProgress=clamp(a.constructionProgress);a.repair=100-a.condition;
   a.baseCost=Math.max(1,num(a.baseCost,100));a.priority=Math.round(clamp(a.priority==null?2:a.priority,1,5));
   if(!Array.isArray(a.history))a.history=[];
   a.status=a.constructionProgress<100?'Строительство':a.condition>=95?'Исправен':a.condition>=70?'Лёгкие повреждения':a.condition>=35?'Серьёзные повреждения':'Руины';
  });
 });
 return N
}
function stamp(S){return{year:num(S.year,1),month:num(S.month,0)+1}}
function addLog(S,m){S.log=Array.isArray(S.log)?S.log:[];S.log.unshift(`Год ${S.year||1}, месяц ${(S.month||0)+1}: ${m}`);S.log=S.log.slice(0,100)}
function record(S,r,a,kind,delta){const e={...stamp(S),kind,delta:+delta.toFixed(1),condition:Math.round(a.condition)};a.history.unshift(e);a.history=a.history.slice(0,16);S.novaria.history.unshift({region:r.name,asset:a.name,...e});S.novaria.history=S.novaria.history.slice(0,120)}
function damage(S,ri,ai,amount,reason='Последствия военного события'){ensure(S);const r=S.regions[ri],a=r&&r.assets&&r.assets[ai];if(!a)return{ok:false,msg:'Объект не найден'};const old=a.condition;a.condition=clamp(old-Math.max(0,num(amount)));a.repair=100-a.condition;a.status=a.condition>=95?'Исправен':a.condition>=70?'Лёгкие повреждения':a.condition>=35?'Серьёзные повреждения':'Руины';if(old!==a.condition)record(S,r,a,reason,old-a.condition);return{ok:true,condition:a.condition}}
function totals(S){let sum=0,n=0,critical=0,cn=0,count=0;(S.regions||[]).forEach(r=>(r.assets||[]).forEach(a=>{count++;if(num(a.constructionProgress,100)<100)return;sum+=a.condition;n++;if(['power','water','transport','bridge','communications','port','airport','warehouse'].includes(a.type)){critical+=a.condition;cn++}}));return{health:n?sum/n:100,critical:cn?critical/cn:100,count}}
function averageType(S,type){let sum=0,count=0;(S.regions||[]).forEach(r=>(r.assets||[]).forEach(a=>{if(a.type===type&&num(a.constructionProgress,100)>=100){sum+=a.condition;count++}}));return count?sum/count:100}
/* Feed completed regional infrastructure into the shared industry dependency network.
   The blend is gradual so military damage and infrastructure repair remain visible to both systems. */
function syncInterdependence(S){
 const ID=w.InterDep;
 if(!ID||typeof ID.of!=='function')return null;
 const definitions={
  energy:['power'],
  transport:['transport','bridge','port','airport','warehouse'],
  steel:['industry','warehouse'],
  industry:['industry'],
  food:['water','warehouse'],
  defense:['industry','transport']
 };
 const I=ID.of(S),targets={},updated={};
 Object.keys(definitions).forEach(sector=>{
  let sum=0,count=0;
  (S.regions||[]).forEach(r=>(r.assets||[]).forEach(a=>{
   if(definitions[sector].includes(a.type)&&num(a.constructionProgress,100)>=100){
    sum+=clamp(a.condition);count++;
   }
  }));
  if(!count)return;
  const target=sum/count,current=clamp(I.h[sector],0,100);
  targets[sector]=+target.toFixed(1);
  I.h[sector]=+clamp(current+(target-current)*.18,0,100).toFixed(2);
  updated[sector]=I.h[sector];
 });
 return{targets,updated};
}
function crisis(S,type,left=6,source='событие'){const N=ensure(S);if(!['energy','food','finance','migration','political'].includes(type))return false;let c=N.crises.find(x=>x.type===type&&x.left>0);if(c)c.left=Math.max(c.left,left);else N.crises.push({id:`${type}-${S.year}-${S.month}-${N.crises.length}`,type,left,source});return true}
function tick(S){const N=ensure(S);if(!N)return;const month=num(S.year,1)*12+num(S.month);if(N.lastTick===month)return;N.lastTick=month;settleForeignProjects(S);S.regions.forEach(r=>(r.assets||[]).forEach(a=>{if(a.constructionProgress<100){a.constructionProgress=clamp(a.constructionProgress+20);a.condition=a.constructionProgress;a.repair=100-a.condition;a.status=a.constructionProgress>=100?'Исправен':'Строительство'}}));const war=!!S.war||(S.wars||[]).some(x=>x&&!x.ended)||(S.mpWars||[]).length>0;
// Deterministic campaign wear is attached to existing regional infrastructure, not a second map.
if(war)S.regions.forEach((r,ri)=>{if((month*17+ri*29+ri*ri)%19===0&&r.assets.length)damage(S,ri,(month+ri*7)%r.assets.length,1.5+(month%5)*.55,'Военные последствия кампании')});
let budget=Math.max(0,num(N.recoveryBudget)),mult={balanced:1,defensive:1.05,economic:1.15,technology:.95,humanitarian:1.25}[N.doctrine]||1;const queue=[];S.regions.forEach((r,ri)=>(r.assets||[]).forEach((a,ai)=>{if(a.constructionProgress>=100&&a.condition<99.9)queue.push({r,ri,a,ai,score:a.priority+(100-a.condition)*.015+(['power','water'].includes(a.type)?.7:0)})}));queue.sort((a,b)=>b.score-a.score);for(const x of queue){if(budget<=0)break;const a=x.a,need=100-a.condition,cost=Math.max(1,a.baseCost*need/100),materials=clamp(num(S.steel,50)*.75+num(S.industry,50)*.25,8,100)/100,workers=clamp(num(S.employment,90),30,100)/100,power=0.65+0.35*clamp(num(S.energy,70),0,100)/100,spend=Math.min(budget,cost,cost*(N.program?.14:.06)),gain=Math.min(need,spend/cost*100*materials*workers*power*mult);if(gain>.001){const old=a.condition;a.condition=clamp(a.condition+gain);S.steel=clamp(num(S.steel,50)-Math.max(.01,spend/cost*.22));a.repair=100-a.condition;a.status=a.condition>=95?'Исправен':a.condition>=70?'Лёгкие повреждения':a.condition>=35?'Серьёзные повреждения':'Руины';budget-=spend;record(S,x.r,a,'Постепенное восстановление',a.condition-old)}}N.recoveryBudget=budget;
// Synchronize regional assets before InterDep.tickPlayer runs in the monthly economy pipeline.
syncInterdependence(S);
const t=totals(S),loss=100-t.health;S._novaImpact={health:t.health,damage:loss,critical:t.critical};const power=averageType(S,'power'),water=averageType(S,'water'),industry=averageType(S,'industry'),ports=averageType(S,'port'),airports=averageType(S,'airport'),warehouses=averageType(S,'warehouse');if(loss>0){S.gdp=Math.max(100,num(S.gdp,100)*(1-loss*.00016));S.employment=clamp(num(S.employment,90)-loss*.003,25,99);S.approval=clamp(num(S.approval,50)-loss*.004)}if(power<75){S.energy=clamp(num(S.energy,50)-.5);S.gdp=Math.max(100,S.gdp*.999)}if(water<75)S.pop=Math.max(1e5,Math.round(num(S.pop,1e6)*.9997));if(industry<70){S.gdp=Math.max(100,S.gdp*.999);S.employment=clamp(S.employment-.12)}
// Transport gateways and storage capacity feed into trade/logistics indicators.
const logistics=(ports+airports+warehouses)/3;
S._novaLogistics={ports,airports,warehouses,index:logistics};
if(ports<65){S.tradeEfficiency=clamp(num(S.tradeEfficiency,100)-(65-ports)*.012,35,120)}
else S.tradeEfficiency=clamp(num(S.tradeEfficiency,100)+(ports-65)*.002,35,120);
if(airports<55){S.mobility=clamp(num(S.mobility,100)-(55-airports)*.01,30,120)}
if(warehouses<60){S.supplyEfficiency=clamp(num(S.supplyEfficiency,100)-(60-warehouses)*.015,25,120)}
else S.supplyEfficiency=clamp(num(S.supplyEfficiency,100)+(warehouses-60)*.003,25,120);
S.regions.forEach(r=>{const urban=num(r.city&&r.city.urbanization,42),health=(r.assets||[]).filter(a=>a.type==='hospital').reduce((v,a)=>v+a.condition,0)/Math.max(1,(r.assets||[]).filter(a=>a.type==='hospital').length);if(r.city){r.city.population=Math.max(0,Math.round(num(r.pop,0)*clamp(urban,0,100)/100));r.city.serviceIndex=+clamp((health+water+num(S.education,50))/3,0,100).toFixed(1);r.city.economicIndex=+clamp((industry+power+logistics+urban+num(r.employment,75)+clamp(num(r.productivity,.75)*100,0,120))/6,0,120).toFixed(1)}});
N.crises=N.crises.filter(c=>c.left>0);N.crises.forEach(c=>{c.left--;if(c.type==='energy'){S.energy=clamp(num(S.energy,50)-.8);S.gdp=Math.max(100,S.gdp*.9995)}if(c.type==='food'){S.food=clamp(num(S.food,50)-.9);S.approval=clamp(num(S.approval,50)-.15)}if(c.type==='finance'){S.inflation=clamp(num(S.inflation,5)+.25);S.trust=clamp(num(S.trust,60)-.3)}if(c.type==='migration'){S.pop=Math.max(1e5,Math.round(num(S.pop,1e6)*.9996));S.employment=clamp(S.employment-.12)}if(c.type==='political'){S.stability=clamp(num(S.stability,50)-.3);S.coupRisk=clamp(num(S.coupRisk,10)+.4)}});
N.techRace=clamp(num(N.techRace)+Math.max(.05,num(S.tech,30)/5000));N.techLevel=Math.max(num(N.techLevel),Math.floor(N.techRace/20));if(N.spies.recon>0)N.spies.intel=clamp(num(N.spies.intel)+.2);const key=String(S.name||'player-state'),mem=N.aiMemory[key]||(N.aiMemory[key]={months:0,lastHealth:100,lessons:[],decisions:[]});mem.months++;if(t.health>num(mem.lastHealth,100)+.2)mem.repairWins=(mem.repairWins||0)+1;mem.lastHealth=t.health;if(mem.months%3===0){mem.lessons.unshift({month,health:+t.health.toFixed(1),gdp:Math.round(num(S.gdp)),debtRatio:+(num(S.debt)/Math.max(1,num(S.gdp))).toFixed(3),war,energy:Math.round(num(S.energy)),food:Math.round(num(S.food))});mem.lessons=mem.lessons.slice(0,24)}if(N.program&&N.recoveryBudget<5)N.program=false}
function typeDef(type){return TYPES.find(t=>t[0]===type)||null}
function buildCost(popMillions,type,count){const d=typeDef(type);return d?Math.max(35,Math.round(Math.max(.25,num(popMillions,.5)*100)*d[2]*(1+Math.max(0,count)*.55))):0}
function quoteNewRegion(S,pop,type,coastal){ensure(S);const d=typeDef(type),allowed=type!=='port'||!!coastal;return d?{ok:allowed,cost:buildCost(Math.max(.25,num(pop,500000)/1e6),type,1),count:1,max:6,reason:allowed?'':'Морской порт можно строить только на побережье'}:{ok:false,cost:0,count:0,max:6}}
function quoteDomestic(S,ri,type,coastal){
 const N=ensure(S),r=S.regions[ri],d=typeDef(type);if(!N||!r||!d)return{ok:false,cost:0,count:0,max:6};
 const count=r.assets.filter(a=>a.type===type).length,allowed=count<6&&(type!=='port'||!!(r.coastal||coastal));return{ok:allowed,cost:buildCost(num(r.city&&r.city.population,num(r.pop,1e6))/1e6,type,count),count,max:6,reason:allowed?'':type==='port'?'Морской порт можно строить только на побережье':'Достигнут лимит объектов этого типа'};
}
function quoteForeign(S,country,geo,type,share,coastal){
 ensure(S);const d=typeDef(type);if(!d||!country||!geo)return{ok:false,cost:0,count:0,max:6};
 const count=S.foreignInvestments.filter(p=>p.geo===geo&&p.type===type&&p.status!=='Завершён').length,n=S.aiWorld&&S.aiWorld.nations&&S.aiWorld.nations.find(x=>x.name===country);
 if(!n)return{ok:false,cost:0,count,max:6};
 const pop=Math.max(.25,num(n&&n.pop,.8)*Math.max(.25,num(share,5))/100);
 const allowed=count<6&&(type!=='port'||!!coastal);return{ok:allowed,cost:buildCost(pop,type,count),count,max:6,reason:allowed?'':type==='port'?'Морской порт можно строить только на побережье':'Достигнут лимит объектов этого типа'};
}
function buildNewRegion(S,region,type){
 const N=ensure(S),d=typeDef(type);if(!N||!region||!region.geo||!region.name||!d)return{ok:false,msg:'Провинция не определена'};
 if(type==='port'&&!region.coastal)return{ok:false,msg:'Морской порт можно строить только на побережье'};
 if(S.regions.some(r=>String(r.geo||'')===String(region.geo)))return{ok:false,msg:'Эта провинция уже учтена в вашей экономике'};
 const pop=Math.max(25000,num(region.pop,500000)),cost=buildCost(pop/1e6,type,1);
 if(num(S.money)<cost)return{ok:false,msg:'Нужно '+cost+' млн'};
 const r={geo:String(region.geo),from:String(region.from||S.me||S.name||''),name:String(region.name),pop,city:{name:String(region.city||region.name),population:Math.round(pop*.42),urbanization:42,level:1},coastal:!!region.coastal,assets:[]};
 S.regions.push(r);ensure(S);
 const a=r.assets.find(x=>x.type===type);if(!a)return{ok:false,msg:'Не удалось подготовить объект'};
 S.money-=cost;a.condition=0;a.constructionProgress=0;a.level=1;a.baseCost=cost;a.status='Строительство';a.name=d[1]+' · '+r.name;
 addLog(S,'Начато строительство в новой провинции: '+r.name+' · '+d[1]+' ('+cost+' млн)');
 return{ok:true,msg:'Новая область добавлена в экономику. Строительство начато: '+d[1]+' · '+cost+' млн',asset:a,cost,region:r}
}
function buildDomestic(S,ri,type,coastal){
 const N=ensure(S),r=S.regions[ri],d=typeDef(type);if(!N||!r||!d)return{ok:false,msg:'Неизвестный регион или тип объекта'};
 if(type==='port'&&!r.coastal&&!coastal)return{ok:false,msg:'Морской порт можно строить только на побережье'};
 if(coastal)r.coastal=true;
 const same=r.assets.filter(a=>a.type===type),cost=buildCost(num(r.city&&r.city.population,num(r.pop,1e6))/1e6,type,same.length);
 if(same.length>=6)return{ok:false,msg:'В этой области уже достигнут лимит объектов данного типа'};
 if(num(S.money)<cost)return{ok:false,msg:'Нужно '+cost+' млн'};
 S.money-=cost;const a={id:'build-'+ri+'-'+type+'-'+Date.now(),type,name:d[1]+' · '+r.name+' №'+(same.length+1),condition:0,constructionProgress:0,level:same.length+1,repair:100,priority:d[3],baseCost:cost,history:[],status:'Строительство'};
 r.assets.push(a);addLog(S,'Начато строительство: '+a.name+' ('+cost+' млн)');return{ok:true,msg:'Строительство начато: '+d[1]+' · '+cost+' млн',asset:a,cost}
}
function buildForeign(S,country,region,geo,type,financing,share,coastal){
 ensure(S);const d=typeDef(type);if(!d||!country||!region||!geo)return{ok:false,msg:'Неизвестная провинция или объект'};
 if(type==='port'&&!coastal)return{ok:false,msg:'Морской порт можно строить только на побережье'};
 const projects=S.foreignInvestments,active=projects.filter(p=>p.geo===geo&&p.type===type&&p.status!=='Завершён').length;
 if(active>=6)return{ok:false,msg:'В этой провинции уже достигнут лимит объектов данного типа'};
 const nation=S.aiWorld&&Array.isArray(S.aiWorld.nations)?S.aiWorld.nations.find(n=>n.name===country):null;
 if(!nation)return{ok:false,msg:'Экономика этой страны ещё не загружена'};
 const pop=Math.max(.25,num(nation&&nation.pop,.8)*Math.max(.25,num(share,5))/100),cost=buildCost(pop,type,active);
 const mode=financing==='credit'?'credit':'equity';
 if(mode==='credit'&&num(nation.debt)+cost>Math.max(1,num(nation.gdp))*0.8)return{ok:false,msg:'Кредитный лимит страны исчерпан (80% ВВП)'};
 if(num(S.money)<cost)return{ok:false,msg:'Нужно '+cost+' млн в казне'};
 S.money-=cost;
 const p={id:'foreign-'+(S.foreignInvestmentSeq++),country:String(country),region:String(region),geo:String(geo),type,financing:mode,cost,balance:mode==='credit'?cost:0,arrears:0,received:0,condition:0,constructionProgress:0,termMonths:60,interestAnnual:.06,monthAge:0,status:'Строительство',createdYear:num(S.year,1),createdMonth:num(S.month,0)};
 projects.push(p);
 if(mode==='credit'&&nation)nation.debt=Math.max(0,num(nation.debt))+cost;
 addLog(S,(mode==='credit'?'Выдан инвестиционный кредит':'Вложены собственные средства')+': '+country+' · '+region+' · '+d[1]+' · '+cost+' млн');
 return{ok:true,msg:(mode==='credit'?'Кредитный проект открыт':'Иностранная инвестиция открыта')+': '+d[1]+' · '+cost+' млн',project:p,cost}
}
function settleForeignProjects(S){
 const list=Array.isArray(S.foreignInvestments)?S.foreignInvestments:[],nations=S.aiWorld&&Array.isArray(S.aiWorld.nations)?S.aiWorld.nations:[];
 list.forEach(p=>{
  if(!p||p.status==='Завершён')return;
  if(p.constructionProgress<100){p.constructionProgress=clamp(p.constructionProgress+20);p.condition=p.constructionProgress;p.status=p.constructionProgress>=100?'Работает':'Строительство';if(p.constructionProgress>=100)addLog(S,'Завершено строительство за рубежом: '+p.country+' · '+p.region);return}
  p.monthAge=(p.monthAge||0)+1;const host=nations.find(n=>n.name===p.country);if(!host)return;
  const interest=p.financing==='credit'?Math.max(0,num(p.balance)*num(p.interestAnnual,.06)/12):0;
  const principal=p.financing==='credit'?Math.min(num(p.balance),num(p.cost)/Math.max(1,num(p.termMonths,60))):0;
  const due=p.financing==='credit'?interest+principal:Math.max(0,num(p.cost)*.0015);
  const reserve=Math.max(40,Math.max(0,num(host.treasury))*0.08),available=Math.max(0,num(host.treasury)-reserve),paid=Math.min(due,available);
  if(p.financing==='credit'){
   const principalPaid=Math.min(num(p.balance),Math.max(0,paid-interest));p.balance=Math.max(0,num(p.balance)-principalPaid);host.debt=Math.max(0,num(host.debt)-principalPaid);p.arrears=Math.max(0,num(p.arrears)+due-paid);
   if(p.balance<=.01){p.balance=0;p.status='Завершён';p.closedMonth=num(S.year)*12+num(S.month)}
  }else p.arrears=Math.max(0,num(p.arrears)+due-paid);
  if(paid>0){host.treasury=Math.max(0,num(host.treasury)-paid);S.money=num(S.money)+paid;p.received=num(p.received)+paid;p.lastPayment=paid}
  p.monthlyDue=due;p.status=p.status==='Завершён'?'Завершён':p.financing==='credit'?'Кредит обслуживается':'Инвестиция работает';
 });
}
function repair(S,ri,ai){const N=ensure(S),r=S.regions[ri],a=r&&r.assets&&r.assets[ai];if(!a)return{ok:false,msg:'Объект не найден'};if(num(a.constructionProgress,100)<100)return{ok:false,msg:'Нельзя ремонтировать объект до завершения строительства'};if(a.condition>=99.9)return{ok:false,msg:'Объект уже восстановлен'};const cost=Math.max(1,Math.round(a.baseCost*(100-a.condition)/100*.12));if(num(S.money)<cost)return{ok:false,msg:`Нужно ${cost} млн`};S.money-=cost;N.recoveryBudget+=cost;N.program=true;return{ok:true,msg:`В фонд ремонта направлено ${cost} млн: ${a.name}`}}
function setPriority(S,ri,ai,delta){ensure(S);const a=S.regions[ri]&&S.regions[ri].assets&&S.regions[ri].assets[ai];if(!a)return false;a.priority=Math.round(clamp(num(a.priority,2)+num(delta),1,5));return a.priority}
function doctrine(S,d){if(!DOC[d])return false;ensure(S).doctrine=d;return true}
function invest(S,k){const N=ensure(S),cost={tech:500,espionage:300,influence:350,organization:250,counterintel:250}[k];if(!cost||num(S.money)<cost)return false;S.money-=cost;if(k==='tech'){N.techRace=clamp(N.techRace+8);S.tech=clamp(num(S.tech,30)+1)}if(k==='espionage'){N.spies.recon=clamp(num(N.spies.recon)+1,0,10);N.spies.intel=clamp(num(N.spies.intel)+8)}if(k==='counterintel')N.counterIntel=clamp(N.counterIntel+.5,1,10);if(k==='influence'){N.influence=clamp(N.influence+7);N.worldStanding=clamp(N.worldStanding+2)}if(k==='organization'&&!N.orgs.includes('Совет государств'))N.orgs.push('Совет государств');return true}
function operation(S,k){const N=ensure(S),cost=k==='counter'?180:250;if(!['recon','counter','diplomatic','disinformation'].includes(k)||num(S.money)<cost)return{ok:false,msg:'Недостаточно средств или неизвестная операция'};S.money-=cost;const score=clamp(num(N.spies.recon)*7+num(S.tech,30)*.15+num(N.counterIntel)*2+(num(S.stability,50)-50)*.15,5,95),ok=score>=45;N.operations.unshift({kind:k,success:ok,month:num(S.year)*12+num(S.month),result:ok?'Операция успешна':'Операция не достигла цели'});N.operations=N.operations.slice(0,30);if(ok){if(k==='recon')N.spies.intel=clamp(num(N.spies.intel)+12);if(k==='diplomatic')N.influence=clamp(N.influence+3);if(k==='disinformation')N.worldStanding=clamp(N.worldStanding-1)}else N.worldStanding=clamp(N.worldStanding-1);return{ok:true,msg:ok?'Операция успешна':'Операция провалилась'}}
function summit(S){const N=ensure(S);if(num(S.money)<400)return false;S.money-=400;N.summit++;N.influence=clamp(N.influence+4);N.worldStanding=clamp(N.worldStanding+3);if(N.crises.length)N.crises[0].left=Math.max(0,N.crises[0].left-1);return true}
function stabilize(S){const N=ensure(S);if(num(S.money)<300)return{ok:false,msg:'Нужно 300 млн'};S.money-=300;const risk=clamp(num(S.coupRisk,10)+num(S.stability,50)*.25-num(N.influence)*.12,0,100),ok=risk<45;N.coupAttempts++;S.stability=clamp(num(S.stability,50)+(ok?3:-2));S.coupRisk=clamp(num(S.coupRisk,10)+(ok?-12:5));addLog(S,ok?'Политический кризис смягчён программой стабилизации.':'Программа стабилизации не дала результата.');return{ok:true,msg:ok?'Кризис смягчён':'Кризис обострился'}}
function aiPlan(S){const N=ensure(S);if(!N)return;const t=totals(S),key=String(S.name||'player-state'),mem=N.aiMemory[key]||(N.aiMemory[key]={lessons:[],decisions:[]}),debt=num(S.debt)/Math.max(1,num(S.gdp)),war=!!S.war;let d=t.health<82||num(S.food)<28?'humanitarian':debt>.7||num(S.money)<600?'economic':war||num(S.threat)>65?'defensive':num(S.tech)<45?'technology':'balanced';N.doctrine=d;if(t.health<94&&num(S.money)>1500){const a=Math.min(350,num(S.money)*.012);S.money-=a;N.recoveryBudget+=a;N.program=true}if(num(S.food)<25)crisis(S,'food',3,'авто-ИИ');if(num(S.energy)<25)crisis(S,'energy',3,'авто-ИИ');mem.decisions.unshift({month:num(S.year)*12+num(S.month),doctrine:d,health:+t.health.toFixed(1),debt:+debt.toFixed(2)});mem.decisions=mem.decisions.slice(0,24)}
function mapSummary(S){ensure(S);const rows=S.regions.map(r=>{const h=r.assets.reduce((q,a)=>q+a.condition,0)/Math.max(1,r.assets.length),bad=r.assets.filter(a=>a.condition<70).length;return `<div class="nova-map-row"><b>${esc(r.name)}</b><span>${Math.round(h)}% · проблемных объектов: ${bad}</span><i><em style="width:${h}%"></em></i></div>`}).join('');return `<section class="panel nova-map-summary"><h3>🏙 Состояние инфраструктуры регионов</h3><p class="muted">Сводка повреждений существующих регионов. Выберите раздел «Разрушения и восстановление» для подробностей по объектам.</p>${rows}</section>`}
function cityPanel(S,ri){
 const N=ensure(S),r=S.regions[ri];
 if(!r)return '<p>Город не найден</p>';
 const assets=r.assets||[],operational=assets.filter(a=>num(a.constructionProgress,100)>=100),building=assets.length-operational.length,avg=operational.reduce((v,a)=>v+a.condition,0)/Math.max(1,operational.length),bad=operational.filter(a=>a.condition<70).length;
 const types={housing:'🏘',power:'⚡',water:'💧',industry:'🏭',hospital:'🏥',transport:'🛣',bridge:'🌉',communications:'📡',education:'🎓',port:'⚓',airport:'✈️',warehouse:'📦'};
 const buildCards=TYPES.map(([type,label])=>{
  const offer=quoteDomestic(S,ri,type,!!r.coastal),count=assets.filter(a=>a.type===type).length;
  const disabled=!offer.ok;
  const reason=offer.reason||'';
  return '<article class="nova-build-card">'+
   '<div class="nova-build-info"><b>'+types[type]+' '+esc(label)+'</b><small>'+count+'/6 объектов · '+Math.round(offer.cost||buildCost(num(r.city&&r.city.population,num(r.pop,1e6))/1e6,type,count))+' млн · 5 месяцев строительства</small>'+
   (reason?'<small class="nova-build-reason">'+esc(reason)+'</small>':'<small>Новый объект улучшит инфраструктуру региона после завершения строительства.</small>')+'</div>'+
   '<button type="button" onclick="NovaSystems.build('+ri+',\''+type+'\')" '+(disabled?'disabled':'')+'>Построить</button></article>';
 }).join('');
 const assetRows=assets.map((a,ai)=>{
  const constructing=num(a.constructionProgress,100)<100;
  const progress=constructing?a.constructionProgress:a.condition;
  const details=constructing?'ход строительства '+Math.round(progress)+'%':'сохранность '+Math.round(a.condition)+'% · требуется ремонт '+Math.round(100-a.condition)+'%';
  const cost=constructing?'Объект начнёт работать после завершения строительства':'Стоимость полного ремонта: '+Math.round(a.baseCost*(100-a.condition)/100)+' млн';
  return '<div class="nova-asset"><div class="nova-asset-info"><b>'+(types[a.type]||'🏗')+' '+esc(a.name.replace(' · '+(r.name||''),''))+'</b><small>'+esc(a.status)+' · уровень '+Math.max(1,Math.round(num(a.level,1)))+' · '+details+'</small><div class="nova-meter"><i style="width:'+progress+'%"></i></div><small>'+cost+' · записей истории: '+a.history.length+'</small></div><button onclick="NovaSystems.repair('+ri+','+ai+')" '+(constructing||a.condition>=99.9?'disabled':'')+'>'+(constructing?'Строится':a.condition>=99.9?'Исправно':'Восстановить')+'</button></div>';
 }).join('');
 return '<div class="nova-city-pop" id="nova-city-pop" onclick="if(event.target===this)NovaSystems.closeCity()"><section class="nova-city-pop-box" role="dialog" aria-modal="true"><div class="nova-city-pop-head"><div><h2>🏙 '+esc(r.city&&r.city.name||r.name)+'</h2><small>'+esc(r.name)+' · город области</small></div><button class="nova-city-pop-close" onclick="NovaSystems.closeCity()" aria-label="Закрыть">×</button></div>'+
 '<div class="nova-city-pop-stats"><span>Население: '+Math.round(num(r.city&&r.city.population)/1000)+' тыс.</span><span>Инфраструктура: '+Math.round(avg)+'%</span><span>Экономика города: '+(r.city&&r.city.economicIndex!=null?Math.round(r.city.economicIndex)+'%':'нет данных')+'</span><span>Городские услуги: '+(r.city&&r.city.serviceIndex!=null?Math.round(r.city.serviceIndex)+'%':'нет данных')+'</span><span>Занятость региона: '+(r.employment!=null?Math.round(r.employment)+'%':'нет данных')+'</span><span>Повреждено объектов: '+bad+'</span><span>В строительстве: '+building+'</span><span>Уровень города: '+Math.round(num(r.city&&r.city.level,1))+'</span></div>'+
 '<p class="muted">Город развивается через строительство и восстановление. Новые объекты начинают работать после пяти игровых месяцев; каждый тип ограничен шестью объектами на регион.</p>'+
 '<h3>🏗 Строительство</h3><div class="nova-build-grid">'+buildCards+'</div>'+
 '<h3>Действующая инфраструктура</h3><div class="nova-assets">'+assetRows+'</div>'+
 '<div class="actions"><button class="primary" onclick="NovaSystems.program()">Пополнить общий фонд восстановления</button><button onclick="NovaSystems.closeCity()">Закрыть</button></div></section></div>';
}
function refreshCityModal(S,ri){if(typeof document==='undefined')return;const modal=document.getElementById('nova-city-pop');if(modal)modal.outerHTML=cityPanel(S,ri)}
function panel(S){const N=ensure(S),t=totals(S),rows=S.regions.map((r,ri)=>{const operational=(r.assets||[]).filter(a=>num(a.constructionProgress,100)>=100);const condition=operational.reduce((q,a)=>q+a.condition,0)/Math.max(1,operational.length);return `<details class="nova-region"><summary><b>${esc(r.city?.name||r.name)}</b> · население города ${Math.round(num(r.city?.population)/1000)} тыс. · состояние ${Math.round(condition)}% · ${r.assets.length} объектов</summary><div class="nova-assets">${r.assets.map((a,ai)=>`<div class="nova-asset"><div class="nova-asset-info"><b>${esc(a.name)}</b><small>${esc(a.status)} · ${Math.round(a.condition)}% · тип ${esc(a.type)} · ремонт ${Math.round(100-a.condition)}%</small><div class="nova-meter"><i style="width:${a.condition}%"></i></div><small>Полный ремонт: ${Math.round(a.baseCost*(100-a.condition)/100)} млн · история: ${a.history.length}</small><div class="nova-priority">Приоритет: ${a.priority}/5 <button onclick="NovaSystems.priority(${ri},${ai},-1)" aria-label="Снизить приоритет">−</button><button onclick="NovaSystems.priority(${ri},${ai},1)" aria-label="Повысить приоритет">+</button></div></div><button onclick="NovaSystems.repair(${ri},${ai})" ${num(a.constructionProgress,100)<100||a.condition>=99.9?'disabled':''}>${num(a.constructionProgress,100)<100?'Строится':'В фонд ремонта'}</button></div>`).join('')}</div></details>`}).join('');return `<section class="panel wide"><h2>🏗 Разрушения, инфраструктура и восстановление</h2><div class="nova-summary"><b>Состояние объектов: ${Math.round(t.health)}%</b><span>Критическая инфраструктура: ${Math.round(t.critical)}%</span><span>Фонд ремонта: ${Math.round(N.recoveryBudget)} млн</span><span>Объектов: ${t.count}</span></div><p class="muted">Состояние объектов хранится в существующих регионах и сохранениях. Ремонт постепенный, зависит от материалов, занятости и бюджета.</p><div class="actions"><button class="primary" onclick="NovaSystems.program()">Госпрограмма · 5% казны</button><button onclick="NovaSystems.invest('tech')">Технологии · 500 млн</button><button onclick="NovaSystems.invest('espionage')">Разведка · 300 млн</button><button onclick="NovaSystems.invest('counterintel')">Контрразведка · 250 млн</button><button onclick="NovaSystems.invest('influence')">Мировое влияние · 350 млн</button><button onclick="NovaSystems.invest('organization')">Совет государств · 250 млн</button></div><h3>Инфраструктура регионов и городов</h3>${rows||'<p>Нет регионов</p>'}<h3>Глобальная политика</h3><div class="nova-summary"><span>Влияние: ${Math.round(N.influence)}</span><span>Технологическая гонка: ${Math.round(N.techRace)}</span><span>Контрразведка: ${N.counterIntel.toFixed(1)}</span><span>Авторитет: ${Math.round(N.worldStanding)}</span></div><div class="nova-doctrine"><label>Доктрина</label><select onchange="NovaSystems.doctrine(this.value)">${Object.keys(DOC).map(k=>`<option value="${k}" ${N.doctrine===k?'selected':''}>${DOC[k]}</option>`).join('')}</select></div><div class="actions"><button onclick="NovaSystems.operation('recon')">Разведоперация · 250 млн</button><button onclick="NovaSystems.operation('counter')">Контрразведка · 180 млн</button><button onclick="NovaSystems.operation('diplomatic')">Дипломатическая миссия · 250 млн</button><button onclick="NovaSystems.summit()">Мировой саммит · 400 млн</button><button onclick="NovaSystems.stabilize()">Политическая стабилизация · 300 млн</button></div><p>Организации: ${N.orgs.map(esc).join(', ')||'нет'} · Операции: ${N.operations.slice(0,4).map(x=>esc(x.result)).join(' / ')||'нет'}</p><h3>Кризисы</h3><p>${N.crises.map(c=>`${esc(c.type)} — ${c.left} мес.`).join(' · ')||'Нет активных кризисов'}</p><div class="actions"><button onclick="NovaSystems.crisis('energy')">Энергокризис</button><button onclick="NovaSystems.crisis('food')">Продовольственный кризис</button><button onclick="NovaSystems.crisis('finance')">Финансовый кризис</button></div><h3>Память ИИ и хроника</h3><p>Наблюдений: ${num((N.aiMemory[String(S.name||'player-state')]||{}).months)} · успешных восстановлений: ${num((N.aiMemory[String(S.name||'player-state')]||{}).repairWins)}</p><div class="nova-history">${N.history.slice(0,18).map(h=>`<div>${h.year}/${h.month} · ${esc(h.region)} · ${esc(h.asset)} · ${esc(h.kind)} · ${h.condition}%</div>`).join('')||'История пока пуста'}</div></section>`}
const api={ensure,tick,syncInterdependence,repairAsset:repair,damageAsset:damage,buildAsset:buildDomestic,buildNewRegionAsset:buildNewRegion,build(ri,type){const S=w.NG&&w.NG.S;if(!S)return{ok:false,msg:'Игра ещё не готова'};const x=buildDomestic(S,Number(ri),String(type));w.NG.toast(x.msg);if(x.ok&&w.NG.save)w.NG.save();w.NG.render(true);refreshCityModal(S,Number(ri));return x},buildForeignAsset:buildForeign,quoteAsset:quoteDomestic,quoteNewRegionAsset:quoteNewRegion,quoteForeignAsset:quoteForeign,foreignProjects(S,geo){ensure(S);return S.foreignInvestments.filter(p=>!geo||p.geo===geo)},totals,aiPlan,setPriority,priority(S,ri,ai,delta){return setPriority(S,ri,ai,delta)},setDoctrine:doctrine,investAsset:invest,crisisAsset:crisis,operationAsset:operation,panel,mapSummary,cityPanel,openCity(ri){const S=w.NG&&w.NG.S;if(!S)return;const old=document.getElementById('nova-city-pop');if(old)old.remove();const host=document.createElement('div');host.innerHTML=cityPanel(S,ri);const modal=host.firstElementChild;if(modal)document.body.appendChild(modal)},closeCity(){const m=document.getElementById('nova-city-pop');if(m)m.remove()},damage(ri,ai,v,why){const S=w.NG&&w.NG.S;if(!S)return;const x=damage(S,ri,ai,v,why);w.NG.render(true);return x},program(){const S=w.NG&&w.NG.S;if(!S)return;const N=ensure(S),v=Math.min(1200,Math.max(0,num(S.money)*.05));if(v<1){w.NG.toast('Недостаточно средств');return}S.money-=v;N.recoveryBudget+=v;N.program=true;w.NG.toast(`В фонд ремонта: ${Math.round(v)} млн`);w.NG.render(true)},repair(ri,ai){const S=w.NG&&w.NG.S;if(!S)return;const x=repair(S,ri,ai);w.NG.toast(x.msg);if(x.ok&&w.NG.save)w.NG.save();w.NG.render(true);refreshCityModal(S,Number(ri))},priority(ri,ai,delta){const S=w.NG&&w.NG.S;if(!S)return;const v=setPriority(S,ri,ai,delta);if(v!==false){w.NG.toast(`Приоритет объекта: ${v}/5`);w.NG.render(true)}},doctrine(d){const S=w.NG&&w.NG.S;if(S&&doctrine(S,d)){addLog(S,'Изменена доктрина: '+DOC[d]);w.NG.render(true)}},invest(k){const S=w.NG&&w.NG.S;if(!S)return;w.NG.toast(invest(S,k)?'Инвестиция проведена':'Недостаточно средств');w.NG.render(true)},operation(k){const S=w.NG&&w.NG.S;if(!S)return;const x=operation(S,k);addLog(S,x.msg);w.NG.toast(x.msg);w.NG.render(true)},summit(){const S=w.NG&&w.NG.S;if(!S)return;w.NG.toast(summit(S)?'Саммит завершён':'Недостаточно средств');w.NG.render(true)},stabilize(){const S=w.NG&&w.NG.S;if(!S)return;const x=stabilize(S);w.NG.toast(x.msg);w.NG.render(true)},crisis(k){const S=w.NG&&w.NG.S;if(!S)return;crisis(S,k);addLog(S,'Начался кризис: '+k);w.NG.render(true)}};w.NovaSystems=api;
})(window);
