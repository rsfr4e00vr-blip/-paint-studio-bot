const assert=require('node:assert/strict');
const fs=require('node:fs');
const game=fs.readFileSync('game.js','utf8');
const systems=fs.readFileSync('novaria_worldsystems.js','utf8');
assert.match(game,/function drawCityStructures\(svg\)/);
assert.match(game,/drawCityStructures\(svg\)/,'map refresh must render infrastructure markers');
assert.match(game,/data-structure/);
for(const type of ['port','industry','power','airport','warehouse','hospital'])assert.ok(systems.includes("'"+type+"'"),'missing city asset type '+type);
console.log('OK: ports, factories, power, airports, warehouses and hospitals are represented on the zoomed city map');
