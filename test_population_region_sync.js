const assert=require('node:assert/strict');
global.window=global;
require('./interdep.js');
require('./systemic_sim.js');
require('./novaria_worldsystems.js');

const S={
 year:1,month:0,name:'Population Sync Test',pop:1000000,gdp:12000,money:5000,debt:0,
 food:75,fuel:70,energy:80,steel:65,industry:60,employment:90,tax:20,
 approval:60,stability:65,tech:40,army:20000,air:10,aa:2,
 regions:[
  {name:'North',pop:600000,industry:55,infra:60,unrest:8,loyalty:70,city:{name:'North City',urbanization:50,population:300000}},
  {name:'South',pop:400000,industry:45,infra:50,unrest:12,loyalty:60,city:{name:'South City',urbanization:30,population:120000}}
 ]
};
NovaSystems.ensure(S);
SystemicSim.tick(S);
assert.equal(S.regions.reduce((sum,r)=>sum+r.pop,0),S.pop,'regional populations must sum to national population');
S.pop=1100000;
SystemicSim.tick(S);
assert.equal(S.regions.reduce((sum,r)=>sum+r.pop,0),S.pop,'population growth must propagate to all regions');
assert.equal(S.regions[0].pop+S.regions[1].pop,1100000,'rounding remainder must not lose population');
NovaSystems.tick(S);
assert.equal(S.regions[0].city.population,Math.round(S.regions[0].pop*.5),'city population must follow regional population and urbanization');
assert.equal(S.regions[1].city.population,Math.round(S.regions[1].pop*.3),'city population must follow regional population and urbanization');
const constructionState=makeState();
const powerAsset=constructionState.regions[0].assets.find(a=>a.type==='power');
powerAsset.constructionProgress=40;
powerAsset.condition=40;
const moneyBefore=constructionState.money;
const repairResult=NovaSystems.repairAsset(constructionState,0,constructionState.regions[0].assets.indexOf(powerAsset));
assert.equal(repairResult.ok,false,'unfinished construction must reject repair actions');
assert.equal(constructionState.money,moneyBefore,'rejected repair must not spend money');
assert(NovaSystems.panel(constructionState).includes('disabled>Строится</button>'),
 'regional infrastructure panel must disable repair while construction is active');
console.log('OK: national population, regional population and urban city population stay synchronized');
