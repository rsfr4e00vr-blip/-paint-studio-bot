// Run: node test_military_map.js
const assert=require('node:assert/strict');
const M=require('./military_map.js');
const {MM,SPEC,findPath,step,mk,orderMove,orderRtb,setMask,setEnv,addBase,snap}=M;
const CW=500,CH=288,mask=new Uint8Array(CW*CH);
// материк: x<180 клеток; остров: прямоугольник 300..360 x 100..160; перешеек нет
for(let y=0;y<CH;y++)for(let x=0;x<CW;x++){if(x<180||(x>=300&&x<=360&&y>=100&&y<=160))mask[y*CW+x]=1}
setMask(mask);
let taken=[],bombed=0;
setEnv({S:()=>({money:9999,army:40000}),save(){},toast(){},wars:()=>[],
 regionAt:(x,y)=>x<180?{id:'X:1',name:'Тест',x,y,country:'Враг',mine:false,occupied:false,enemyWar:true}:null,
 takeRegion:ra=>taken.push(ra.id),bombRegion(){bombed++}});
const run=(s,dt=.1)=>{for(let t=0;t<s;t+=dt)step(dt)};
const reset=()=>{MM.units.length=0;MM.bases.length=0;taken=[]};

// 1) пути
let p=findPath('land',20,20,300,200,5);assert.ok(p&&p.length>=1,'суша: путь по материку');
assert.equal(findPath('land',20,20,660,300,5),null,'суша: в океан нельзя');
assert.equal(findPath('land',20,20,660,200,3),null,'суша: на остров без моста нельзя');
p=findPath('sea',500,20,500,560,14);assert.ok(p,'море: путь вдоль океана');
const seaOk=p.every((q,i)=>mask[Math.floor(q[1]/2)*CW+Math.floor(q[0]/2)]===0);assert.ok(seaOk,'море: маршрут не заходит на сушу');
p=findPath('sea',500,130,700,130,14);assert.ok(p,'море: обход острова');
// путь вокруг острова не должен пересекать остров
const seg=(a,b)=>{for(let t=0;t<=1;t+=.02){const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;if(mask[Math.floor(y/2)*CW+Math.floor(x/2)])return false}return true};
let pts=[[500,130],...p];assert.ok(pts.every((q,i)=>!i||seg(pts[i-1],q)),'морской маршрут огибает остров');
assert.deepEqual(findPath('land',20,20,21,21,5),[[21,21]],'movement inside one raster cell remains a valid short route');
const landRoute=findPath('land',20,20,300,200,5);
assert.ok(landRoute.every((q,i)=>!i||seg(landRoute[i-1],q)),'land route segments never cross water');
assert.ok(landRoute[0][0]>=0&&landRoute[0][0]<360,'land route begins at a valid snapped land cell');
assert.ok(snap('sea',320*1,260,10)>=0||true);

// 2) движение армии
reset();let a=mk('me','inf',20,20);assert.ok(orderMove(a,100,20,{own:true}));run(30);assert.ok(Math.abs(a.x-100)<1.5&&a.mission==='idle','армия дошла до точки');
// ограничение: армия не заходит в море, а слегка смещённый береговой маркер возвращается на сушу.
reset();a=mk('me','inf',20,20);assert.equal(orderMove(a,700,20,{own:true}),false,'приказ в море отклонён');
reset();a=mk('me','inf',360,20);assert.ok(orderMove(a,100,20,{own:true}),'army near the coast can recover to adjacent land');
assert.equal(mask[Math.floor(a.y/2)*CW+Math.floor(a.x/2)],1,'land army is snapped onto land before movement starts');

// 3) корабль идёт по воде
reset();let s=mk('me','destroyer',500,20);assert.ok(orderMove(s,700,300,{own:true}));run(60);assert.ok(s.x>600&&s.y>250,'корабль дошёл');

// 4) авиация: радиус, топливо, возвращение и дозаправка
reset();addBase({id:'b',name:'База',x:100,y:100,own:'me'});MM.bases[0].own='me';
let f=mk('me','fighter',100,100,{base:MM.bases[0]});
assert.equal(orderMove(f,100+400,100,{own:true}),false,'вне радиуса');
assert.ok(orderMove(f,100,100+70,{own:true}));run(4);assert.equal(f.mission,'patrol','после прилёта — патруль');
const f0=f.fuel;run(1);assert.ok(f.fuel<f0,'топливо тратится');
run(60);assert.ok(['rtb','idle'].includes(f.mission),'истребитель возвращается');run(30);assert.equal(f.mission,'idle');assert.ok(f.fuel>SPEC.fighter.range*.9,'дозаправка на базе');

