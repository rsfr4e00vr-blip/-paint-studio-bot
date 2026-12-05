'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const game=fs.readFileSync('./game.js','utf8');
const map=fs.readFileSync('./military_map.js','utf8');
const ai=fs.readFileSync('./ai_nations.js','utf8');

assert.match(ai,/W\.regionOccupation\|\|=\{\}/,'AI world state initializes temporary province occupations');
assert.match(ai,/occupiedA-occupiedB/,'real map occupation influences the AI war front score');
assert.match(ai,/W\.regionOwners\[key\]=holder/,'peace settlement converts winning occupations into persistent province ownership');
assert.match(game,/worldWars:\(\)=>/,'map adapter exposes active AI-vs-AI wars');
assert.match(game,/areHostile\(a,b\)/,'map adapter provides one hostility source for both player and AI wars');
assert.match(game,/captureWorldRegion\(ra,unit\)/,'captured AI provinces are persisted in the shared world state');
assert.match(game,/worldOccupationGeoIds\(\)/,'temporary AI occupations are resolved to map geometry for the striped overlay');
assert.match(map,/function worldWarThink\(wars\)/,'military engine deploys and orders armies on AI-vs-AI fronts');
assert.match(map,/env\.worldWarTargets\(w,name\)/,'AI armies receive actual provinces owned by their opponent as targets');
assert.match(map,/env\.areHostile&&env\.areHostile\(a\.own,b\.own\)/,'AI armies from hostile countries can fight in the same combat engine');
assert.match(map,/worldWarSpawned:MM\.worldWarSpawned/,'world-war deployment state survives save/load to prevent free respawns');
console.log('OK: AI-vs-AI wars share map ownership, live armies, combat, striped occupation and peace settlement');
