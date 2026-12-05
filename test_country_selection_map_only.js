'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const game=fs.readFileSync('./game.js','utf8');

assert.match(game,/function chList\(\)\{const q=CHS\.q\.trim\(\)\.toLowerCase\(\),mapped=WORLD\.BYISO\|\|\{\};let a=WORLD\.list\.filter\(c=>c&&c\.iso&&mapped\[c\.iso\]===c\.name\)/,
 'country chooser must only offer countries mapped to real map ISO entries');
assert.match(game,/const mapped=!!\(ok&&w&&w\.iso&&WORLD\.BYISO&&WORLD\.BYISO\[w\.iso\]===n&&GEO\.c\[w\.iso\]/,
 'starting a country requires its actual map geometry to be loaded');
assert.match(game,/wmLoad\(begin\)/,
 'country start waits for the map loader before applying the country');
assert.match(game,/if\(n==='Новария'\)\{begin\(true\);return\}/,
 'the built-in fictional Novaria campaign remains available');
console.log('OK: playable country list is restricted to map-backed countries and map loading is validated before start');
