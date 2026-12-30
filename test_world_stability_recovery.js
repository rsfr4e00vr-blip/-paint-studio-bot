const assert = require('node:assert/strict');
global.window = global;
require('./systemic_sim.js');

const healthy = {
  name: 'Healthy Republic', pop: 12, gdp: 2400, power: 60,
  stability: 30, treasury: 500, morale: 82, exhaustion: 12,
  industry: 1.1, infrastructure: 1.1,
  food: 90, fuel: 90, energy: 90, steel: 90,
  war: null
};
const initialStability = healthy.stability;
for (let month = 0; month < 18; month++) SystemicSim.tickNation(healthy);
assert.ok(healthy.stability > initialStability + 2,
  'a healthy peaceful country should gradually recover institutional stability');
assert.ok(healthy.stability <= 100 && healthy.stability >= 0);

const crisis = {
  name: 'Crisis State', pop: 12, gdp: 2400, power: 60,
  stability: 30, treasury: 500, morale: 40, exhaustion: 20,
  industry: 1.1, infrastructure: 1.1,
  food: 8, fuel: 8, energy: 8, steel: 8,
  war: null
};
const crisisStart = crisis.stability;
for (let month = 0; month < 6; month++) SystemicSim.tickNation(crisis);
assert.ok(crisis.stability < crisisStart,
  'severe resource shortages must prevent recovery and continue to reduce stability');

const wartime = {
  name: 'Wartime State', pop: 12, gdp: 2400, power: 60,
  stability: 30, treasury: 500, morale: 82, exhaustion: 12,
  industry: 1.1, infrastructure: 1.1,
  food: 90, fuel: 90, energy: 90, steel: 90,
  war: 'war-1'
};
const wartimeStart = wartime.stability;
for (let month = 0; month < 6; month++) SystemicSim.tickNation(wartime);
assert.ok(wartime.stability < wartimeStart,
  'wartime instability must not receive the peacetime recovery bonus');

console.log('OK: peaceful recovery, shortage pressure and wartime stability guard');
