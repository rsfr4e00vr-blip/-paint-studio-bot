'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const game=fs.readFileSync('./game.js','utf8');

assert.match(game,/function chList\(\)\{const q=CHS\.q\.trim\(\)\.toLowerCase\(\),mapped=WORLD\.BYISO\|\|\{\};let a=WORLD\.list\.filter\(c=>c&&c\.iso&&mapped\[c\.iso\]===c\.name\)/,
 'country chooser only offers countries mapped to real world-map ISO entries');
assert.match(game,/mapped=!!\(ok&&w&&w\.iso&&WORLD\.BYISO&&WORLD\.BYISO\[w\.iso\]===n&&GEO\.c\[w\.iso\]/,
 'starting a country requires its actual map geometry to be loaded');
assert.match(game,/wmLoad\(begin\)/,
 'country start waits for the map loader before applying the country');
assert.match(game,/NEWC=n;doReset\(\)/,
 'a new map campaign always starts as the selected real country');
assert.doesNotMatch(game,/Играть за Новарию/,
 'fictional Novaria is not offered as a playable world-map country');
assert.match(game,/const hcloseChooser=/,'first-run country selection has a controlled close action');
assert.match(game,/hasSave=!!localStorage\.getItem\('novariaSave'\)/,'the chooser detects whether an existing save can be resumed');
assert.match(game,/if\(!hasSave\)\{toast\(/,'a fresh game cannot bypass real-country selection');
assert.match(game,/closeChooser:hcloseChooser/,'the first-run selection guard is wired to the chooser UI');
assert.doesNotMatch(game,/if\(n==='Новария'\)\{begin\(true\);return\}/,
 'no fictional-country bypass can skip map geometry validation');
console.log('OK: new world-map campaigns are restricted to real map-backed countries');
