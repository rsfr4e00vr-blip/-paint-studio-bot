const assert=require('node:assert/strict');
const fs=require('node:fs');
const game=fs.readFileSync('game.js','utf8');
const systems=fs.readFileSync('novaria_worldsystems.js','utf8');
for(const [needle,label] of [
 ['H.wmBuild=(iso,rid,type,financing)=>','selected province build action'],
 ['NovaSystems.buildAsset(S,ri,type,coastal)','domestic province construction dispatch'],
 ['NovaSystems.buildNewRegionAsset','construction for a newly administered province'],
 ['NovaSystems.buildForeignAsset','foreign investment dispatch'],
 ['NovaSystems.quoteForeignAsset','foreign investment cost preview'],
 ['wm-build-grid','construction choices inside the province card'],
 ['foreign-project-marker','foreign project map marker'],
 ['S.foreignInvestments||[]','foreign project map rendering'],
 ['NovaSystems.quoteAsset(S,localIndex,type,coastal)','coastal-aware domestic construction preview']
]) assert.ok(game.includes(needle),label+' must be connected to the map UI');
for(const type of ['housing','power','water','industry','hospital','transport','bridge','communications','education','port','airport','warehouse'])
 assert.ok(game.includes("['"+type+"'"),'map construction menu must include '+type);
for(const [needle,label] of [
 ['buildNewRegionAsset:buildNewRegion','new-region construction API'],
 ['buildForeignAsset:buildForeign','foreign investment API'],
 ["type==='port'&&!coastal",'coastal-only port rule'],
 ['settleForeignProjects(S)','monthly foreign project settlement'],
 ['interestAnnual:.06','credit interest rate']
]) assert.ok(systems.includes(needle),label+' must exist');
console.log('OK: province card is connected to domestic construction, new-region building, foreign finance and map project markers');
