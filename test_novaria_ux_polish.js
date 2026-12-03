const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('./game.html', 'utf8');
const css = fs.readFileSync('./novaria-ux-polish.css', 'utf8');

assert.match(html, /novaria-ux-polish\.css\?v=1/, 'UX layer must be loaded with cache busting');
assert.ok(html.indexOf('novaria-ux-polish.css?v=1') > html.indexOf('map-command-dock.css'), 'UX layer must load after existing interface styles');
assert.match(css, /:focus-visible/, 'keyboard focus must remain visible');
assert.match(css, /prefers-reduced-motion:\s*reduce/, 'reduced-motion preference must be respected');
assert.match(css, /pointer:\s*coarse/, 'touch devices must receive larger controls');
assert.match(css, /min-height:\s*44px/, 'touch targets must meet a practical minimum size');
assert.match(css, /safe-area-inset-bottom/, 'notices must clear the phone safe area');
assert.doesNotMatch(css, /touch-action\s*:/, 'do not override map and gesture touch handling');

console.log('OK: Novaria UX accessibility, touch targets, safe areas and map gesture isolation');
