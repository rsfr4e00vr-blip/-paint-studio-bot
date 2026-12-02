const assert=require('node:assert/strict');
const core=require('./military_map.js');
const u={own:'Enemy'};
core.setEnv({regionAt:(x,y)=>x<4?{country:'Enemy',owner:'Enemy'}:x<7?{country:'Neutral',owner:'Neutral'}:{country:'Player',owner:'Player',mine:true},playerCountry:()=> 'Player'});
assert.equal(core.aiPathAllowed(u,[[0,0],[10,0]]),false,'enemy path must not cross a neutral country');
core.setEnv({regionAt:(x,y)=>x<5?{country:'Enemy',owner:'Enemy'}:{country:'Player',owner:'Player',mine:true},playerCountry:()=> 'Player'});
assert.equal(core.aiPathAllowed(u,[[0,0],[10,0]]),true,'enemy path may cross its own territory and the player territory it is at war with');
assert.equal(core.aiPathAllowed({own:'me'},[[0,0],[10,0]]),true,'player path rules must remain unchanged');
console.log('OK: enemy ground routes cannot trespass through neutral territory');
