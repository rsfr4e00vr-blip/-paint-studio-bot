const assert = require('node:assert/strict');

global.window = global;
global.NovaSystems = {
  tick() { return 'base-tick'; },
  panel() { return '<section>base panel</section>'; }
};
let currentState = null;
let renderCount = 0;
let saveCount = 0;
global.NG = {
  get S() { return currentState; },
  toast() {},
  render() { renderCount += 1; },
  save() { saveCount += 1; }
};

const Projects = require('./campaign_projects.js');

function makeState(overrides = {}) {
  return {
    year: 1, month: 0, money: 12000, gdp: 42000,
    industry: 40, employment: 90, tech: 30, education: 10,
    energy: 50, fuel: 45, food: 55, health: 10,
    approval: 50, stability: 50, inflation: 5,
    equipment: 40, ammo: 40, morale: 50,
    regions: [{ name: 'Capital', infra: 50, productivity: 0.75 }],
    log: [], ...overrides
  };
}

{
  const state = makeState();
  const before = state.money;
  const result = Projects.startProject(state, 'industry');
  assert.equal(result.ok, true);
  assert.equal(state.money, before - 1200);
  assert.equal(state.novaria.projects.active.length, 1);
  assert.equal(Projects.quote(state, 'industry').ok, false, 'duplicate project is rejected');
}

{
  const state = makeState();
  assert.equal(Projects.startProject(state, 'unknown').ok, false);
  state.money = 10;
  assert.equal(Projects.startProject(state, 'energy').ok, false, 'insufficient funds are rejected');
}

{
  const state = makeState();
  assert.equal(Projects.startProject(state, 'industry').ok, true);
  assert.equal(Projects.startProject(state, 'university').ok, true);
  assert.equal(Projects.startProject(state, 'energy').ok, false, 'only two projects can run at once');
}

{
  const state = makeState();
  Projects.startProject(state, 'industry');
  const startIndustry = state.industry;
  for (let month = 1; month <= 10; month += 1) {
    state.month = month;
    Projects.tick(state);
    const progress = state.novaria.projects.active[0]?.progress;
    Projects.tick(state);
    assert.equal(state.novaria.projects.active[0]?.progress, progress, 'duplicate monthly tick is ignored');
  }
  assert.equal(state.novaria.projects.active.length, 0);
  assert.equal(state.novaria.projects.levels.industry, 1);
  assert.ok(state.industry > startIndustry, 'completed project applies its reward');
  assert.equal(state.novaria.projects.history.length, 1);
}

{
  const state = makeState();
  Projects.startProject(state, 'transport');
  for (let month = 1; month <= 10; month += 1) {
    state.month = month;
    Projects.tick(state);
  }
  assert.equal(state.regions[0].infra, 55);
  assert.equal(state.novaria.projects.levels.transport, 1);
  assert.equal(Projects.startProject(state, 'transport').ok, true, 'completed projects can be upgraded');
}

{
  const state = makeState({ novaria: { projects: {
    version: 1, active: [{ id: 1, key: 'industry', months: 10, progress: 3 }],
    levels: {}, history: [], lastTick: 12, nextId: 2
  } } });
  Projects.ensure(state);
  assert.equal(state.novaria.projects.active.length, 1, 'valid saved projects survive loading');
  assert.equal(Projects.renderPanel(state).includes('Национальные проекты'), true);
}

{
  const state = makeState({ novaria: { projects: {
    active: [
      { id: '<svg>', key: 'industry', months: 10, progress: 999, level: 99 },
      { id: 2, key: 'energy', months: 12, progress: -5, level: 1 },
      { id: 3, key: 'transport', months: 12, progress: 1, level: 1 }
    ], levels: {}, history: [], lastTick: 999999, nextId: 0
  } } });
  const saved = Projects.ensure(state);
  assert.equal(saved.active.length, 2, 'malformed saves cannot create more than two active projects');
  assert.equal(saved.active[0].progress, 10, 'progress is clamped to the project duration');
  assert.equal(saved.active[0].level, 3, 'saved levels are clamped');
  assert.equal(saved.active[0].id, 1, 'invalid IDs are normalized');
  assert.equal(saved.lastTick, 12, 'future timestamps cannot freeze project progress');
}

{
  currentState = makeState();
  global.__NG_MP = true;
  assert.equal(Projects.start('healthcare').ok, false, 'multiplayer cannot use client-only projects');
  assert.equal(Projects.startProject(currentState, 'industry').ok, false, 'the underlying API also rejects multiplayer use');
  assert.ok(Projects.renderPanel(currentState).includes('только в одиночной кампании'));
  global.__NG_MP = false;
  const started = Projects.start('healthcare');
  assert.equal(started.ok, true, 'UI action uses the current game state');
  assert.equal(renderCount, 1, 'UI action refreshes the screen even while the pointer is down');
  assert.equal(saveCount, 1, 'starting a project persists the campaign immediately');
}

const tickState = makeState();
Projects.startProject(tickState, 'industry');
tickState.month = 1;
assert.equal(global.NovaSystems.tick(tickState), 'base-tick', 'existing monthly tick return value is preserved');
assert.equal(tickState.novaria.projects.active[0].progress, 1, 'project progression is attached to the existing monthly tick');

const panel = global.NovaSystems.panel(makeState());
assert.ok(panel.includes('base panel'));
assert.ok(panel.includes('Национальные проекты'));
assert.ok(panel.indexOf('Национальные проекты') < panel.indexOf('base panel'), 'project catalog is placed before the long infrastructure details');
console.log('OK: national projects, limits, progression, persistence, rewards and UI integration');
