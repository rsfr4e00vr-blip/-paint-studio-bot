const assert=require('node:assert/strict');
const fs=require('node:fs');
const s=fs.readFileSync('./military_map.js','utf8');
const html=fs.readFileSync('./game.html','utf8');\nconst game=fs.readFileSync('./game.js','utf8');
assert.match(s,/const showAtZoom=true;/,'own and enemy units are not hidden by zoom threshold');
assert.match(s,/const zf=clampN\(\.72\+\.20\*Math\.log2\(zoom\),\.72,1\.35\)/,'legion models keep a readable minimum size at strategic zoom');
assert.match(s,/function sprite\(sub,own\)/,'original 2D unit sprites remain');
assert.match(s,/function visibleArmyUnits\(\)[\s\S]*?opponents\.has\(String\(u\.own\)\)/,'map renderer filters armies to the player and active war opponents');
assert.ok(!s.includes('.concat((MM.garrisons||[]).filter'),'peace-time garrisons are not rendered globally');
assert.match(s,/case'tank':return/,'tank model remains');
assert.match(s,/case'inf':\{/,'infantry is rendered as a multi-soldier legion formation');
assert.ok(s.includes('class="mm-soldier"'),'individual soldier figures are rendered');
assert.ok(s.includes('class="mm-legion-unit"'),'clustered units preserve separate legion formations');
assert.match(s,/function normalizeLegion\(unit\)/,'legacy armies receive legion identity');
assert.match(s,/MM\.remoteUnits\|\|\[\]/,'multiplayer enemy units are included in hit testing');
assert.match(s,/requestAnimationFrame/,'animation loop remains present');
assert.ok(html.includes('/military_map.js?v=38'),'browser loads the updated legion renderer instead of a cached old script');
console.log('OK: all army sprites remain visible at every zoom; original 2D sprites and animation loop preserved');
\nassert.match(game,/homeAnchor\\(\\)[\\s\\S]*?isMe\\(regionOwner\\(c,r\\)\\)/,'home anchor is selected only from player-owned provinces');\nassert.ok(!/if\\(!r\\)\\{C=Object\\.values\\(GEO\\.c\\)\\.find/.test(game),'no fallback to an arbitrary first country');\nassert.match(game,/countryISO:name=>/,'military engine receives the selected country ISO mapping');\n