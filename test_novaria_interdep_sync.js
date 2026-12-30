const assert=require('node:assert/strict');
global.window=global;
require('./interdep.js');
require('./novaria_worldsystems.js');
const NS=global.NovaSystems;
assert(NS&&global.InterDep,'both systems must be available');

const S={
 name:'Integration Test',year:1,month:0,money:5000,gdp:12000,pop:1000000,
 energy:70,food:70,steel:70,industry:70,employment:90,approval:60,
 stability:60,tech:50,
 regions:[{name:'Capital',pop:1000000,city:{name:'Capital',population:420000},assets:[]}]
};
NS.ensure(S);
const assets=S.regions[0].assets;
const asset=type=>assets.find(a=>a.type===type);
asset('power').condition=20;
asset('industry').condition=40;
asset('transport').condition=50;
asset('bridge').condition=60;
asset('port').condition=70;
asset('airport').condition=80;
asset('warehouse').condition=90;
asset('water').condition=30;

const I=InterDep.of(S);
I.h.energy=100;
I.h.industry=100;
I.h.transport=100;
I.h.food=100;
const sync=NS.syncInterdependence(S);
assert(sync&&sync.targets.energy===20,'energy target must use operational power infrastructure');
assert(sync.targets.industry===40,'industry target must use factories');
assert(sync.targets.food===60,'food target must combine water and warehouse capacity');
assert(I.h.energy<100&&I.h.industry<100&&I.h.transport<100&&I.h.food<100,
 'infrastructure condition must propagate into the shared dependency network');
assert(InterDep.effects(S).energy<1,'infrastructure damage must reduce effective energy supply');

const damagedEnergy=I.h.energy;
asset('power').condition=100;
for(let i=0;i<8;i++)NS.syncInterdependence(S);
assert(I.h.energy>damagedEnergy,'repairing power infrastructure must improve the energy sector');

asset('power').condition=10;
I.h.energy=100;
S.month=1;
NS.tick(S);
assert(I.h.energy<100,'monthly infrastructure tick must synchronize before the InterDep stage');
InterDep.tickPlayer(S,false);
assert(InterDep.effects(S).energy<1,'the shared player economy must consume the synchronized infrastructure state');
assert.equal(S.novaria.lastTick,13,'infrastructure and dependency systems must share one monthly tick key');

const snapshot=JSON.stringify(S);
const loaded=JSON.parse(snapshot);
NS.ensure(loaded);
assert(loaded.idp&&Number.isFinite(loaded.idp.h.energy),'dependency state must survive normal save serialization');
console.log('OK: infrastructure -> InterDep synchronization, repair feedback, monthly ordering and save compatibility');
