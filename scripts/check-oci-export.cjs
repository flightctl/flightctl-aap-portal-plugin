const assert = require('node:assert/strict');
const { readdirSync, readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');

const root = process.argv[2];
const pluginVersion = process.argv[3];
assert.ok(root, 'Pass the exported plugin directory');

const expected = [
  {
    suffix: '',
    role: 'frontend-plugin',
    files: ['dist/mf-manifest.json', 'dist/remoteEntry.js'],
  },
  {
    suffix: '-backend',
    role: 'backend-plugin',
    files: ['dist/index.cjs.js'],
  },
];
const ids = expected.map(
  ({ suffix }) =>
    `internal-backstage-plugin-flightctl-aap-portal-plugin${suffix}`,
);

assert.deepEqual(readdirSync(root).sort(), ['index.json', ...ids]);
const index = JSON.parse(readFileSync(join(root, 'index.json'), 'utf8'));
assert.deepEqual(
  index.map(entry => Object.keys(entry)).sort(),
  ids.map(id => [id]),
);

for (const [position, { suffix, role, files }] of expected.entries()) {
  const id = ids[position];
  const metadata = index.find(entry => Object.hasOwn(entry, id))[id];
  const manifest = JSON.parse(
    readFileSync(join(root, id, 'package.json'), 'utf8'),
  );
  assert.equal(
    manifest.name,
    `@internal/backstage-plugin-flightctl-aap-portal-plugin${suffix}-dynamic`,
  );
  assert.equal(metadata.name, manifest.name);
  assert.equal(metadata.version, manifest.version);
  if (pluginVersion) {
    assert.equal(manifest.version, pluginVersion, `Image version for ${id}`);
  }
  assert.equal(metadata.backstage.role, role);
  assert.equal(manifest.backstage.role, role);
  for (const file of files) {
    const entry = statSync(join(root, id, file));
    assert.ok(
      entry.isFile() && entry.size > 0,
      `Missing payload for ${id}/${file}`,
    );
  }
}