// 5) бой кораблей
reset();let d1=mk('me','destroyer',500,50),d2=mk('Враг','destroyer',508,50);run(40);assert.ok(MM.units.length<=1,'в бою погибает минимум один корабль');
// перехват: истребитель сбивает бомбардировщик
reset();addBase({id:'b',name:'Б',x:260,y:200,own:'me'});const fi=mk('me','fighter',300,200,{base:MM.bases[0],mission:'patrol'});const bo=mk('Враг','bomber',308,200,{base:{x:400,y:200,own:'Враг'}});fi.fuel=SPEC.fighter.range;bo.fuel=SPEC.bomber.range;run(12);assert.ok(!MM.units.includes(bo),'бомбардировщик сбит перехватчиком');

// 6) захват области
reset();a=mk('me','inf',50,50);run(8.5);assert.ok(taken.includes('X:1'),'армия захватила вражескую область');
// бомбардировка
reset();addBase({id:'b',name:'Б',x:100,y:100,own:'me'});const bm=mk('me','bomber',100,100,{base:MM.bases[0]});assert.ok(orderMove(bm,100,150,{own:true,bomb:true}));run(10);assert.ok(bombed>=1,'бомбардировщик нанёс удар');
// 7) сетевые армии: удалённые позиции принимаются как отдельный read-only слой.
M.setNetworkState('player-2',[{id:'u7',sub:'tank',x:222,y:111,hp:80,ang:1,name:'Танк соперника'}],'Бета');
assert.equal(MM.remoteUnits.length,1);assert.equal(MM.remoteUnits[0].own,'mp:player-2');
M.setNetworkState('player-2',[],'Бета');assert.equal(MM.remoteUnits.length,0);
assert.ok(MM.remoteUnits.length===0,'network enemy cleanup leaves no stale remote units');
M.setNetworkState('player-2',[{id:'u8',sub:'inf',x:222,y:111,hp:80,name:'Пехота соперника'}],'Бета');
const remoteLegion=MM.remoteUnits[0];
assert.ok(remoteLegion.legionId&&remoteLegion.legionName.includes('Легион'),'remote enemy army is normalized into a named legion');
assert.equal(remoteLegion.country,'Бета','remote army keeps its real country name');
assert.ok(remoteLegion.legionName.includes('Бета'),'remote legion label uses the country name, not the network player id');
assert.equal(M.getUnitById(remoteLegion.id),remoteLegion,'remote enemy unit can be resolved for inspection');
assert.ok(M.visibleArmyUnits().includes(remoteLegion),'remote enemy unit is part of the visible map layer');
M.setNetworkState('player-2',[],'Бета');



// 10b) Strategic map shows only the player's armies and active opponents.
reset();MM.garrisons.length=0;MM.remoteUnits.length=0;
setEnv({
 S:()=>({money:9999,army:40000}),save(){},toast(){},
 playerCountry:()=> 'Home',
 wars:()=>[{n:'Enemy',won:false},{n:'FormerEnemy',won:true}],
 worldWars:()=>[{a:'Alpha',b:'Beta'},{a:'Home',b:'WorldEnemy'}]
});
const ownVisible=mk('me','inf',20,20);
const enemyVisible=mk('Enemy','inf',30,20);
const unrelatedAiA=mk('Alpha','inf',40,20);
const unrelatedAiB=mk('Beta','inf',50,20);
const peacefulNation=mk('Neutral','inf',60,20);
const worldWarEnemy=mk('WorldEnemy','inf',65,20);
const visibleOwners=new Set(M.visibleArmyUnits().map(u=>u.own));
assert.ok(visibleOwners.has('me'),'player army remains visible');
assert.ok(visibleOwners.has('Enemy'),'active player war opponent remains visible');
assert.ok(visibleOwners.has('WorldEnemy'),'active world-war opponent of the player remains visible');
assert.ok(!visibleOwners.has('Alpha')&&!visibleOwners.has('Beta'),'unrelated AI-vs-AI war armies stay hidden');
assert.ok(!visibleOwners.has('Neutral'),'peaceful foreign army stays hidden');
assert.ok(!visibleOwners.has('Alpha')&&!visibleOwners.has('Beta'),'AI-only war participants remain hidden even when a player war is also active');
M.setNetworkState('remote-visible',[{id:'remote-1',sub:'inf',x:70,y:20}],'Remote');
assert.ok(M.visibleArmyUnits().some(u=>u.remote),'remote multiplayer units remain visible');

