// Run: node test_war_goals_ai.js — AI declares a prepared war and chooses its objective.
const assert = require('node:assert/strict');

global.window = global;
Math.random = () => 0.1;
global.WORLD = {
  list: Array.from({ length: 195 }, (_, i) => ({
    name: `Страна ${i + 1}`,
    pop: 5 + i,
    power: 20 + (i % 80),
    inc: 2,
    iso: `X${i}`
  })),
  map: {}
};
global.WORLD_SEEDS = {};

[
  './nn_core.js',
  './grand_diplomacy.js',
  './ai_resources.js',
  './ai_arsenal.js',
  './population_ai.js',
  './ai_nations.js'
].forEach(file => require(file));

const state = {
  name: 'Новария',
  gr: { workers: 50, biz: 50, pens: 50, stud: 50, mil: 50, farm: 50 },
  approval: 60,
  stability: 60,
  inflation: 5,
  employment: 94,
  food: 70,
  tax: 20,
  gdp: 1000,
  money: 1000,
  pop: 8e6,
  army: 40000,
  morale: 60,
  legitimacy: 60,
  month: 0,
  regions: [{ name: 'А', pop: 8e6, unrest: 10, loyalty: 60, wealth: 50 }]
};

NationsAI.init(state);
const world = state.aiWorld;
const attacker = world.nations[0];
const target = world.nations[1];

for (const nation of world.nations) {
  nation.cooldown = 24;
  nation.stability = 35;
  nation.war = null;
  nation.allies = [];
}
Object.assign(attacker, {
  cooldown: 0,
  stability: 80,
  power: 150,
  power0: 150,
  gdp: 1000,
  treasury: 5000,
  debt: 0,
  fx: 100,
  exhaustion: 0,
  pop: 100,
  manpower: 50,
  relations: -60
});
attacker.rivals[target.name] = 80;
Object.assign(target, {
  cooldown: 0,
  stability: 35,
  power: 5,
  gdp: 1000,
  treasury: 5000,
  pop: 100,
  manpower: 50,
  relations: -60
});

const counts = { goals: 0, regimeChanges: 0 };
const originalMonthly = GrandDiplomacy.monthly;
const originalAction = GrandDiplomacy.neuralAction;
const originalScore = GrandDiplomacy.score;
const originalChooseGoal = GrandDiplomacy.chooseGoal;
const originalRegimeChange = GrandDiplomacy.applyRegimeChange;

GrandDiplomacy.monthly = () => {};
GrandDiplomacy.neuralAction = () => 'war';
GrandDiplomacy.score = () => 100;
GrandDiplomacy.chooseGoal = function (...args) {
  counts.goals += 1;
  return originalChooseGoal.apply(this, args);
};
GrandDiplomacy.applyRegimeChange = function (...args) {
  counts.regimeChanges += 1;
  return originalRegimeChange.apply(this, args);
};

try {
  const diplomacy = GrandDiplomacy.ensureWorld(world);
  diplomacy.crises.push({
    id: 'test-crisis',
    key: `${attacker.name}::${target.name}`,
    a: attacker.name,
    b: target.name,
    cause: 'territorial',
    detail: 'Controlled regression-test crisis',
    severity: 100,
    created: world.month - 6,
    age: 6,
    stage: 3,
    expires: world.month + 24
  });

  NationsAI.tick(state);

  assert.equal(world.wars.length, 1, 'AI should declare a war when a valid, fully prepared crisis exists');
  assert.ok(
    ['tribute', 'territory', 'regime'].includes(world.wars[0].goal),
    'AI war must receive a valid objective'
  );
  assert.equal(counts.goals, 1, 'GrandDiplomacy.chooseGoal must be called for the declared war');

  GrandDiplomacy.applyRegimeChange(world, target, attacker, world.month);
  assert.equal(target.regime.by, attacker.name, 'regime-change resolution must update the target government');
  assert.equal(counts.regimeChanges, 1);

  console.log('OK: prepared AI war declaration, valid objective selection and regime-change resolution');
} finally {
  GrandDiplomacy.monthly = originalMonthly;
  GrandDiplomacy.neuralAction = originalAction;
  GrandDiplomacy.score = originalScore;
  GrandDiplomacy.chooseGoal = originalChooseGoal;
  GrandDiplomacy.applyRegimeChange = originalRegimeChange;
}
