const assert = require('node:assert/strict');
const fs = require('node:fs');

const academy = fs.readFileSync('./academy/index.html', 'utf8');
const app = fs.readFileSync('./app.py', 'utf8');
const courses = [...academy.matchAll(/data-src="\/academy\/courses\/([^"]+)"/g)]
  .map(match => match[1]);

assert.equal(courses.length, 4, 'academy page should expose four courses');
assert.ok(app.includes('@app.get("/academy/courses/{course_name}")'), 'course allow-list route must exist');
assert.ok(app.includes('@app.get("/academy/course.css")'), 'shared course stylesheet route must exist');
assert.ok(app.includes('@app.get("/academy/course.js")'), 'shared course quiz script route must exist');

for (const course of courses) {
  const path = `./academy/courses/${course}`;
  assert.ok(fs.existsSync(path), `missing academy course file: ${path}`);
  const html = fs.readFileSync(path, 'utf8');
  assert.match(html, /<main[\s>]/, `${course} must expose readable lesson content`);
  assert.match(html, /\/academy\/course\.css/, `${course} must load shared styles`);
  assert.match(html, /\/academy\/course\.js/, `${course} must load quiz behavior`);
  assert.match(html, /data-quiz/, `${course} must include an interactive knowledge check`);
}

console.log('OK: all four advertised academy courses exist, load shared assets and contain interactive checks');
