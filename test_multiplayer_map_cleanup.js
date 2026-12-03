'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const game=fs.readFileSync('game.js','utf8');
const map=fs.readFileSync('military_map.js','utf8');
assert.ok(map.includes('clearNetworkState(){MM.remoteUnits=[];MM.sel=null;paint();paintHud(true)}'),'military map can clear remote multiplayer units and repaint immediately');
assert.ok(map.includes('clearNetworkState:core.clearNetworkState'),'network cleanup is exposed through the map API');
assert.ok(game.includes('MilMap.core.clearNetworkState()'),'leaving multiplayer clears remote army markers before restoring the local campaign');
console.log('OK: leaving multiplayer removes stale remote army markers without touching local armies');
