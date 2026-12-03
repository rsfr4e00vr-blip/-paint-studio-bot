const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('./game.html', 'utf8');
const app = fs.readFileSync('./app.py', 'utf8');
const assets = [...html.matchAll(/(?:src|href)=["']\/([^"'?#]+)(?:\?[^"']*)?["']/g)]
  .map(match => match[1]);
const routes = new Set(
  [...app.matchAll(/@app\.(?:get|post|websocket)\(["']\/([^"']+)/g)]
    .map(match => match[1])
);
const missing = [...new Set(assets)].filter(asset => !routes.has(asset));

assert.deepEqual(missing, [], `game.html assets without explicit FastAPI routes: ${missing.join(', ')}`);
for (const asset of ['map-command-dock.css', 'novaria-ux-polish.css', 'battle_damage.js']) {
  assert.ok(routes.has(asset), `missing explicit route for /${asset}`);
}

console.log('OK: every local game.html asset has an explicit FastAPI route');