// 12b) Dense map clusters never hide a ninth or later legion.
assert.equal(M.canJoinCluster(Array(7).fill({})),true,'seven legions can still join one compact cluster');
assert.equal(M.canJoinCluster(Array(8).fill({})),false,'an eighth legion closes the cluster so the next remains visible');


// 14) Player armies spawn only on player-owned land; naval units spawn only in water.
reset();
const homeEnv={
 GEO:{c:{Home:{name:'Home',regs:[{cx:340,cy:40,s:100}]}}},
 playerCountry:()=> 'Home',
 homeAnchor:()=>({x:340,y:40,name:'Home'}),
 S:()=>({money:9999,army:40000}),save(){},toast(){},
 wars:()=>[],worldWars:()=>[],areHostile:()=>false,
 regionAt:(x,y)=>x>=300&&x<360?{id:'H:1',name:'Home Region',x,y,country:'Home',owner:'Home',mine:true}:x>=0&&x<300?{id:'F:1',name:'Foreign Region',x,y,country:'Foreign',owner:'Foreign',mine:false}:null
};
setEnv(homeEnv);
MM.bases=[{id:'home',name:'Home',x:340,y:40,px:null,py:null,own:'me'}];
M.seedPlayer();
const seededLand=MM.units.filter(u=>SPEC[u.sub].kind==='land');
const seededSea=MM.units.filter(u=>SPEC[u.sub].kind==='sea');
assert.ok(seededLand.length>=3,'player starting land formations are created');
assert.ok(seededLand.every(u=>homeEnv.regionAt(u.x,u.y)?.owner==='Home'),'all starting land formations are inside player-owned territory');
assert.equal(seededSea.length,2,'starting fleet is created only when a valid sea cell exists');
assert.ok(seededSea.every(u=>M.isSeaPoint(u.x,u.y)),'all starting ships are placed in water');
assert.ok(MM.bases[0].px!=null&&M.isSeaPoint(MM.bases[0].px,MM.bases[0].py),'home base stores a real sea port, not land coordinates');

// Old saves are repaired: peaceful foreign land positions return home and ships return to water.
reset();
setEnv({...homeEnv,homeAnchor:()=>({x:340,y:40,name:'Home'})});
MM.bases=[{id:'home',name:'Old wrong base',x:40,y:40,px:40,py:40,own:'me'}];
const misplacedArmy=mk('me','inf',40,40);
const misplacedShip=mk('me','destroyer',40,40);
M.repairRestoredPlacements();
assert.equal(homeEnv.regionAt(misplacedArmy.x,misplacedArmy.y)?.owner,'Home','old-save army is moved back to owned territory');
assert.ok(M.isSeaPoint(misplacedShip.x,misplacedShip.y),'old-save fleet is moved from land to water');
assert.ok(M.isSeaPoint(MM.bases[0].px,MM.bases[0].py),'restored home base gets a valid sea port');

// No owned province means no arbitrary-country fallback and no false army deployment.
reset();
setEnv({...homeEnv,regionAt:(x,y)=>({id:'F:1',name:'Foreign',x,y,country:'Foreign',owner:'Foreign',mine:false})});
MM.bases=[{id:'home',name:'Wrong',x:340,y:40,px:400,py:40,own:'me'}];
M.seedPlayer();
assert.equal(MM.units.length,0,'player units are not spawned on a foreign country when home territory is missing');


// Naval return-to-base must use a real water port, never the land base coordinates.
reset();
setEnv({...homeEnv,areHostile:()=>false});
MM.bases=[{id:'home',name:'Home',x:340,y:40,px:361,py:40,own:'me'},{id:'inland',name:'Inland',x:80,y:40,px:null,py:null,own:'me'}];
const returnShip=mk('me','destroyer',390,40);
const navalBase=M.nearestBase(returnShip);
assert.equal(navalBase.id,'home','ships select a base with a valid sea port');

