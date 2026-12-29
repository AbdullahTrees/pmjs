'use strict';

// The prepared-asset cache must survive changes that do not change the prepared data:
// a moved game folder (with PMJS_PREPARATION_KEY) and a different set of game patches.
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const test = require('node:test');
const { preparationRoot } = require('../runner/preparation/state.cjs');
const { signature } = require('../runner/preparation/catalog.cjs');

const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function withEnv(name, value, run) {
  const previous = process.env[name];
  if (value === undefined) delete process.env[name]; else process.env[name] = value;
  try { return await run(); } finally { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; }
}

test('PMJS_PREPARATION_KEY names the per-game directory instead of the game path', async () => {
  const byPath = await withEnv('PMJS_PREPARATION_KEY', undefined, () => preparationRoot('/cache', '/games/one'));
  assert.equal(path.basename(byPath), hash('/games/one').slice(0, 16));
  const first = await withEnv('PMJS_PREPARATION_KEY', 'omori', () => preparationRoot('/cache', '/games/one'));
  const moved = await withEnv('PMJS_PREPARATION_KEY', 'omori', () => preparationRoot('/cache', '/elsewhere/two'));
  assert.equal(first, moved);
  assert.equal(path.basename(first), 'key-omori');
  await assert.rejects(withEnv('PMJS_PREPARATION_KEY', '../x', () => preparationRoot('/cache', '/g')), /invalid PMJS_PREPARATION_KEY/);
});

test('catalog signature ignores the adapter file list', () => {
  const native = { assets: { preparationVersion: { processor: 'images-v24' }, tilePreparationVersion: 'tiles-v4',
    preparationLz4Version: 'lz4-v3' } };
  const base = { native, images: true, maps: true };
  const before = signature({ ...base, adapters: ['/port/game-patch.js'] });
  assert.deepEqual(signature({ ...base, adapters: ['/port/game-patch.js', '/port/test-driver.js'] }), before,
    'adding a patch without processors keeps the catalog');
  assert.deepEqual(signature({ ...base, adapters: [] }), before);
  assert.notDeepEqual(signature({ ...base, adapters: [], width: 1280 }), before, 'other options still invalidate');
});
