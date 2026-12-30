/* Advanced single-player grand strategy AI: economy, alliances, fronts, logistics and exports. */
(function(){'use strict';
const C=(v,a,b)=>Math.max(a,Math.min(b,v)),R=(a,b)=>a+Math.random()*(b-a),P=a=>a[Math.floor(Math.random()*a.length)];
function makeNation(c){
 return{name:c.name,iso:c.iso||'',pop:Math.max(.02,+c.pop||1),gdp:Math.max(1,(+c.pop||1)*(+c.inc||1)*100),power:Math.max(5,+c.power||15),stability:R(48,78),treasury:R(500,2400),growth:R(.002,.009),relations:R(-18,35),allies:[],war:null,owner:null,annexed:false,trait:c.trait||'',manpower:Math.max(5,(+c.pop||1)*.035),morale:R(65,90),exhaustion:0,industry:R(.7,1.3),infrastructure:R(.7,1.3),research:R(.5,1.2),exports:0,imports:0,cooldown:0,tradePartners:[]};
}
function init(S){
 if(!window.WORLD||!Array.isArray(WORLD.list))return;
 const player=S.me||S.name||'Новария';
 const mapCountries=WORLD.list.filter(c=>c&&c.name!==player&&c.iso&&(!WORLD.BYISO||WORLD.BYISO[c.iso]===c.name));
 if(!S.aiWorld||!Array.isArray(S.aiWorld.nations)){
  S.aiWorld={version:3,month:0,nations:mapCountries.map(makeNation),events:[],alliances:[],wars:[],owners:{},player};
 }
 const W=S.aiWorld;
 const knownCountries=new Set(W.nations.filter(n=>n&&n.name).map(n=>n.name));
 mapCountries.forEach(country=>{if(!knownCountries.has(country.name)){const nation=makeNation(country);if(W.owners&&W.owners[country.name]){nation.annexed=true;nation.owner=W.owners[country.name]}W.nations.push(nation)}});
 W.nations=W.nations.filter(n=>n&&n.name);
 W.version=3;W.player=player;W.events||=[];W.wars||=[];W.alliances||=[];W.owners||={};W.regionOwners||={};W.regionOccupation||={};
 W.brain||={nn:null,steps:0,stat:{},mem:[],avg:0};
 /* gdp0 — ВВП на старте игры. Для старых сохранений восстанавливаем по той же формуле, по которой мир создавался. */
 W.nations.forEach(n=>{if(!(n.gdp0>0)){const c=window.WORLD&&WORLD.map&&WORLD.map[n.name];n.gdp0=c?Math.max(1,(+c.pop||1)*(+c.inc||1)*100):n.gdp}n.power0??=Math.max(1,Number(n.power)||1);n.gh||=[];n.gpeak??=n.gdp});
 W.nations.forEach(n=>{n.aa??=(window.PVO?PVO.base(n):Math.round(n.power/25));n.dmg??=0;n.manpower??=n.pop*.035;n.morale??=75;n.exhaustion??=0;n.industry??=1;n.infrastructure??=1;n.research??=1;n.exports??=0;n.imports??=0;n.cooldown??=0;n.tradePartners||=[];n.allies||=[];n.rivals||={};n.intrigue??=0;n.intent??='Развитие экономики';n.warPlan??=0;n.debt??=0;n.arrears??=0;n.defaults??=0;n.human=n.name===player});
}
let curS=null;
/* Удар страны att по стране def: оружие и цель выбирает общий обучаемый тактик (AIARS). */
function strike(W,w,att,def,isA){
 if(!window.AIARS||!curS)return;
 AIARS.stock(att,true,curS);
 const n=Math.max(1,Math.min(4,1+Math.floor(att.power/55)+(att.intrigue>40?1:0)));
 for(let i=0;i<n;i++)strike1(W,w,att,def,isA);
}
function strike1(W,w,att,def,isA){
 if(!window.AIARS||!curS)return;
 const WP=AIARS.WEAPONS;
 if(def.aa==null)def.aa=window.PVO?PVO.base(def):Math.round(def.power/25);
 const front=isA?w.front:100-w.front;
 const act=AIARS.pick(curS,att,{vs:'n',front,defAA:def.aa,defStab:def.stability,aggr:C(.45+att.intrigue/200+(AIARS.aggrMult(curS)-1)*.2,.15,.95),dmg:C((def.dmg||0)/20,0,1),months:w.months,allowBomb:att.power>=70&&front>70&&def.power<att.power*.6,allowCiv:true});
 if(!act)return;att.ars[act.w]-=1;
 const f=WP[act.w].f,air=WP[act.w].air,sg=isA?1:-1;
 if(air)def.aa=Math.min(14,def.aa+(window.PVO?PVO.BAL.pvo.adapt:.4)*f);   // противник учится и наращивает ПВО
 if(air&&Math.random()<(window.PVO?PVO.p(def.aa):Math.min(.7,def.aa*.06))){AIARS.learn(curS,act,-.2*f);if(AIARS.learnAA)AIARS.learnAA(curS,.2);return}
 let shift=0,r=0;
 if(act.t==='mil'){shift=2.5*f*.5;def.power=Math.max(1,def.power-.25*f);def.manpower=Math.max(0,def.manpower-.02*f);r=shift/3+.2*f}
 else if(act.t==='infra'){shift=1.5*f*.5;def.infrastructure=C(def.infrastructure-.04*f,.4,3);def.industry=C(def.industry-.03*f,.4,3);def.treasury=Math.max(0,def.treasury*(1-.004*f));r=shift/3+.15*f;
  if(window.InterDep&&AIARS.pickSector){const sa=AIARS.pickSector(curS,att,def,{aggr:C(.45+att.intrigue/200,.15,.95),war:true});if(sa){const R2=InterDep.strike(def,sa.t,f,1,C(def.aa*.02,0,.4));if(R2){act.sec=sa;act.secDrop=R2.gdpDrop;r+=R2.gdpDrop*8;if(Math.random()<.25)ev(W,`💥 ${att.name} бьёт по отрасли «${InterDep.NAMES[R2.main]}» (${def.name}): цепочка поставок просела`)}}}}
 else if(act.t==='pvo'&&window.PVO){const R3=PVO.sead(def,act.w,f);shift=.6*f*.5;def.power=Math.max(1,def.power-.05*f);r=shift/3+(R3.missed?-.1:R3.dmg*.35+(R3.destroyed&&!R3.already?.35:0));if(AIARS.learnAA)AIARS.learnAA(curS,R3.destroyed&&!R3.already?-.4:-.05);if(R3.destroyed&&!R3.already&&Math.random()<.4)ev(W,`📡 ${att.name} выбила ПВО страны ${def.name}: небо открыто`)}
 else{shift=.5*f*.5;def.pop=Math.max(.01,def.pop*(1-.0008*f*(def.shelter||1)));def.stability=C(def.stability-.5*f,5,96);def.morale=C(def.morale-.5*f,15,100);att.relations-=.8*f;r=shift/3+.12*f+(def.stability<42?.15*f:0)-.5}
 def.dmg=C((def.dmg||0)+(act.t==='infra'?.5:act.t==='mil'?.3:act.t==='pvo'?.1:.2)*f,0,20);
 w.score=C(w.score+sg*shift,-100,100);w.front=C(50+w.score/2,0,100);
 AIARS.learn(curS,act,r-.12*f);if(act.sec&&AIARS.learnSector)AIARS.learnSector(curS,act.sec,(act.secDrop||0)*14-.05);
 if(Math.random()<.12)ev(W,`${act.t==='civ'?'🏘':act.t==='infra'?'🏗':'🎯'} ${att.name}: ${AIARS.WN[act.w]} по цели «${AIARS.TN[act.t]}» (${def.name})`);
}
function ev(W,s){W.events.unshift(s);W.events.length=Math.min(W.events.length,80)}
/* Мировая обстановка влияет на рост: война у торговых партнёров и общая «горячность» мира тормозят экономику. */
let worldDrag=0,byNameCur={},curW=null;
/* Госдолг ИИ-страны: на тяжёлой войне лимит долга выше (военные займы и облигации), казна может уходить в минус (дефицит). */
/* Военный долг: 150% ВВП — обычный предел. При критическом истощении армии страна может открыть чрезвычайное финансирование до 1000% ВВП. */
const debtLimit=n=>n.gdp*(n.war?1.5:C(.25+n.stability/220,.35,.68));
const warDebtCeiling=n=>{
 const gdp=Math.max(1,Number(n&&n.gdp)||1);
 if(!n||!n.war)return debtLimit(n||{gdp,stability:50,war:false});
 const war=(curW&&curW.wars||[]).find(w=>w.id===n.war);
 const survival=survivalNow(n,war,byNameCur,curW?curW.month:0);
 // Normal wartime borrowing stays at 150%; only an active survival emergency unlocks 1000%.
 return gdp*(survival?10:1.5);
};
const debtDefaultCeiling=n=>{
 const gdp=Math.max(1,Number(n&&n.gdp)||1);
 if(n&&n.emergencyDebt)return gdp*10;
 return n&&n.war?gdp*1.5:debtLimit(n||{gdp,stability:50,war:false});
};
const emergencyDebtRepaymentCeiling=n=>debtLimit({...n,war:false});
/* Доктрина «воюют армией, а не арсеналом»: ракеты и бомбы только помогают армии и не заменяют её.
   Чем слабее армия (потери, перевес врага, проигрыш на фронте), тем сильнее сеть тянет деньги в армию и мобилизацию
   и тем меньше в арсенал. При угрозе гибели страны добавляется экстренный заём (в пределах военного потолка долга). */
function armyDoctrine(n,w,byName){
  const none={need:0,army:0,mobilize:0,arsenal:0,borrow:0,survival:false};
  if(!n||!n.war||!w)return none;
  const pw=Number(n.power)||0,p0=Math.max(10,Number(n.power0)||pw||10),gap=C(1-pw/p0,0,1);
  const foeName=w.a===n.name?w.b:w.a,foe=byName&&byName[foeName],fp=foe?Math.max(5,Number(foe.power)||5):0;
  const ratio=fp?pw/fp:2,weak=ratio<1?C(1-ratio,0,1):0;
  const sc=w.a===n.name?(Number(w.score)||0):-(Number(w.score)||0),lost=C(-sc/100,0,1);
  const need=C(.5*gap+.3*weak+.4*lost,0,1),survival=lost>.3||gap>.55||ratio<.65;
  return{need,army:.16+.34*need,mobilize:.08+.22*need,arsenal:(ratio<1.25||gap>.15)?.12+.3*need:0,borrow:survival?.3+.3*need:need>.35?.12:0,survival};
}
/* Режим спасения «липкий»: заём сразу поднимает мощь армии, но страна остаётся в режиме ещё 3 месяца войны —
   иначе она тут же «выздоравливала» бы на бумаге и сама гасила только что взятый заём. */
function survivalNow(n,w,byName,month){
  if(!n||!n.war||!w)return false;
  if(armyDoctrine(n,w,byName).survival){n.survUntil=month+3;return true}
  return (n.survUntil||0)>month;
}
function inSurvival(n){return !!curW&&survivalNow(n,(curW.wars||[]).find(x=>x.id===n.war),byNameCur,curW.month)}
function defaultNow(n){
 const W=curW,cut=n.debt*.6;n.debt-=cut;n.treasury=0;n.arrears=0;n.defaults=(n.defaults||0)+1;n.defMonth=W?W.month:0;n.noCredit=(W?W.month:0)+24;
 n.stability=C(n.stability-15,5,96);n.gdp*=.96;n.emergencyDebt=false;n.fx=C((n.fx||100)*1.4,45,700);n.relations-=15;
 if(W)ev(W,`💥 ${n.name} объявила дефолт: ${Math.round(cut)} долга списано, рынки закрыты на 2 года`);
}
function debtService(n){
 if(n.treasury<0){
  const gap=-n.treasury;
  n.debt=(n.debt||0)+gap;
  if(n.war&&curW){const activeWar=(curW.wars||[]).find(w=>w.id===n.war);if(survivalNow(n,activeWar,byNameCur,curW.month)){n.emergencyDebt=true;if((n.lastEmergencyLoanEvent||-99)<curW.month-1){ev(curW,`🆘 ${n.name} автоматически привлекает экстренный кредит ${Math.round(gap)} для покрытия оборонного дефицита (долг ${Math.round(100*n.debt/Math.max(1,n.gdp))}% ВВП)`);n.lastEmergencyLoanEvent=curW.month}}}
  n.arrears=(n.arrears||0)+1;
  n.stability=C(n.stability-.25,5,96);
 }else{
  n.arrears=Math.max(0,(n.arrears||0)-1);
 }
 if(!(n.debt>0))return;
 const dr=n.debt/Math.max(1,n.gdp),rate=.0015+.004*Math.max(0,dr-.3)+(n.war?.001:0)+Math.max(0,50-n.stability)*.00004,it=n.debt*rate;
 n.treasury-=it;
 if(!n.war&&n.treasury>n.gdp*.04){const p=Math.min(n.debt,n.debt*.006+n.treasury*.02);n.debt-=p;n.treasury-=p}
 const normalDebtCeiling=emergencyDebtRepaymentCeiling(n);
 if(n.emergencyDebt&&n.debt<=normalDebtCeiling)n.emergencyDebt=false;
 if(n.arrears>=8||n.debt>debtDefaultCeiling(n)*1.02)defaultNow(n);
}
/* Послевоенное восстановление ИИ-стран: разрыв с прежним пиком ВВП не исчезает сам.
   Пока страна не воюет, она медленно отстраивает инфраструктуру/промышленность и догоняет пик, но не быстрее, чем чинится инфраструктура. */
function recov(n){
 n.infra0??=Math.max(n.infrastructure,.7);n.ind0??=Math.max(n.industry,.7);
 if(n.war)return 0;
 n.dmg=Math.max(0,(n.dmg||0)*.985-.02);
 if(n.treasury>n.gdp*.002){
  if(n.infrastructure<n.infra0)n.infrastructure=Math.min(n.infra0,n.infrastructure+.004);
  if(n.industry<n.ind0)n.industry=Math.min(n.ind0,n.industry+.003);
 }
 const fr=C(.5*(n.infrastructure/n.infra0+n.industry/n.ind0),.3,1),gap=(n.gpeak||n.gdp)/Math.max(1,n.gdp)-1;
 return gap>.002?Math.min(.0035,gap*.025)*fr:0;
}
function economy(n){
 if(window.PVO)PVO.monthly(n,n.treasury>n.gdp*.004);
 n.inflation??=4.5;n.cbRate??=5;n.priceStability??=50;
 const tp=n.tradePartners||[],tpWar=tp.length?tp.filter(x=>byNameCur[x]&&byNameCur[x].war).length/tp.length:0;
 const inflationPressure=(n.fx||100)>125?.00045:(n.fx||100)<90?-.00012:0;
 const diplomacyDrag=window.ECODIP?ECODIP.ai(n):0;
 const growth=C(n.growth-(n.inflation>12?.00018:0)+(n.stability-55)*.000025+n.research*.00008+n.tradePartners.length*.00015-tpWar*Math.min(.0016,tp.length*.0003)-worldDrag+diplomacyDrag-(n.war?.0022+n.exhaustion*.00003+(n.dmg||0)*.00015:0)+recov(n)-R(.001,.0016),-.012,.024);
 n.inflation=C(n.inflation+inflationPressure+(n.war?.12:0)+(n.foodShortage?.18:0)-(n.cbRate-5)*.012,-2,60);n.priceStability=C(n.priceStability+(n.inflation<7?.6:-.35),0,100);
 n.gdp=Math.max(1,n.gdp*(1+growth));n.pop=Math.max(.01,n.pop*(1+C(.00015+(n.stability-55)*.000006-R(0,.00025),-.001,.0008)));
 const income=n.gdp*(.0015+n.industry*.00012),upkeep=n.power*.035+n.gdp*.00045+n.manpower*.018;
 /* Разрешаем уходить в минус (бюджетный дефицит до -5% ВВП) при тяжёлых расходах */
 n.treasury=C(n.treasury+income-upkeep,-n.gdp*.05,n.gdp*.25);debtService(n);
 /* Военные займы ИИ при тяжёлой войне: кредит при дефиците казны, истощении или низком духе; каждый заём ослабляет валюту */
 const surv=inSurvival(n);
 if(n.war&&(n.treasury<n.gdp*.018||n.exhaustion>32||n.morale<48||n.power<25||surv)&&(!n.noCredit||curW.month>=n.noCredit)&&n.debt<warDebtCeiling(n)){
  const emer=Math.min(warDebtCeiling(n)-n.debt,n.gdp*.07);
  if(emer>n.gdp*.002){
   n.debt+=emer;n.treasury+=emer;if(surv)n.emergencyDebt=true;
   n.power=C(n.power+emer*(surv?.16:.14),2,150);
   n.morale=C(n.morale+1.2,15,100);
   n.fx=C((n.fx||100)*1.035,45,950);
   if(curW&&surv){n.survLogM=curW.month;n.survLogAmount=emer}
   else if(curW&&Math.random()<.22)ev(curW,`💳 ${n.name} выпустила военные облигации (+${Math.round(emer)}) из-за тяжёлой войны (долг ${Math.round(100*n.debt/n.gdp)}% ВВП)`);
  }
 }
 if(!window.NN&&n.treasury>n.gdp*.025){
  if(n.war&&n.power<150&&Math.random()<.48){let spend=Math.min(n.treasury*.035,n.gdp*.0018);n.treasury-=spend;n.power=C(n.power+spend*.16,2,150)}
  else if(Math.random()<.22){let s=Math.min(n.treasury*.025,n.gdp*.0012);n.treasury-=s;n.industry=C(n.industry+s/Math.max(100,n.gdp)*.45,.5,3);n.growth=C(n.growth+.000025,.001,.014)}
  else if(Math.random()<.18){let s=Math.min(n.treasury*.02,n.gdp*.001);n.treasury-=s;n.infrastructure=C(n.infrastructure+s/Math.max(100,n.gdp)*.5,.5,3)}
  else if(Math.random()<.12){let s=Math.min(n.treasury*.015,n.gdp*.0008);n.treasury-=s;n.research=C(n.research+s/Math.max(100,n.gdp)*.5,.4,3)}
 }
 if(n.treasury>0&&n.power<Math.min(150,25+n.gdp*.012)){let recruits=Math.min(n.manpower*.025,Math.max(.05,n.pop*.00012));n.power=C(n.power+recruits*(.35+n.industry*.12),2,150);n.manpower=Math.max(0,n.manpower-recruits*.12)}
 n.manpower=C(n.manpower+n.pop*.00008,0,n.pop*.08);n.morale=C(n.morale+(n.treasury>0?.35:-.45)-n.exhaustion*.008,15,100);
 n.stability=C(n.stability+R(-.7,.55)+(n.treasury>n.gdp*.025?.2:0)-n.exhaustion*.012,10,96);
 n.exports=n.gdp*(.0004+n.industry*.00015)+n.tradePartners.length*2;n.imports=n.gdp*(.00025+(n.power>60?.0002:0));
}
/* Курс валюты страны (индекс: 100 = на старте, выше = валюта слабее). Реагирует на войну, потерю ВВП, разрушения и нестабильность. */
function fxStep(n){
 n.fx??=100;
 const h=n.gh||[],g=h.length>3?Math.log(Math.max(1,n.gdp)/Math.max(1,h[h.length-4])):0;
 const lostShare=n.gpeak>0?Math.max(0,1-n.gdp/n.gpeak):0; /* доля потерянного от пика ВВП (в т.ч. из-за потери областей) */
 let x=0;
 if(n.war)x+=.18+.0025*n.exhaustion;
 x+=.005*(n.dmg||0);
 x+=3.5*Math.max(0,-g);
 x+=1.6*lostShare;
 x+=.007*Math.max(0,50-n.stability);
 if(n.treasury<n.gdp*.004)x+=.07;
 x+=.45*Math.max(0,(n.debt||0)/Math.max(1,n.gdp)-.25); /* давление госдолга на курс */
 if(n.defMonth!=null&&curW&&curW.month-n.defMonth<24)x+=.35; /* эффект недавнего дефолта */
 x-=.0025*Math.max(0,n.stability-70)+.65*Math.max(0,g);
 const target=100*Math.exp(C(x,-.18,1.95));
 n.fx=C(n.fx+(target-n.fx)*(n.war?.32:.18)+R(-.35,.35),45,950);
}
function fxIndex(S,code){
 const W=S&&S.aiWorld;if(!W||!window.FXD)return null;
 const ns=W.nations.filter(n=>!n.annexed&&n.fx!=null&&FXD.cur(n.iso)===code);
 if(!ns.length)return null;
 const w=ns.reduce((s,n)=>s+n.gdp,0);return ns.reduce((s,n)=>s+n.fx*n.gdp,0)/w;
}
/* Peaceful reconciliation: old rivalries fade only when both countries are out of war,
   their post-war cooldowns have expired, and neither side keeps an active claim. */
function easeRivalries(W,A){
 const byName=new Map(A.map(n=>[n.name,n]));
 let changed=0;
 for(const a of A){
  for(const [name,raw] of Object.entries(a.rivals||{})){
   const b=byName.get(name),value=Number(raw)||0;
   if(!b||value<=0||a.war||b.war||(a.cooldown||0)>(W.month||0)||(b.cooldown||0)>(W.month||0))continue;
   const ownClaim=a.claims&&a.claims[name],otherClaim=b.claims&&b.claims[a.name];
   const active=claim=>!!claim&&(!Number.isFinite(Number(claim.expires))||Number(claim.expires)>(W.month||0));
   if(active(ownClaim)||active(otherClaim))continue;
   const cooperative=(a.allies||[]).includes(name)||(a.tradePartners||[]).includes(name);
   const next=Math.max(0,value-(cooperative?.6:.18));
   if(next!==value){a.rivals[name]=+next.toFixed(3);changed++}
  }
 }
 return changed;
}
function diplomacy(W,A){
 for(const a of A){a.cooldown=Math.max(0,a.cooldown-1);a.allies=a.allies.filter(x=>A.some(n=>n.name===x));
  const danger=A.filter(b=>b!==a&&!b.annexed).sort((x,y)=>(y.power/Math.max(1,a.power))-(x.power/Math.max(1,a.power)))[0];
  if(danger&&danger.power>a.power*1.35){a.intent='Укрепление обороны';a.warPlan=0;if(Math.random()<.035){a.power=C(a.power+Math.max(.5,a.power*.012),2,150);a.treasury=Math.max(0,a.treasury-a.gdp*.0008);ev(W,`🛡 ${a.name} усиливает оборону из-за угрозы со стороны ${danger.name}`)}}
  else if(a.stability<32){a.intent='Внутренняя стабилизация';a.growth=Math.max(.001,a.growth*.85)}
  else if(a.treasury>a.gdp*.03){a.intent='Экономическое развитие'}
  // Случайность определяет момент переговоров, но не выбирает партнёра вместо стратегии.
  if(Math.random()<.008){const candidate=allianceCandidates(a,A,W)[0];if(candidate){const b=candidate.nation;a.allies.push(b.name);b.allies.push(a.name);a.allyCooldown=W.month+6;b.allyCooldown=Math.max(Number(b.allyCooldown)||0,W.month+3);W.alliances.push({a:a.name,b:b.name,formed:W.month,reason:candidate.sharedRivals?'common-threat':'strategic-balance'});ev(W,`🤝 ${a.name} и ${b.name} заключили стратегический оборонительный союз`);}}
  if(Math.random()<.006){const candidate=tradeCandidates(a,A,W)[0];if(candidate){const b=candidate.nation;a.tradePartners.push(b.name);b.tradePartners.push(a.name);a.tradeCooldown=W.month+3;b.tradeCooldown=Math.max(Number(b.tradeCooldown)||0,W.month+2);ev(W,`🚢 ${a.name} и ${b.name} открыли торговый коридор по взаимной выгоде`);}}
 }
 easeRivalries(W,A);
 if(window.GrandDiplomacy)GrandDiplomacy.monthly(W,A,W.month,ev);
}
function compactClaimRegions(regions,count){
 const valid=(Array.isArray(regions)?regions:[]).filter(r=>r&&r.n);
 const points=valid.filter(r=>Number.isFinite(Number(r.lon))&&Number.isFinite(Number(r.lat)));
 const limit=Math.max(1,Math.min(valid.length,Math.floor(Number(count)||1)));
 if(!points.length)return valid.slice(0,limit).map(r=>r.n);
 const median=values=>{const v=values.slice().sort((x,y)=>x-y),i=Math.floor(v.length/2);return v.length%2?v[i]:(v[i-1]+v[i])/2};
 const distance=(x,y)=>{const lat=(Number(x.lat)+Number(y.lat))*.5*Math.PI/180;return Math.hypot((Number(x.lon)-Number(y.lon))*Math.cos(lat),Number(x.lat)-Number(y.lat))};
 const nearest=points.map(r=>Math.min(...points.filter(x=>x!==r).map(x=>distance(r,x)),Infinity)).filter(Number.isFinite);
 const spacing=nearest.length?median(nearest):0,midLon=median(points.map(r=>Number(r.lon))),midLat=median(points.map(r=>Number(r.lat)));
 const selected=[points.reduce((best,r)=>!best||distance(r,{lon:midLon,lat:midLat})<distance(best,{lon:midLon,lat:midLat})?r:best,null)];
 while(selected.length<limit){
  const candidates=points.filter(r=>!selected.includes(r)).map(r=>({r,d:Math.min(...selected.map(x=>distance(r,x)))})).sort((x,y)=>x.d-y.d||(Number(y.r.p)||0)-(Number(x.r.p)||0));
  if(!candidates.length)break;
  if(spacing>0&&candidates[0].d>spacing*2.6)break;
  selected.push(candidates[0].r);
 }
 return selected.map(r=>r.n);
}
function declare(W,A){
 const live=A.filter(n=>!n.annexed),D=window.GrandDiplomacy&&GrandDiplomacy.ensureWorld(W);
 if(!D)return;
 /* Сдержанность мировой политики: одновременно воюет лишь малая доля стран, а новые войны объявляются не чаще раза в 3 месяца */
 const maxWars=Math.max(1,Math.round(live.length*.03));
 if(W.wars.length>=maxWars)return;
 if(W.lastDeclare!=null&&W.month-W.lastDeclare<2)return;
 for(const a of live){
  if(a.war||a.cooldown||a.exhaustion>30||a.stability<45)continue;
  if((a.debt||0)>a.gdp*.45||(a.fx||100)>160||a.treasury<a.gdp*.03)continue;
  if(Math.random()>.5)continue;                      /* решение о войне не принимается каждый месяц */
  const options=[];
  for(const cr of D.crises){
   if(cr.a!==a.name||cr.expires<=W.month)continue;
   const b=live.find(n=>n.name===cr.b);if(!b||b.war||b.cooldown||a.allies.includes(b.name)||b.allies.includes(a.name))continue;
   const cause={id:cr.cause,severity:cr.severity,detail:cr.detail};
   const allyA=a.allies.reduce((t,x)=>t+(live.find(n=>n.name===x)?.power||0)*.28,0),allyD=b.allies.reduce((t,x)=>t+(live.find(n=>n.name===x)?.power||0)*.32,0);
   const warScore=GrandDiplomacy.score(a,b,cause,{allyA,allyD,month:W.month});
   /* профессиональный расчёт: сила с союзниками, сдерживание, подготовка и тыл */
   const force=((+a.power||1)+allyA)/Math.max(1,(+b.power||1)+allyD);
   if(force<1.15&&(cause.severity||0)<92)continue;        /* не нападаем без явного перевеса */
   if(b.deterUntil&&b.deterUntil>W.month)continue;       /* недавний победитель защищён сдерживанием */
   if(cr.age<6&&(cause.severity||0)<95)continue;         /* сначала время на подготовку, дипломатию и ультиматум */
   if((+a.manpower||0)<(+a.pop||1)*.01)continue;         /* без людских ресурсов войну не начинают */
   const action=GrandDiplomacy.neuralAction(W,a,b,cause,{stage:cr.stage,allyA,allyD,warScore});
   options.push({b,cr,cause,action,warScore,allyA,allyD});
  }
  if(!options.length)continue;
  options.sort((x,y)=>(y.warScore+(y.cr.stage||0)*3)-(x.warScore+(x.cr.stage||0)*3));
  const pick=options[0],{b,cr,cause,action,warScore}=pick;
  if(action==='negotiate'){
   a.rivals[b.name]=Math.max(0,(a.rivals[b.name]||0)-1.5);b.rivals[a.name]=Math.max(0,(b.rivals[a.name]||0)-1.0);cr.severity=Math.max(25,cr.severity-1.2);a.intent=`Переговоры с ${b.name}`;continue;
  }
  if(action==='protest'){cr.stage=Math.max(cr.stage,1);a.intent=`Дипломатический протест: ${b.name}`;continue}
  if(action==='ultimatum'){cr.stage=Math.max(cr.stage,2);cr.ultimatumUntil=cr.ultimatumUntil||W.month+2;a.intent=`Ультиматум ${b.name}`;continue}
  if(action==='prepare'){cr.stage=Math.max(cr.stage,3);a.intent=`Подготовка к возможной войне с ${b.name}`;continue}
  // Даже решение нейросети не может обойти минимальную правовую и военную проверку.
  if(action!=='war'||cr.stage<3||warScore<70)continue;
  const id=`${W.month}:${a.name}:${b.name}`;a.war=b.war=id;W.lastDeclare=W.month;
  const goal=GrandDiplomacy.chooseGoal(W,a,b,cause,{relations:a.relations,warScore});
  const claim=a.claims&&a.claims[b.name],seedRegions=(window.WORLD_SEEDS&&WORLD_SEEDS[b.name])||[];
  /* Территориальная цель может включать от одной до всех областей страны-цели. */
  const availableRegions=seedRegions.filter(x=>x&&x.n);
  const claimCount=goal==='territory'&&availableRegions.length?Math.min(4,1+Math.floor(C(warScore,0,99)/25)):0;
  const claimRegions=goal==='territory'?(claim&&Array.isArray(claim.regions)&&claim.regions.length?claim.regions.slice():compactClaimRegions(availableRegions,claimCount)):[];
  const claimRegion=claimRegions[0]||'';
  W.wars.push({id,a:a.name,b:b.name,started:W.month,months:0,score:0,front:50,lossA:0,lossB:0,goal,goalLabel:GrandDiplomacy.GOALS[goal].label,claimRegion,claimRegions,cause:cause.id,causeLabel:GrandDiplomacy.CAUSES[cause.id].label,reason:cause.detail,joinedA:[],joinedB:[]});
  cr.expires=W.month; a.rivals[b.name]=Math.max(a.rivals[b.name]||0,45);b.rivals[a.name]=Math.max(b.rivals[a.name]||0,45);
  ev(W,`⚔️ ${a.name} объявила войну ${b.name}. Основание: ${GrandDiplomacy.CAUSES[cause.id].label}. Причина: ${cause.detail}. Цель войны: ${GrandDiplomacy.GOALS[goal].label}${claimRegions.length?` (${claimRegions.length} областей: ${claimRegions.slice(0,4).join(', ')}${claimRegions.length>4?'…':''})`:''}. Оценка готовности: ${Math.round(warScore)}/100.`);
 }
}
function fight(W,w,a,b,A){
 w.months++;for(const [side,allyNames] of [['A',a.allies],['B',b.allies]])if(w.months>=2){let joined=w['joined'+side];for(const name of allyNames){let x=A.find(n=>n.name===name);if(x&&!x.war&&!joined.includes(name)&&Math.random()<(side==='A'?.22:.3)){joined.push(name);x.war=w.id;ev(W,`🛡 ${name} вступила в войну на стороне ${side==='A'?a.name:b.name}`)}}}
 const aid=w.joinedA.reduce((s,x)=>s+(A.find(n=>n.name===x)?.power||0)*.3,0),bid=w.joinedB.reduce((s,x)=>s+(A.find(n=>n.name===x)?.power||0)*.35,0);
 const sa=C(100-a.exhaustion*.55-(a.treasury<a.gdp*.004?25:0)+a.infrastructure*4+a.industry*3+(a.manpower< a.pop*.008?-18:0),12,115),sb=C(100-b.exhaustion*.55-(b.treasury<b.gdp*.004?25:0)+b.infrastructure*4+b.industry*3+(b.manpower< b.pop*.008?-18:0),12,115);
 const atk=a.power*(.65+a.morale/180)*sa/100+aid,def=b.power*(.72+b.morale/170)*sb/100+bid+R(0,b.infrastructure*3);
 let delta=C((atk-def)/Math.max(30,atk+def)*24+R(-2.5,2.5),-9,9);
 const occupations=Object.entries(W.regionOccupation||{}),occupiedA=occupations.filter(([key,holder])=>key.startsWith(w.b+'|')&&holder===w.a).length,occupiedB=occupations.filter(([key,holder])=>key.startsWith(w.a+'|')&&holder===w.b).length;
 delta=C(delta+C((occupiedA-occupiedB)*.45,-2.5,2.5),-9,9);w.score=C(w.score+delta,-100,100);w.front=C(50+w.score/2,0,100);
 strike(W,w,a,b,true);strike(W,w,b,a,false);
 let la=Math.max(.05,def/Math.max(1,atk)*.32)*R(.7,1.3),lb=Math.max(.05,atk/Math.max(1,def)*.32)*R(.7,1.3);a.power=Math.max(1,a.power-la);b.power=Math.max(1,b.power-lb);w.lossA+=la;w.lossB+=lb;
 a.treasury=Math.max(0,a.treasury-a.gdp*.0028-la*.3);b.treasury=Math.max(0,b.treasury-b.gdp*.0022-lb*.3);a.exhaustion=C(a.exhaustion+1.15,0,100);b.exhaustion=C(b.exhaustion+.95,0,100);
 w.supplyA=sa;w.supplyB=sb;w.encirclementA=w.encirclementA||0;w.encirclementB=w.encirclementB||0;if(w.front>72&&sa>60&&Math.random()<.16)w.encirclementB=C(w.encirclementB+1,0,5);else if(w.front<55)w.encirclementB=Math.max(0,w.encirclementB-1);if(w.front<28&&sb>60&&Math.random()<.16)w.encirclementA=C(w.encirclementA+1,0,5);else if(w.front>45)w.encirclementA=Math.max(0,w.encirclementA-1);if(w.encirclementA>=4)w.score=C(w.score-9,-100,100);if(w.encirclementB>=4)w.score=C(w.score+9,-100,100);if(w.months%4===0)ev(W,`🪖 Фронт ${a.name}—${b.name}: контроль ${Math.round(w.front)}%, снабжение ${Math.round(sa)}/${Math.round(sb)}%, окружение ${w.encirclementA}/${w.encirclementB}`);
}
function peace(W,w,a,b,A){
 const occupations=W.regionOccupation||{},entries=Object.entries(occupations);
 const occupiedA=entries.filter(([key,holder])=>key.startsWith(w.b+'|')&&holder===w.a).length,occupiedB=entries.filter(([key,holder])=>key.startsWith(w.a+'|')&&holder===w.b).length;
 w.score=C(w.score+(occupiedA-occupiedB)*4,-100,100);
 let win=w.score>=0?a:b,lose=win===a?b:a,margin=Math.abs(w.score),share=C(.06+margin/500+R(0,.04),.05,.28);
 entries.forEach(([key,holder])=>{
  const country=key.slice(0,key.indexOf('|'));
  if(country!==w.a&&country!==w.b)return;
  if(margin>18&&country===lose.name&&holder===win.name)W.regionOwners[key]=holder;
  delete occupations[key];
 });
 if(margin>18){let g=lose.gdp*share;win.gdp+=g*.72;lose.gdp-=g;lose.gpeak=Math.max(lose.gdp,(lose.gpeak||lose.gdp)*(1-share));win.gpeak=Math.max(win.gpeak||0,win.gdp);win.treasury+=Math.min(lose.treasury*.18,win.gdp*.025);lose.treasury*=.82;lose.pop*=1-share*.12;lose.stability=C(lose.stability-8-margin*.08,5,95);lose.relations-=12;win.relations+=5;lose.dmg=(lose.dmg||0)+share*40;lose.industry=C(lose.industry*(1-share*.5),.3,3);lose.infrastructure=C(lose.infrastructure*(1-share*.4),.3,3);lose.fx=C((lose.fx||100)*(1.25+share*2),45,950);lose.exhaustion=C(lose.exhaustion+share*50,0,100);win.deterUntil=W.month+(margin>40?18:12);
  const goalHit=win===a&&(w.goal==='regime'||w.goal==='territory');
  if(goalHit&&w.goal==='regime'&&margin>=30){
   const prev=GrandDiplomacy.applyRegimeChange(W,lose,win,W.month);
   ev(W,`🏛 В ${lose.name} сменилась власть: ${win.name} привела к власти дружественное правительство (${prev} → ${lose.ideology}).`);
  }else if(margin>65&&win.power>lose.power*1.45&&Math.random()<(goalHit&&w.goal==='territory'?.42:.28)){lose.annexed=true;lose.owner=win.name;W.owners[lose.name]=win.name;win.pop+=lose.pop;win.gdp+=lose.gdp;ev(W,`🏴 ${win.name} полностью аннексировала ${lose.name}`)}
  else{W.owners[lose.name+':occupied']=win.name;
   const seedsL=(window.WORLD_SEEDS&&WORLD_SEEDS[lose.name])||[],freeL=seedsL.filter(x=>!W.regionOwners[lose.name+'|'+x.n]);
   const requested=(goalHit&&w.goal==='territory'&&Array.isArray(w.claimRegions)&&w.claimRegions.length)?w.claimRegions:(goalHit&&w.goal==='territory'&&w.claimRegion?[w.claimRegion]:[]);
   const takenRegions=requested.length?requested.filter(n=>seedsL.some(x=>x.n===n)&&!W.regionOwners[lose.name+'|'+n]):(freeL.length?[freeL[Math.floor(Math.random()*freeL.length)].n]:[]);
   takenRegions.forEach(region=>{W.regionOwners[lose.name+'|'+region]=win.name});
   if(takenRegions.length){lose.lostRegions=lose.lostRegions||[];takenRegions.forEach(region=>lose.lostRegions.push({region,to:win.name,month:W.month}));ev(W,`🗺 ${win.name} получила ${takenRegions.length} областей страны ${lose.name}: ${takenRegions.slice(0,6).join(', ')}${takenRegions.length>6?'…':''}`)}
   else ev(W,`🗺 ${win.name} навязала ${lose.name} территориальные уступки`)}
 }else ev(W,`🕊 ${a.name} и ${b.name} подписали мир без решающей победы`);
 try{GrandDiplomacy.goalOutcome(W,a,win===a&&margin>18?(w.goal==='tribute'?.6:1)+margin/150:-1)}catch(e){}
 if(w.goal==='regime'&&win===a&&margin<30)ev(W,`🏛 ${a.name} не смогла сменить власть в ${b.name}: перевес слишком мал`);
 if(margin>18){lose.claims=lose.claims||{};lose.claims[win.name]={severity:C(68+margin*.15,68,90),expires:W.month+48,detail:'Требование пересмотра территориальных уступок'};ev(W,`🗺 ${lose.name} сохраняет территориальную претензию к ${win.name} после мирного договора`)}
 [a,b,...w.joinedA.map(x=>A.find(n=>n.name===x)),...w.joinedB.map(x=>A.find(n=>n.name===x))].filter(Boolean).forEach(n=>{n.war=null;n.cooldown=n===lose&&margin>18?48:30;n.exhaustion=C(n.exhaustion-18,0,100);n.morale=C(n.morale+(n===win?8:-8),15,100)});
 ev(W,`📜 Мирный договор: ${win.name} получила преимущество, ${lose.name} принимает условия капитуляции/уступок. Потери армий: ${Math.round(w.lossA)} / ${Math.round(w.lossB)}`);
}

/* ================= СТРАТЕГИЧЕСКИЙ МОЗГ СТРАНЫ (нейросеть) =================
   Каждый месяц каждая страна смотрит на своё состояние и выбирает ОДНО из 12 действий: развитие экономики, промышленность,
   инфраструктура, наука, армия, ПВО, производство оружия, стабилизация, союз, торговля, мобилизация, мир.
   Сеть общая для всех стран (у каждой своё состояние на входе) и учится по настоящему результату: рост «оценки состояния»
   страны (ВВП, стабильность, мощь, казна, потери войны). Так страны со временем сами находят, что работает. */
const ACTS=['economy','industry','infra','research','army','aa','arsenal','stabilize','ally','trade','mobilize','peace','borrow','repay','rate','reserves','stabilizePrices'];
const ACT_RU={economy:'бизнес-климат',industry:'промышленность',infra:'инфраструктура',research:'наука',army:'армия',aa:'ПВО',arsenal:'оружие',stabilize:'стабилизация',ally:'союзы',trade:'торговля',mobilize:'мобилизация',peace:'мир',borrow:'заём',repay:'погашение долга',rate:'борьба с инфляцией',reserves:'банковские резервы',stabilizePrices:'стабилизация цен'};
const SIN=25,SNH=30,SOUT=ACTS.length,SPRIOR=[.3,.25,.2,.2,.15,.1,.1,.1,.1,.2,0,0,0,0,.12,.08,.1];
const med=a=>{const v=a.map(n=>n.gdp).sort((x,y)=>x-y);return v[v.length>>1]||1};
/* Оценка состояния страны. Главный вес — ВВП: нейросеть получает награду прежде всего за рост экономики. */
function value(n){return Math.log(Math.max(1,n.gdp))*7+n.stability/25+n.power/50+C(n.treasury/Math.max(1,n.gdp),0,.3)*10+Math.log(Math.max(.01,n.pop))*.5-n.exhaustion/40-(n.dmg||0)/8-C((n.debt||0)/Math.max(1,n.gdp),0,1.5)*12}
/* «Взгляд на мир»: общая картина, которую видит каждая страна (считается раз в месяц). */
function worldView(A){
 const live=A.filter(n=>!n.annexed),N=Math.max(1,live.length);
 const g3=n=>{const h=n.gh||[];return h.length>3?Math.log(Math.max(1,n.gdp)/Math.max(1,h[h.length-4])):0};
 const gs=live.map(g3).sort((a,b)=>a-b),gdps=live.map(n=>n.gdp).sort((a,b)=>a-b);
 return{atWar:live.filter(n=>n.war).length/N,growth:gs[gs.length>>1]||0,gdps,N,byName:Object.fromEntries(live.map(n=>[n.name,n])),g3};
}
function allianceCandidates(n,A,W){
 if(!n||n.war||(n.allyCooldown||0)>(W.month||0)||!Array.isArray(n.allies)||n.allies.length>=4)return[];
 const rivals=Object.entries(n.rivals||{}).filter(([,v])=>Number(v)>=20).map(([name])=>name);
 return A.filter(b=>b!==n&&!b.annexed&&!b.war&&Array.isArray(b.allies)&&b.allies.length<4&&
  !n.allies.includes(b.name)&&!b.allies.includes(n.name)&&Number(b.rivals&&b.rivals[n.name]||0)<45)
  .map(b=>{
   const shared=rivals.filter(name=>name!==b.name&&Number(b.rivals&&b.rivals[name]||0)>=20).length;
   const relation=(Number(n.relations)||0)+(Number(b.relations)||0);
   const balance=20-Math.min(30,Math.abs(Math.log((Math.max(1,Number(n.power)||1))/(Math.max(1,Number(b.power)||1))))*12);
   const hasReason=shared>0||relation>=35||(balance>16&&(Number(n.stability)<45||Number(b.stability)<45));
   const score=balance+C(relation*.16,-12,12)+Math.min(2,shared)*18+
    (b.allies.length<2?4:0)+(Math.abs((Number(n.gdp)||1)-(Number(b.gdp)||1))/Math.max(1,Number(n.gdp)||1)<.5?3:0);
   return{nation:b,score,sharedRivals:shared,hasReason};
  }).filter(x=>x.hasReason&&x.score>=15).sort((a,b)=>b.score-a.score);
}
function tradeCandidates(n,A,W){
 if(!n||n.war||(n.tradeCooldown||0)>(W.month||0)||!Array.isArray(n.tradePartners)||n.tradePartners.length>=8)return[];
 return A.filter(b=>b!==n&&!b.annexed&&!b.war&&Array.isArray(b.tradePartners)&&b.tradePartners.length<8&&
  !n.tradePartners.includes(b.name)&&!b.tradePartners.includes(n.name)&&
  Number(n.rivals&&n.rivals[b.name]||0)<65&&Number(b.rivals&&b.rivals[n.name]||0)<65)
  .map(b=>{
   const exports=Number(n.exports)||0,imports=Number(n.imports)||0;
   const partnerExports=Number(b.exports)||0,partnerImports=Number(b.imports)||0;
   const complement=Math.min(20,5*(partnerExports/Math.max(1,imports)+exports/Math.max(1,partnerImports)));
   const industryFit=Math.min(12,Math.abs((Number(n.industry)||1)-(Number(b.industry)||1))*7);
   const relation=C(((Number(n.relations)||0)+(Number(b.relations)||0))*.12,-10,10);
   const hasValue=complement>=16||industryFit>=5||relation>=8;
   const score=12+complement+industryFit+relation+(b.tradePartners.length<4?3:0);
   return{nation:b,score,hasValue};
  }).filter(x=>x.hasValue&&x.score>=28).sort((a,b)=>b.score-a.score);
}
function sfeat(W,n,A,m,wv){
 const danger=A.reduce((b,x)=>x!==n&&!x.annexed&&x.power>b?x.power:b,0);
 wv||=worldView(A);
 const rank=wv.gdps.length?wv.gdps.filter(g=>g<n.gdp).length/wv.gdps.length:.5;
 const tp=n.tradePartners||[],tpWar=tp.length?tp.filter(x=>wv.byName[x]&&wv.byName[x].war).length/tp.length:0;
 const alWar=n.allies.length?n.allies.filter(x=>wv.byName[x]&&wv.byName[x].war).length/n.allies.length:0;
 return [C(Math.log(Math.max(1,n.gdp)/m)/3,-1,1),C(n.treasury/Math.max(1,n.gdp)*30,0,1),n.stability/100,C(n.power/150,0,1),n.war?1:0,C(danger/Math.max(5,n.power)/3,0,1),n.exhaustion/100,
  C((n.aa||0)/14,0,1),C(n.manpower/Math.max(.01,n.pop*.08),0,1),C(n.allies.length/4,0,1),n.morale/100,C((n.dmg||0)/20,0,1),1,
  /* новое: экономика и мир вокруг */
  C(Math.log(Math.max(1,n.gdp)/Math.max(1,n.gdp0||n.gdp)),-1,1),      // рост/падение ВВП с начала игры
  C(wv.g3(n)*12,-1,1),                                                  // свой рост за 3 месяца
  C((wv.g3(n)-wv.growth)*12,-1,1),                                      // мой рост лучше или хуже мирового
  wv.atWar,                                                             // доля стран мира, ведущих войну
  C(wv.growth*12,-1,1),                                                 // мировой рост
  rank,                                                                 // место среди экономик
  C(tp.length/8,0,1),tpWar+alWar*.5,                                    // торговля и «война у партнёров»
  C((n.debt||0)/Math.max(1,n.gdp)/.8,0,1),C(1-(n.debt||0)/Math.max(1,debtLimit(n)),0,1),C((n.inflation||0)/30,0,1),C((n.cbRate||5)/18,0,1)   // долг, инфляция и ставка ЦБ
 ].map(v=>+v.toFixed(3));
}
function epsS(b){return Math.max(.05,.3*Math.exp(-b.steps/30000))}
function think(W,n,A,m,wv){
 if(!window.NN||window.NN.off||!W.brain)return;
 const B=W.brain,net=NN.get(B,'nn',SIN,SNH,SOUT,SPRIOR),x=sfeat(W,n,A,m,wv),v=value(n);
 /* 1) учимся на итоге прошлого решения: r = рост оценки состояния; цель = r + γ·max Q(новое состояние) */
 if(n.last&&n.last.x){const q2=NN.predict(net,x),r=C((v-n.last.v)*4,-2,2),t=r+.9*Math.max(...q2);
  NN.train(net,n.last.x,n.last.k,t,.03);NN.remember(B.mem,{x:n.last.x,k:n.last.k,t:+t.toFixed(3)},120);NN.replay(net,B.mem,2,.015);
  const st=B.stat[ACTS[n.last.k]]||(B.stat[ACTS[n.last.k]]={n:0,r:0});st.n++;st.r+=r;B.avg=B.avg*.998+r*.002;B.steps++}
 /* 2) допустимые действия и бюджет */
 const s=Math.min(n.treasury*.025,n.gdp*.0012),rich=s>=.5,peaceW=n.war?W.wars.find(w=>w.id===n.war):null;
 const allyOptions=allianceCandidates(n,A,W),tradeOptions=tradeCandidates(n,A,W);
 const surv0=survivalNow(n,peaceW,wv.byName,W.month);   // страна спасает себя: долг не гасит
 const ok=i=>{const a=ACTS[i];
  if(a==='borrow')return(!n.noCredit||W.month>=n.noCredit)&&n.debt<warDebtCeiling(n)*.995&&n.treasury<n.gdp*.22;
  if(a==='repay')return n.debt>0&&n.treasury>n.gdp*.004&&!surv0;
  if(a==='mobilize'||a==='peace')return !!peaceW&&(a==='mobilize'?n.manpower>.05:peaceW.months>=2&&!peaceW.peaceReq);
  if(a==='rate')return (n.inflation||0)>8&&n.cbRate<15;
  if(a==='reserves')return (n.inflation||0)>12&&n.cbRate>=8;
  if(a==='stabilizePrices')return (n.inflation||0)>9&&n.treasury>n.gdp*.012;
  if(a==='ally')return allyOptions.length>0;
  if(a==='trade')return tradeOptions.length>0;
  return rich};
 const q=NN.predict(net,x).slice();
 // Стратегический слой поверх обучения: ИИ проверяет финансовые риски и угрозы,
 // чтобы нейросеть не выбирала красивое, но саморазрушительное решение.
 const debtR=(n.debt||0)/Math.max(1,n.gdp),cashR=n.treasury/Math.max(1,n.gdp),infl=n.inflation||0;
 if(debtR>.35){q[13]+=.22+Math.min(.55,(debtR-.35)*.8);q[0]+=.08}
 if(debtR>.65)q[13]+=.35;
 if(cashR<.018&&(!n.noCredit||W.month>=n.noCredit)&&n.debt<warDebtCeiling(n)*.97)q[12]+=.36;
 if(cashR<.004){q[0]+=.18;q[1]-=.12;q[4]-=.08}
 if(infl>10){q[14]+=.18+Math.min(.4,(infl-10)*.025);q[15]+=.1;q[16]+=.12}
 if(n.war){
   if(n.manpower<Math.max(2,n.pop*.012))q[10]+=.32;
   if(n.exhaustion>28)q[10]+=.12;
   if(n.morale<42)q[7]+=.18;
   if(peaceW&&peaceW.months>=7&&(n.exhaustion>72||(n.treasury<n.gdp*.001&&n.morale<28)||(((peaceW.a===n.name&&peaceW.score < -58)||(peaceW.b===n.name&&peaceW.score > 58))&&n.exhaustion>58)))q[11]+=.16;
   if((n.aa||0)<2)q[5]+=.14;
   const D=armyDoctrine(n,peaceW,wv.byName);   // армия важнее арсенала
   q[4]+=D.army;q[10]+=D.mobilize;q[6]-=D.arsenal;q[12]+=Math.max(D.borrow,surv0?.3+.3*D.need:0);
 }else{
   const danger=A.filter(b=>b!==n&&!b.annexed&&!b.war).sort((a,b)=>b.power-a.power)[0];
   if(danger&&danger.power>n.power*1.45&&n.stability>35){q[5]+=.16;q[4]+=.12;q[9]+=.08}
   if(n.stability<38)q[7]+=.3;
 }
 if(n.industry<.75&&cashR>.02)q[1]+=.16;
 if(n.infrastructure<.7&&cashR>.02)q[2]+=.12;
 const k=NN.choose(q,ok,epsS(B));
 n.last=k<0?null:{x,k,v};if(k<0)return;
 const a=ACTS[k];n.intent=({borrow:'Берёт заём',repay:'Гасит долг',economy:'Экономическое развитие',industry:'Наращивает промышленность',infra:'Строит инфраструктуру',research:'Вкладывается в науку',army:'Усиливает армию',aa:'Строит ПВО',arsenal:'Производит оружие',stabilize:'Внутренняя стабилизация',ally:'Ищет союзников',trade:'Расширяет торговлю',mobilize:'Мобилизация',peace:'Добивается мира'})[a];
 const g=Math.max(100,n.gdp);
 switch(a){
  case'rate':n.cbRate=C(n.cbRate+1,2,16);n.inflation=C(n.inflation-.45,0,60);n.growth=C(n.growth-.00008,-.01,.014);n.intent='Повышает ставку для борьбы с инфляцией';break;
  case'reserves':n.cbRate=C(n.cbRate+.5,2,16);n.inflation=C(n.inflation-.3,0,60);n.treasury-=s*.35;n.intent='Ужесточает банковские резервы';break;
  case'stabilizePrices':n.treasury-=Math.min(s,g*.001);n.inflation=C(n.inflation-.65,0,60);n.priceStability=C(n.priceStability+4,0,100);n.intent='Стабилизирует цены и снабжение';break;
  case'economy':n.treasury-=s*.6;n.growth=C(n.growth+.00006,.001,.014);n.stability=C(n.stability+.15,10,96);break;
  case'industry':n.treasury-=s;n.industry=C(n.industry+s/g*.45,.5,3);n.growth=C(n.growth+.000025,.001,.014);break;
  case'infra':n.treasury-=s;n.infrastructure=C(n.infrastructure+s/g*.5,.5,3);break;
  case'research':n.treasury-=s;n.research=C(n.research+s/g*.5,.4,3);break;
  case'army':n.treasury-=s;n.power=C(n.power+s*.16,2,150);break;
  case'aa':n.treasury-=s;n.aa=Math.min(14,(n.aa||0)+.35);break;
  case'arsenal':n.treasury-=s;if(window.AIARS&&curS)AIARS.produce(curS,n,C(s/(g*.0006),.5,4));else n.power=C(n.power+s*.08,2,150);break;
  case'stabilize':n.treasury-=s;n.stability=C(n.stability+1.2,10,96);n.exhaustion=C(n.exhaustion-1,0,100);break;
  case'ally':{const candidate=allyOptions[0];
   if(candidate){const b=candidate.nation;n.allies.push(b.name);b.allies.push(n.name);n.allyCooldown=W.month+6;b.allyCooldown=Math.max(Number(b.allyCooldown)||0,W.month+3);W.alliances.push({a:n.name,b:b.name,formed:W.month,reason:candidate.sharedRivals?'common-threat':'strategic-balance'});ev(W,`🤝 ${n.name} и ${b.name} заключили стратегический союз`)}break}
  case'trade':{const candidate=tradeOptions[0];
   if(candidate){const b=candidate.nation;n.tradePartners.push(b.name);b.tradePartners.push(n.name);n.tradeCooldown=W.month+3;b.tradeCooldown=Math.max(Number(b.tradeCooldown)||0,W.month+2);ev(W,`🚢 ${n.name} и ${b.name} открыли торговый коридор`)}break}
  case'mobilize':{const r=Math.min(n.manpower*.05,2);n.power=C(n.power+r,2,150);n.manpower=Math.max(0,n.manpower-r*.5);n.morale=C(n.morale-1.5,15,100);n.exhaustion=C(n.exhaustion+1,0,100);break}
  case'borrow':{const amt=Math.min(warDebtCeiling(n)-n.debt,n.gdp*(n.war?.05:.02),n.gdp*.2-n.treasury);
   if(amt>n.gdp*.002){n.debt+=amt;n.treasury+=amt;if(surv0)n.emergencyDebt=true;
    if(n.war){n.power=C(n.power+amt*.15,2,150);n.morale=C(n.morale+1,15,100);if(surv0){if((n.lastEmergencyLoanEvent||-99)<W.month-1){ev(W,`🆘 ${n.name} берёт экстренный заём ${Math.round(amt)} для спасения фронта (долг ${Math.round(100*n.debt/n.gdp)}% ВВП)`);n.lastEmergencyLoanEvent=W.month}}else if(Math.random()<.2)ev(W,`💳 ${n.name} берёт заём ${Math.round(amt)} на войну (долг ${Math.round(100*n.debt/n.gdp)}% ВВП)`)}
    else if(Math.random()<.05)ev(W,`💳 ${n.name} берёт заём ${Math.round(amt)} на развитие`)}
   break}
  case'repay':{const p=Math.min(n.debt,n.treasury*.5);n.debt-=p;n.treasury-=p;break}
  case'peace':if(peaceW)peaceW.peaceReq=true;break;
 }
}
function brainStats(W){
 const B=W.brain;if(!B)return null;
 const rows=Object.keys(B.stat).map(k=>({k,n:B.stat[k].n,avg:B.stat[k].r/Math.max(1,B.stat[k].n)})).filter(x=>x.n>=20);
 const tot=rows.reduce((a,x)=>a+x.n,0)||1;
 return{steps:B.steps,eps:epsS(B),avg:B.avg,rows:rows.sort((a,b)=>b.n-a.n),tot,coverage:Math.round(100*rows.length/ACTS.length)};
}
function tick(S){
 curS=S;init(S);let W=S.aiWorld;if(!W)return;W.month++;curW=W;let A=W.nations.filter(n=>!n.annexed&&!n.human);byNameCur=Object.fromEntries(A.map(n=>[n.name,n]));worldDrag=.0012*A.filter(n=>n.war).length/Math.max(1,A.length);const __g0=new Map(A.map(n=>[n,n.gdp]));A.forEach(economy);if(window.SystemicSim)A.forEach(n=>{try{SystemicSim.tickNation(n)}catch(e){console.warn('AI systemic economy',e)}});if(window.InterDep)A.forEach(n=>{try{InterDep.tickNation(n,!!n.war)}catch(e){console.warn('AI interdep',e)}});A.forEach(fxStep);if(window.AIARS)A.forEach(n=>{try{AIARS.stock(n,!!n.war,S)}catch(e){}});if(window.AIRES&&W.month%3===0){try{AIRES.updatePrices(S)}catch(e){}}if(window.PopAI)A.forEach(n=>{try{PopAI.tickNation(S,n)}catch(e){}});if(window.EconCore)A.forEach(n=>{try{EconCore.settleNation(n,__g0.get(n),!!n.war)}catch(e){console.warn('AI arbiter',e)}});
 W.nations.forEach(n=>{if(n.annexed)return;(n.gh||(n.gh=[])).push(Math.round(n.gdp*100)/100);if(n.gh.length>13)n.gh.shift();if(n.gdp>(n.gpeak||0))n.gpeak=n.gdp});
 {const m=med(A),wv=worldView(A);W.view={atWar:+wv.atWar.toFixed(3),growth:+wv.growth.toFixed(4)};A.forEach(n=>think(W,n,A,m,wv))}diplomacy(W,A);declare(W,A);
 W.wars=W.wars.filter(w=>{let a=W.nations.find(n=>n.name===w.a),b=W.nations.find(n=>n.name===w.b);if(!a||!b||a.annexed||b.annexed){if(a)a.war=null;if(b)b.war=null;return false}
 fight(W,w,a,b,A);const tired=w.months>=8&&((a.exhaustion>78&&b.exhaustion>68)||(b.exhaustion>78&&a.exhaustion>68)||((a.treasury<a.gdp*.001&&a.morale<25)&&(b.treasury<b.gdp*.001&&b.morale<25)));if(!tired&&!(w.peaceReq&&w.months>=7)&&(w.months<6||(w.months<12&&Math.abs(w.score)<22)||(w.months<24&&Math.abs(w.score)<42&&a.treasury>a.gdp*.001&&b.treasury>b.gdp*.001)&&w.encirclementA<5&&w.encirclementB<5))return true;
 peace(W,w,a,b,A);return false});
 if(W.month%12===0)ev(W,'📊 Годовой обзор: экономики, промышленность, резервы и торговля продолжают развиваться.');
 A.forEach(n=>{const war=n.war&&(W.wars||[]).find(w=>w.id===n.war);if(war&&survivalNow(n,war,byNameCur,W.month)&&(n.lastEmergencyEventMonth==null||W.month-n.lastEmergencyEventMonth>=2)){n.lastEmergencyEventMonth=W.month;ev(W,`🆘 ${n.name} берёт экстренный заём на оборону (+${Math.round(n.survLogAmount||0)}): фронт под угрозой, армия получает финансирование (долг ${Math.round(100*(n.debt||0)/Math.max(1,n.gdp))}% ВВП)`)}});
 W.events.length=Math.min(W.events.length,80);
}
function exportData(format){
 let W=window.__activeGameState?.aiWorld;if(!W)return alert('Откройте вкладку дипломатии перед экспортом.');
 let data,name,type;if(format==='csv'){let cols=['name','iso','pop','gdp0','gdp','debt','power','stability','treasury','manpower','morale','exhaustion','industry','infrastructure','research','exports','imports','owner','annexed'];data=[cols.join(';'),...W.nations.map(n=>cols.map(k=>String(n[k]??'').replace(/;/g,',')).join(';'))].join('\n');name='world-nations.csv';type='text/csv;charset=utf-8'}else{data=JSON.stringify(W,null,2);name='world-ai-export.json';type='application/json'}
 let blob=new Blob(['\ufeff',data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function brainPanel(W){
 const b=brainStats(W);if(!b||!b.steps)return `<div class="mini"><b>🧠 Нейросеть стран</b><small class="muted">Страны только начинают копить опыт.</small></div>`;
 const top=b.rows.slice(0,5).map(x=>`${ACT_RU[x.k]} ${Math.round(100*x.n/b.tot)}% (${x.avg>=0?'+':''}${x.avg.toFixed(2)})`).join(' · ');
 return `<div class="mini" style="margin-bottom:8px"><b>🧠 Нейросеть стран учится</b><small class="muted">Принято решений: <b>${b.steps.toLocaleString('ru-RU')}</b> · исследует новое: ${Math.round(b.eps*100)}% · освоено действий: ${b.coverage}% из ${ACTS.length}<br>Чаще всего выбирают (в скобках — средняя польза): ${top||'копят опыт'}</small></div>`;
}
function panel(S){
 init(S);let W=S.aiWorld;window.__activeGameState=S;let top=[...W.nations].filter(n=>!n.annexed).sort((a,b)=>b.gdp-a.gdp).slice(0,8);
 let wars=W.wars.map(w=>`<div class="mini"><b>⚔️ ${w.a} — ${w.b}</b><br><small class="muted">Основание: ${w.causeLabel||'не указано'} · ${w.reason||''}</small><br>Контроль фронта: ${Math.round(w.front)}% · месяц войны: ${w.months}<br>Снабжение: ${Math.round(w.supplyA||0)}% / ${Math.round(w.supplyB||0)}% · окружение: ${w.encirclementA||0} / ${w.encirclementB||0}<br>Потери: ${Math.round(w.lossA)} / ${Math.round(w.lossB)}</div>`).join('');
 const crises=(W.diplomacy&&W.diplomacy.crises||[]).filter(c=>c.expires>W.month).sort((a,b)=>b.severity-a.severity).slice(0,12).map(c=>`<div class="mini"><b>${c.a} — ${c.b}</b><br>${window.GrandDiplomacy?.CAUSES[c.cause]?.label||c.cause} · стадия ${c.stage}/3 · напряжённость ${Math.round(c.severity)}/100<br><small class="muted">${c.detail||''}</small></div>`).join('');
 return `<section class="panel wide"><h2>🌐 Умный мировой ИИ</h2><p class="muted">Государств ИИ: ${W.nations.filter(n=>!n.human).length} · независимых: ${W.nations.filter(n=>!n.annexed).length} · союзов: ${W.alliances.length} · войн: ${W.wars.length} · дипломатических кризисов: ${(W.diplomacy&&W.diplomacy.crises||[]).filter(c=>c.expires>W.month).length} · месяц: ${W.month}</p><div class="row"><button onclick="NationsAI.export('json')">⬇ Экспорт мира JSON</button><button onclick="NationsAI.export('csv')">⬇ Экспорт стран CSV</button></div>${brainPanel(W)}<h3>🏭 Сильнейшие экономики и армии</h3><div class="cards">${top.map(n=>`<div class="mini"><b>${n.name}</b><br><small class="muted">Стратегия: ${n.intent||'развитие экономики'}</small><br>ВВП: ${Math.round(n.gdp).toLocaleString('ru-RU')} · армия: ${Math.round(n.power)}<br>Казна: ${Math.round(n.treasury)} · резервы: ${Math.round(n.manpower)}<br>Мораль: ${Math.round(n.morale)}% · промышленность: ${n.industry.toFixed(1)}</div>`).join('')}</div><h3>🌐 Международные кризисы</h3><div class="cards">${crises||'<p class="muted">Активных дипломатических кризисов нет.</p>'}</div><h3>⚔️ Военные кампании</h3><div class="cards">${wars||'<p class="muted">Активных войн нет.</p>'}</div><h3>📰 Мировые события</h3><div class="feed">${W.events.slice(0,14).map(e=>`<div>${e}</div>`).join('')||'<span class="muted">Мирная обстановка.</span>'}</div></section>`;
}
/* ================= ТАБЛИЦА: КАК ИЗМЕНИЛАСЬ ЭКОНОМИКА КАЖДОЙ СТРАНЫ С НАЧАЛА ИГРЫ ================= */
let econSort='gain';
const pc=(v,d=1)=>v==null||!isFinite(v)?'—':(v>=0?'+':'−')+Math.abs(v).toFixed(d)+'%';
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
function econRows(S){
 init(S);const W=S.aiWorld,rows=[];if(!W)return rows;
 W.nations.forEach(n=>{
  const g0=n.gdp0>0?n.gdp0:n.gdp,h=n.gh||[],ago=h.length>=13?h[0]:h.length>1?h[0]:null;
  rows.push({name:n.name,iso:n.iso,me:false,pct:(n.gdp/g0-1)*100,pct12:ago?(n.gdp/ago-1)*100:null,
   state:n.annexed?'аннексирована':n.war?'война':n.exhaustion>60?'истощена':'',debt:n.annexed?0:100*(n.debt||0)/Math.max(1,n.gdp),treasury:n.treasury||0,def:(n.defMonth!=null&&W.month-n.defMonth<24),intent:n.annexed?'':(n.intent||''),gdp:n.gdp,peak:n.gpeak>0?(n.gdp/n.gpeak-1)*100:0,cur:window.FXD?FXD.cur(n.iso):''});
 });
 const h0=(S.history||[])[0],g0=h0&&h0.gdp>0?h0.gdp:null;
 if(g0&&S.gdp>0){const hp=(S.history||[]),back=hp.length>12?hp[hp.length-13]:null;
  rows.push({name:(S.me||S.name||'Новария')+' (вы)',iso:'',me:true,pct:(S.gdp/g0-1)*100,pct12:back&&back.gdp>0?(S.gdp/back.gdp-1)*100:null,state:(S.wars&&S.wars.length)?'война':'',intent:'ваш ход',gdp:S.gdp,peak:0,cur:''});}
 return rows;
}
function econSorted(rows){
 const r=[...rows];
 if(econSort==='gain')r.sort((a,b)=>b.pct-a.pct);
 else if(econSort==='loss')r.sort((a,b)=>a.pct-b.pct);
 else if(econSort==='gdp')r.sort((a,b)=>b.gdp-a.gdp);
 else r.sort((a,b)=>a.name.localeCompare(b.name,'ru'));
 return r;
}
function econBody(rows){
 return econSorted(rows).map((r,i)=>{const c=Math.abs(r.pct)<.005?'':r.pct>0?'up':'dn',c12=r.pct12==null||Math.abs(r.pct12)<.005?'':r.pct12>0?'up':'dn';
  return `<tr class="${r.me?'me':''}"><td class="r muted">${i+1}</td><td><b>${esc(r.name)}</b>${r.cur?` <span class="muted">${r.cur}</span>`:''}${r.state?` <small class="dn">${r.state}</small>`:''}${r.def?' <small class="dn">дефолт</small>':r.debt>=5?` <small class="muted">долг ${Math.round(r.debt)}%</small>`:''}${r.treasury<0?` <small class="dn">дефицит ${Math.round(r.treasury)}</small>`:''}</td><td class="r ${c}">${pc(r.pct)}</td><td class="r ${c12}">${pc(r.pct12)}</td></tr>`}).join('');
}
function econPanel(S){
 window.__activeGameState=S;const rows=econRows(S);if(!rows.length)return '';
 const ai=rows.filter(r=>!r.me),up=ai.filter(r=>r.pct>.05).length,dn=ai.filter(r=>r.pct<-.05).length;
 const avg=ai.length?ai.reduce((s,r)=>s+r.pct,0)/ai.length:0,srt=[...ai].sort((a,b)=>b.pct-a.pct),best=srt[0],worst=srt[srt.length-1];
 const me=rows.find(r=>r.me),rank=me?[...rows].sort((a,b)=>b.pct-a.pct).findIndex(r=>r.me)+1:0;
 const W=S.aiWorld,wv=W&&W.view,months=W?W.month:0;
 const kpi=(t,v,s,cl)=>`<div class="kpi"><small>${t}</small><b class="${cl||''}">${v}</b><i>${s||''}</i></div>`;
 const btn=(k,t)=>`<button class="${econSort===k?'on':''}" onclick="NationsAI.econSort('${k}')">${t}</button>`;
 return `<section class="panel wide" id="econPanel"><h2>📈 Экономика всех стран с начала игры</h2>
 <p class="chnote" style="margin:0 0 8px">Изменение ВВП каждой страны в процентах от стартового значения. Прошло месяцев игры: <b>${months}</b>. «12 мес.» — за последний год. Зелёное — экономика выросла, красное — упала.</p>
 <div class="kpis">${kpi('Растут',up+' стран','из '+ai.length,'up')}${kpi('Падают',dn+' стран','из '+ai.length,dn?'dn':'')}${kpi('В среднем',pc(avg),'по миру',avg>=0?'up':'dn')}${me?kpi('Вы',pc(me.pct),rank+'-е место из '+rows.length,me.pct>=0?'up':'dn'):kpi('Лидер',best?esc(best.name):'—',best?pc(best.pct):'','up')}</div>
 ${best&&worst?`<p class="chnote" style="margin:0 0 8px">Лучшая динамика: <b>${esc(best.name)}</b> ${pc(best.pct)} · худшая: <b>${esc(worst.name)}</b> ${pc(worst.pct)}${wv?` · сейчас в мире воюет ${Math.round(wv.atWar*100)}% стран`:''}</p>`:''}
 <div class="chbar"><div class="seg">${btn('gain','Рост ↓')}${btn('loss','Падение ↑')}${btn('gdp','По ВВП')}${btn('abc','А–Я')}</div></div>
 <div style="overflow:auto;max-height:62vh"><table class="fxt" style="width:100%"><thead><tr><th class="r">#</th><th>Страна</th><th class="r">с начала</th><th class="r">12 мес.</th></tr></thead><tbody id="econTb">${econBody(rows)}</tbody></table></div>
 <p class="chnote">Нейросеть стран видит эти же цифры: свой рост, рост мира, долю воюющих стран, торговых партнёров и союзников в войне — и учится выбирать то, что поднимает ВВП.</p></section>`;
}
function econSetSort(k){
 econSort=k;const S=window.__activeGameState;if(!S)return;
 const tb=document.getElementById('econTb');if(tb)tb.innerHTML=econBody(econRows(S));
 const p=document.getElementById('econPanel');if(p)p.querySelectorAll('.seg button').forEach(b=>b.classList.toggle('on',b.getAttribute('onclick')==="NationsAI.econSort('"+k+"')"));
}
window.NationsAI={fxIndex,init,tick,panel,export:exportData,brainStats,ACTS,econRows,econPanel,econSort:econSetSort,debtLimit,warDebtCeiling,debtDefaultCeiling,emergencyDebtRepaymentCeiling,armyDoctrine,allianceCandidates,tradeCandidates,easeRivalries,compactClaimRegions};
})();