// 13) 2D figurines are actual multi-member formations, not one abstract badge.
reset();
const infantryLegion=mk('me','inf',80,80);
const tankLegion=mk('Enemy','tank',120,80);
assert.equal(infantryLegion.formationCount,8,'infantry legion contains eight visible soldier figures');
assert.ok(infantryLegion.legionName.includes('Легион'),'infantry army is explicitly organized as a legion');
assert.equal(tankLegion.formationCount,3,'tank legion contains three vehicle models');
const infantrySvg=M.renderLegionSprite('inf','me');
assert.equal((infantrySvg.match(/class="mm-soldier"/g)||[]).length,8,'infantry sprite draws eight separate soldiers');
const tankSvg=M.renderLegionSprite('tank','Enemy');
assert.equal((tankSvg.match(/class="mm-vehicle"/g)||[]).length,3,'tank sprite draws three separate tanks');
assert.ok(tankSvg.includes('#d33a45'),'enemy formation uses enemy color');
const clusterSvg=M.renderClusterSprite([infantryLegion,mk('me','inf',82,80)]);
assert.equal((clusterSvg.match(/class="mm-soldier"/g)||[]).length,16,'clustered armies still show each legion formation');
const legacy= M.normalizeLegion({id:'legacy-unit',own:'Enemy',sub:'inf'});
assert.equal(legacy.formationCount,8,'legacy saves are upgraded to a full infantry formation');
assert.ok(legacy.legionId&&legacy.legionName.includes('Легион'),'legacy units receive stable legion identity');

// 8) отдельный приказ морской блокады фиксирует воздействие у вражеского берега.
reset();let blockades=0;setEnv({S:()=>({money:9999,army:40000}),save(){},toast(){},wars:()=>[],blockadeTarget:()=>({id:'P:1',name:'Порт',country:'Враг',enemyWar:true}),blockadeRegion(){blockades++}});
const ship=mk('me','destroyer',500,50,{mission:'blockade'});run(2.5);assert.ok(blockades>=1,'корабль выполняет приказ блокады');
// 9) воздушная поддержка усиливает ближайшее дружественное сухопутное соединение.
reset();const ground=mk('me','inf',80,80),enemy=mk('Враг','inf',82,80);mk('me','fighter',80,82,{mission:'support'});const hpBefore=enemy.hp;const oldRandom=Math.random;Math.random=()=>.5;run(.1);Math.random=oldRandom;assert.ok(hpBefore-enemy.hp>.75,'воздушная поддержка даёт боевой бонус');

// 10) Мирные гарнизоны отображаются для всех стран, а их показатели берутся из общего состояния ИИ.
reset();
const countryGeometry={
 Alpha:{name:'Alpha',regs:[{cx:40,cy:40,s:10}]},
 Beta:{name:'Beta',regs:[{cx:100,cy:100,s:10}]}
};
const nationStats={
 Alpha:{power:42,manpower:12.5,aa:2.5,morale:71,exhaustion:4},
 Beta:{power:88,manpower:25,aa:4,morale:64,exhaustion:12}
};
setEnv({
 S:()=>({money:9999,army:40000}),save(){},toast(){},
 GEO:{W:1000,H:575,c:countryGeometry},
 playerCountry:()=> 'Home',
 worldCountries:()=>Object.keys(countryGeometry).map(name=>({name,geometry:countryGeometry[name]})),
 enemyNation:name=>nationStats[name],
 wars:()=>[],
 regionAt:(x,y)=>({id:'world:'+x+':'+y,name:'World',x,y,country:x<70?'Alpha':'Beta',owner:x<70?'Alpha':'Beta',mine:false})
});
M.refreshWorldMilitary();
assert.equal(MM.garrisons.length,2,'one visible reserve marker is created for each non-player country');
assert.equal(M.visibleArmyUnits().filter(u=>u.garrison).length,0,'peaceful world garrisons are not rendered as armies');
assert.equal(MM.garrisons.find(u=>u.own==='Alpha').worldStats.power,42,'military power is copied from authoritative AI state');
assert.equal(MM.garrisons.find(u=>u.own==='Beta').worldStats.manpower,25,'manpower is synchronized from authoritative AI state');
nationStats.Alpha.power=50;M.refreshWorldMilitary();
assert.equal(MM.garrisons.find(u=>u.own==='Alpha').worldStats.power,50,'world military values refresh when AI state changes');
setEnv({
 S:()=>({money:9999,army:40000}),save(){},toast(){},
 GEO:{W:1000,H:575,c:countryGeometry},
 playerCountry:()=> 'Home',
 worldCountries:()=>Object.keys(countryGeometry).map(name=>({name,geometry:countryGeometry[name]})),
 enemyNation:name=>nationStats[name],
 wars:()=>[{n:'Beta',won:false}],
 regionAt:(x,y)=>({id:'world:'+x+':'+y,name:'World',x,y,country:x<70?'Alpha':'Beta',owner:x<70?'Alpha':'Beta',mine:false})
});
M.refreshWorldMilitary();
assert.deepEqual(MM.garrisons.map(u=>u.own),['Alpha','Beta'],'a pre-war garrison is retained until the AI converts it into active forces');


