const assert = require('node:assert/strict');
global.window = global;
global.WORLD = { list: [] };
require('./grand_diplomacy.js');
require('./ai_nations.js');

const W = { month: 100 };
const countries = [
  { name: 'A', rivals: { B: 45 }, allies: [], tradePartners: [], claims: {}, cooldown: 0, war: null },
  { name: 'B', rivals: { A: 45 }, allies: [], tradePartners: [], claims: {}, cooldown: 0, war: null },
  { name: 'C', rivals: { D: 45 }, allies: ['D'], tradePartners: [], claims: {}, cooldown: 0, war: null },
  { name: 'D', rivals: { C: 45 }, allies: [], tradePartners: [], claims: {}, cooldown: 0, war: null },
  { name: 'E', rivals: { F: 45 }, allies: [], tradePartners: [], claims: { F: { severity: 70, expires: 120 } }, cooldown: 0, war: null },
  { name: 'F', rivals: { E: 45 }, allies: [], tradePartners: [], claims: {}, cooldown: 0, war: null },
  { name: 'G', rivals: { H: 45 }, allies: [], tradePartners: [], claims: {}, cooldown: 0, war: 'war-1' },
  { name: 'H', rivals: { G: 45 }, allies: [], tradePartners: [], claims: {}, cooldown: 0, war: null }
];

const changed = NationsAI.easeRivalries(W, countries);
assert.equal(changed, 4, 'only the two eligible bilateral pairs should soften');
assert.equal(countries[0].rivals.B, 44.82, 'ordinary peaceful rivalry should fade gradually');
assert.equal(countries[1].rivals.A, 44.82);
assert.equal(countries[2].rivals.D, 44.4, 'allied countries should reconcile faster');
assert.equal(countries[3].rivals.C, 44.82);
assert.equal(countries[4].rivals.F, 45, 'active territorial claims must preserve the dispute');
assert.equal(countries[6].rivals.H, 45, 'active war must freeze reconciliation');

countries[0].tradePartners.push('B');
NationsAI.easeRivalries(W, countries);
assert.equal(countries[0].rivals.B, 44.22, 'trade should accelerate trust recovery');

countries[0].cooldown = 110;
const before = countries[0].rivals.B;
NationsAI.easeRivalries(W, countries);
assert.equal(countries[0].rivals.B, before, 'post-war cooldown must prevent premature reconciliation');
console.log('OK: post-war rivalry decay, trade/alliance bonus, claims, war and cooldown guards');
