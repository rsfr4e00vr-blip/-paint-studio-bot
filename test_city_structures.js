const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const game=fs.readFileSync('game.js','utf8');
const systems=fs.readFileSync('novaria_worldsystems.js','utf8');
assert.match(game,/function drawCityStructures\(svg\)/);
const functionSource=game.match(/function drawCityStructures\(svg\)\{[\s\S]*?\n\}/)?.[0]||'';
const structures=game.match(/function drawCityStructures\(svg\)\{([\s\S]*?)\n\}/)?.[1]||'';
assert.ok(structures.indexOf('let C=')>=0 && structures.indexOf('let C=')<structures.indexOf('const regionName='),'province and country metadata must be resolved before metadata lookup to avoid a temporal-dead-zone crash');
const makeElement=tag=>({tag,attrs:{},children:[],style:{},innerHTML:'',setAttribute(k,v){this.attrs[k]=String(v)},appendChild(node){this.children.push(node)}});
const svg=makeElement('svg');svg.querySelector=()=>null;
const context={
 window:{NovaSystems:{ensure(){} }},
 NovaSystems:{ensure(){}},
 document:{createElementNS(_ns,tag){return makeElement(tag)}},
 GEO:{W:1000,c:{AA:{name:'A',regs:[{id:'AA:1',n:'Region',cx:50,cy:50,cell:[0,0]}]}}},
 WZ:{x:0,y:0,w:100,h:100},
 S:{me:'A',name:'A',regions:[{geo:'AA:1',from:'A',name:'Region',pop:300000,assets:[{type:'industry',condition:100,name:'Factory'}]}]},
 wi:()=>null,rbox:()=>[0,0,100,100]
};
vm.runInNewContext(functionSource,context);
context.drawCityStructures(svg);
assert.equal(svg.children[0].children.length,1,'zoomed map should render the factory marker without throwing');
assert.equal(svg.children[0].children[0].attrs['data-structure'],'industry');

assert.match(game,/drawCityStructures\(svg\)/,'map refresh must render infrastructure markers');
assert.match(game,/data-structure/);
assert.match(game,/coastal=!!r\.coastal/,'ports must be restricted to coastal or port regions');
assert.match(game,/priority=\{port:0,industry:1/,'factories and ports must be visible before generic city assets');
for(const type of ['port','industry','power','airport','warehouse','hospital'])assert.ok(systems.includes("'"+type+"'"),'missing city asset type '+type);
console.log('OK: ports, factories, power, airports, warehouses and hospitals are represented on the zoomed city map');
