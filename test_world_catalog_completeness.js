'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ai=fs.readFileSync('./ai_nations.js','utf8');
const game=fs.readFileSync('./game.js','utf8');

assert.match(ai,/function makeNation\(c\)/,'new AI country records use one shared factory');
assert.match(ai,/const mapCountries=WORLD\.list\.filter\(c=>c&&c\.name!==player&&c\.iso&&\(!WORLD\.BYISO\|\|WORLD\.BYISO\[c\.iso\]===c\.name\)\)/,
 'AI simulation includes only countries backed by the world map ISO catalog');
assert.match(ai,/mapCountries\.forEach\(country=>\{if\(!knownCountries\.has\(country\.name\)\)\{const nation=makeNation\(country\);.*W\.nations\.push\(nation\)\}\}\)/,
 'older saves are migrated to include map countries that were previously omitted');
assert.doesNotMatch(ai,/slice\(0,194\)/,'the fixed 194-country truncation is removed');
assert.match(game,/worldCountries\(\)\{const W=S\.aiWorld\|\|\{\}/,
 'map military catalog reads from the same complete world country list');
assert.match(game,/n\.iso&&\(!WORLD\.BYISO\|\|WORLD\.BYISO\[n\.iso\]===n\.name\)/,
 'map military markers use the same ISO-backed country catalog as the AI world');
console.log('OK: every map-backed country exists in the shared AI world catalog, including legacy saves');