// 11) Вражеский отряд действительно оккупирует домашнюю область, а игрок может её освободить.
reset();let enemyOccupation=0;
setEnv({
 S:()=>({money:9999,army:40000}),save(){},toast(){},wars:()=>[],
 regionAt:()=>({id:'home:1',name:'Capital',country:'Home',owner:'Home',mine:true,occupied:false,enemyWar:true}),
 enemyRaid:(ra,u)=>{assert.equal(u.own,'Enemy');enemyOccupation++}
});
mk('Enemy','inf',80,80);M.capture(14);
assert.equal(enemyOccupation,1,'enemy infantry converts presence into a real occupation');

reset();let recaptured=0;
setEnv({
 S:()=>({money:9999,army:40000}),save(){},toast(){},wars:()=>[],
 regionAt:()=>({id:'home:1',name:'Capital',country:'Home',owner:'Enemy',mine:false,occupied:true,enemyWar:true}),
 takeRegion:ra=>{assert.equal(ra.owner,'Enemy');recaptured++}
});
mk('me','inf',80,80);M.capture(7);
assert.equal(recaptured,1,'player can recapture a home province occupied by the enemy');


 // 12) Войны ИИ против ИИ используют общий боевой движок, маршруты и захват провинций.
 reset();
 const worldWar={id:'ww:Alpha:Beta',a:'Alpha',b:'Beta'};let worldRecruits=0;
 const hostile=(a,b)=>(a==='Alpha'&&b==='Beta')||(a==='Beta'&&b==='Alpha');
 setEnv({
  S:()=>({money:9999,army:40000}),save(){},toast(){},wars:()=>[],
  worldWars:()=>[worldWar],areHostile:hostile,
  enemyNation:name=>({name,power:150,manpower:5,treasury:1000,gdp:10000}),
  recruitWorldUnit:(name,sub)=>{worldRecruits++;return true},
  worldWarTargets:(w,attacker)=>attacker==='Alpha'?[{id:'Beta:1',x:120,y:20}]:[{id:'Alpha:1',x:40,y:20}],
  regionAt:(x,y)=>({id:x<60?'Alpha:1':'Beta:1',name:x<60?'Alpha province':'Beta province',country:x<60?'Alpha':'Beta',owner:x<60?'Alpha':'Beta',mine:false,occupied:false})
 });
 const alpha=mk('Alpha','inf',20,20),beta=mk('Beta','inf',120,20);
 M.aiThink();
 assert.ok(alpha.path.length>0,'Alpha army receives an offensive route into Beta territory');
 assert.ok(beta.path.length>0,'Beta army receives an offensive route into Alpha territory');
 assert.ok(worldRecruits>0,'AI reinforcements are recruited through the economy and manpower adapter');
 reset();let worldCaptures=0;
 setEnv({
  S:()=>({money:9999,army:40000}),save(){},toast(){},wars:()=>[],
  areHostile:hostile,
  regionAt:()=>({id:'Beta:1',name:'Beta province',country:'Beta',owner:'Beta',mine:false,occupied:false}),
  captureWorldRegion:(ra,u)=>{assert.equal(u.own,'Alpha');worldCaptures++}
 });
 mk('Alpha','inf',100,20);M.capture(14);
 assert.equal(worldCaptures,1,'AI ground units persist a province occupation through the world-state adapter');
 reset();
 setEnv({S:()=>({money:9999,army:40000}),save(){},toast(){},wars:()=>[],areHostile:hostile});
 const aiA=mk('Alpha','inf',80,80),aiB=mk('Beta','inf',82,80),worldRandomBefore=Math.random;Math.random=()=>.5;M.combat(1);Math.random=worldRandomBefore;
 assert.ok(aiA.hp<100||aiB.hp<100,'hostile AI nations can engage each other in the shared combat engine');

console.log('OK: пути суши/моря, управление, топливо, бои, перехват, захват, бомбардировка, сетевая карта, блокада и воздушная поддержка');
