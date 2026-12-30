'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

let currentState = null;
let saves = 0;
let renders = 0;
let toasts = 0;
let modalVisible = false;
let modalHtml = '';
const modalElement = { set outerHTML(value) { modalHtml = value; } };
const document = {
  getElementById(id) { return id === 'nova-city-pop' && modalVisible ? modalElement : null; }
};

const window = {
  NG: {
    get S() { return currentState; },
    save() { saves += 1; },
    render() { renders += 1; },
    toast() { toasts += 1; }
  }
};
const context = { window, console, Date, Math, document };
vm.createContext(context);
vm.runInContext(fs.readFileSync('novaria_worldsystems.js', 'utf8'), context);

const Systems = window.NovaSystems;
assert.ok(Systems, 'infrastructure system must load');

function makeState(overrides = {}) {
  return {
    name: 'Testland',
    year: 1,
    month: 0,
    money: 12000,
    gdp: 42000,
    pop: 1000000,
    steel: 70,
    industry: 55,
    employment: 90,
    energy: 75,
    regions: [{
      name: 'Harbor City',
      pop: 1000000,
      coastal: true,
      city: { name: 'Harbor City', population: 420000, urbanization: 65, level: 2 },
      assets: []
    }],
    log: [],
    ...overrides
  };
}

{
  const state = makeState();
  const html = Systems.cityPanel(state, 0);
  for (const label of [
    'Жилой фонд', 'Энергетика', 'Водоснабжение', 'Заводы',
    'Больницы', 'Дороги и транспорт', 'Мосты', 'Связь',
    'Образование', 'Морской порт', 'Аэропорт', 'Склады и логистика'
  ]) {
    assert.ok(html.includes(label), 'city panel must expose ' + label);
  }
  assert.ok(html.includes("NovaSystems.build(0,'industry')"), 'construction buttons must call the public API');
  assert.ok(html.includes('Действующая инфраструктура'));
}

{
  const state = makeState();
  const before = state.money;
  const quote = Systems.quoteAsset(state, 0, 'industry');
  assert.equal(quote.ok, true);
  const result = Systems.buildAsset(state, 0, 'industry');
  assert.equal(result.ok, true);
  assert.equal(state.money, before - result.cost, 'construction cost is charged once');
  const factory = state.regions[0].assets.find(asset => asset.type === 'industry' && asset.constructionProgress === 0);
  assert.ok(factory, 'new factory starts under construction');
  assert.equal(factory.condition, 0);
  assert.equal(factory.status, 'Строительство');
  assert.equal(Systems.totals(state).health, 100, 'unfinished construction must not reduce live infrastructure health');
  assert.ok(Systems.cityPanel(state, 0).includes('В строительстве: 1'), 'city panel counts unfinished projects separately');

  for (let month = 1; month <= 5; month += 1) {
    state.month = month;
    Systems.tick(state);
  }
  assert.equal(factory.constructionProgress, 100, 'construction completes after five monthly ticks');
  assert.equal(factory.condition, 100);
  assert.equal(factory.status, 'Исправен');
}

{
  const state = makeState({ regions: [{
    name: 'Inland', pop: 500000, coastal: false,
    city: { name: 'Inland', population: 200000 }, assets: []
  }] });
  const quote = Systems.quoteAsset(state, 0, 'port');
  assert.equal(quote.ok, false, 'ports cannot be built inland');
  const html = Systems.cityPanel(state, 0);
  assert.ok(html.includes('Морской порт можно строить только на побережье'));
}

{
  const state = makeState({ money: 1 });
  assert.equal(Systems.buildAsset(state, 0, 'hospital').ok, false, 'insufficient treasury blocks construction');
  assert.equal(state.regions[0].assets.filter(asset => asset.type === 'hospital').length, 1, 'failed construction does not add an asset');
}

{
  const state = makeState();
  const region = state.regions[0];
  for (let i = 0; i < 6; i += 1) {
    region.assets.push({
      id: 'factory-' + i, type: 'industry', name: 'Factory ' + i,
      condition: 100, constructionProgress: 100, baseCost: 100, history: []
    });
  }
  assert.equal(Systems.quoteAsset(state, 0, 'industry').ok, false, 'six assets is the per-type regional limit');
  assert.ok(Systems.cityPanel(state, 0).includes('Достигнут лимит объектов этого типа'));
}

{
  currentState = makeState();
  modalVisible = true;
  const result = Systems.build(0, 'hospital');
  assert.equal(result.ok, true, 'UI wrapper starts construction');
  assert.equal(saves, 1, 'successful construction is saved immediately');
  assert.equal(renders, 1, 'city screen refreshes after construction');
  assert.equal(toasts, 1, 'player receives construction feedback');
  assert.ok(modalHtml.includes('Строительство'), 'open city window refreshes and shows the new building');
  assert.ok(modalHtml.includes('ход строительства 0%'), 'new construction progress is visible immediately');
  modalVisible = false;
}

{
  const state = makeState({ regions: [{
    name: '<script>alert(1)</script>', pop: 100000,
    city: { name: '<img src=x onerror=alert(1)>' }, assets: []
  }] });
  const html = Systems.cityPanel(state, 0);
  assert.ok(!html.includes('<script>alert(1)</script>'), 'city names are HTML-escaped');
  assert.ok(!html.includes('<img src=x onerror=alert(1)>'), 'city labels cannot inject markup');
}

console.log('OK: city construction catalogue, costs, monthly progress, port restrictions, regional limits, persistence and HTML escaping');
