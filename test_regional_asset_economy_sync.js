const assert=require('node:assert/strict');
global.window=global;
require('./systemic_sim.js');
require('./novaria_worldsystems.js');

function makeState(){
 const S={year:1,month:0,pop:1000000,gdp:12000,money:5000,debt:0,food:75,fuel:70,energy:80,steel:65,industry:60,employment:90,tax:20,approval:60,stability:65,tech:40,army:20000,air:10,aa:2,
 regions:[{name:'Capital',pop:1000000,industry:65,infra:70,unrest:5,loyalty:70,productivity:.9,assets:[]}]};
 NovaSystems.ensure(S);
 return S;
}
const healthy=makeState();
const damaged=makeState();
const assets=damaged.regions[0].assets;
assets.find(a=>a.type==='power').condition=0;
assets.find(a=>a.type==='industry').condition=0;
assets.find(a=>a.type==='transport').condition=0;
SystemicSim.tick(healthy);
SystemicSim.tick(damaged);
assert(damaged.regions[0].regionalGDP<healthy.regions[0].regionalGDP,
 'damaged operational infrastructure must reduce regional production');
assert(damaged.regions[0].productivity<healthy.regions[0].productivity,
 'damaged infrastructure must reduce the region productivity trajectory');
assert(damaged.regions[0].assetReadiness<healthy.regions[0].assetReadiness,
 'regional readiness must reflect operational infrastructure condition');

const underConstruction=makeState();
underConstruction.regions[0].assets.forEach(a=>{a.constructionProgress=40;a.condition=40});
SystemicSim.tick(underConstruction);
assert.equal(underConstruction.regions[0].assetReadiness,1,
 'unfinished construction must not be counted as operating infrastructure');
console.log('OK: regional infrastructure condition and construction progress feed production and productivity');
