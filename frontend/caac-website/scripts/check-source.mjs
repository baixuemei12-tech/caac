import { readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

async function walk(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = directory + '/' + entry.name;
    if (entry.isDirectory()) result.push(...await walk(path));
    else if (/\.(?:js|mjs)$/.test(entry.name)) result.push(path);
  }
  return result;
}

let count = 0;
for (const path of [...await walk('src'), ...await walk('js'), ...await walk('vite-plugins'), ...await walk('scripts'), 'vite.config.js']) {
  const check = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
  assert.equal(check.status, 0, path + '\n' + check.stderr);
  count++;
}
for (const route of ['index', 'admin', 'login', 'messages', 'profile', 'overview', 'scenarios', 'design-system']) {
  const html = await readFile(route + '.html', 'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, route + ': duplicate IDs');
  assert.ok(html.includes('name="viewport"'), route + ': missing viewport');
  assert.ok(html.includes('type="module"'), route + ': missing entry');
}
console.log(`Syntax checked ${count} JavaScript files; eight route documents passed structural checks.`);
