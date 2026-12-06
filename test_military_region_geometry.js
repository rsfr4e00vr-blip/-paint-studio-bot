'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('./game.js', 'utf8');

const start = source.indexOf('function mmGeom(x,y)');
const end = source.indexOf('function mmRegionAt(x,y)', start);
assert.ok(start >= 0 && end > start, 'military map region lookup must exist');
const lookup = source.slice(start, end);

assert.match(lookup, /if\(!q\|\|q\.fb\|\|!Array\.isArray\(q\.polys\)\|\|!q\.polys\.length\)continue/,
  'fallback whole-country geometry must never be treated as a province');
assert.match(lookup, /if\(inside\(x,y,q\.polys\)\)\{r=rg;break\}/,
  'a unit must resolve to a province only when its point is inside that province geometry');
assert.doesNotMatch(lookup, /if\(Number\.isFinite\(rg\.cx\)\)/,
  'unbounded nearest-centroid assignment must not fabricate province ownership');

console.log('OK: military map lookup only returns a province with valid containing geometry');
