import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { mounted } from './mcp.mjs';
import { inspect } from './seam.mjs';

const pack = 'proof/kestrel.v5';
const jobs = {
  panel: { name: 'Kestrel framed panel', code: 'KP-10' },
  repeat: { name: 'Kestrel continuous repeat', code: 'KR-10' },
};
const record = process.argv[2] === '--record';
const tmp = mkdtempSync(join(tmpdir(), 'kestrel-'));
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const save = (path, value) =>
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
function knolo(pkg, args) {
  const bin = resolve(
    'node_modules/@knolo',
    pkg,
    'bin',
    pkg === 'cli' ? 'knolo.mjs' : 'knolo-box.mjs'
  );
  return JSON.parse(
    execFileSync(process.execPath, [bin, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 20000,
    })
  );
}
const receipt = (...args) => knolo('cli', ['receipt', ...args]);

function build() {
  const roots = join(tmp, 'sources');
  mkdirSync(roots);
  // Never index the working directory, a user profile or transcripts.
  for (const file of ['panel.txt', 'repeat.txt', 'key.txt'])
    copyFileSync('sources/' + file, join(roots, file));
  const output = join(tmp, 'box');
  const config = join(tmp, 'box.json');
  save(config, {
    output,
    agentId: 'mcp',
    agents: ['mcp'],
    scopes: {
      files: { roots: [roots] },
      skills: { roots: [] },
      memory: { roots: [] },
      transcripts: { roots: [] },
    },
  });
  knolo('box', ['build', '--config', config]);
  const { scopes, skipped } = read(join(output, 'pins.json'));
  assert.deepEqual(Object.keys(scopes), ['files']);
  assert.deepEqual(skipped, []);
  const { sha256, stateRoot } = scopes.files;
  const image = join(output, 'files.v5');
  if (record) {
    mkdirSync('proof');
    copyFileSync(image, pack);
    save('proof/pin.json', { sha256, stateRoot });
  }
  assert.deepEqual(read('proof/pin.json'), { sha256, stateRoot });
  assert.equal(hash(readFileSync(pack)), sha256);
  assert.ok(
    readFileSync(image).equals(readFileSync(pack)),
    'Published bytes differ from source rebuild'
  );
  return join(output, 'knolo-mcp-shared.json');
}

function checkReceipt(bundle, image, query, hit) {
  const verify = receipt('verify', bundle, '--pack', image);
  const cite = receipt('cite', bundle, '--pack', image);
  const { receipt: r } = read(bundle);
  assert.equal(verify.ok, true);
  assert.equal(verify.integrity, 'record-and-replay');
  assert.equal(verify.decision, 'allow');
  assert.equal(verify.stateRoot, hit.stateRoot);
  assert.equal(cite.bundleSha256, 'sha256-' + hash(readFileSync(bundle)));
  assert.equal(cite.pack.byteSha256, hash(readFileSync(image)));
  assert.equal(cite.pack.stateRoot, hit.stateRoot);
  // A different order can have a completely valid receipt for the same pack.
  assert.equal(r.query, query, 'Wrong work order');
  assert.equal(r.hitCount, 1);
  assert.equal(r.match, 'all');
  assert.deepEqual(r.returned, [
    { objectId: hit.objectId, start: hit.start, end: hit.end },
  ]);
  return { verify, cite };
}

async function run() {
  const config = build();
  const output = {};
  await mounted(config, async (tool) => {
    for (const [mode, job] of Object.entries(jobs)) {
      const query = '"' + job.name + '"';
      const { hits } = await tool('knolo_search', { query, limit: 3 });
      assert.equal(hits.length, 1);
      const hit = hits[0];
      assert.equal(hit.match, 'all');
      const { imageId, objectId, stateRoot } = hit;
      const { content } = await tool('knolo_get', {
        imageId,
        objectId,
        stateRoot,
      });
      assert.equal(content, hit.excerpt);
      const source = readFileSync('sources/' + mode + '.txt', 'utf8')
        .replaceAll('\r\n', '\n')
        .trim();
      assert.equal(content.slice(content.indexOf('\n\n') + 2).trim(), source);
      assert.ok(source.startsWith(job.name + '\nJob ' + job.code + '.'));
      const tile = content.trim().split('\n\n').at(-1).split('\n');
      const bundle = 'proof/' + mode + '.receipt.json';
      const fresh = record ? bundle : join(tmp, mode + '.receipt.json');
      receipt(
        'export',
        hit.receiptId,
        '--config',
        config,
        '--out',
        resolve(fresh)
      );
      const audit = checkReceipt(fresh, pack, query, hit);
      assert.equal(audit.verify.receiptId, hit.receiptId);
      if (record) {
        save('proof/' + mode + '.verify.json', audit.verify);
        save('proof/' + mode + '.cite.json', audit.cite);
      }
      const frozen = record ? audit : checkReceipt(bundle, pack, query, hit);
      for (const key of ['verify', 'cite'])
        assert.deepEqual(
          frozen[key],
          read('proof/' + mode + '.' + key + '.json')
        );
      output[mode] = { tile, ...inspect(tile, mode) };
      if (mode === 'repeat')
        assert.throws(
          () => checkReceipt('proof/panel.receipt.json', pack, query, hit),
          /Wrong work order/
        );
    }
  });
  assert.deepEqual(output.panel.tile, output.repeat.tile);
  assert.equal(output.panel.status, 'pass');
  assert.equal(output.repeat.repairs.length, 1);
  const damaged = readFileSync(pack);
  damaged[damaged.length - 1] ^= 1;
  const badPack = join(tmp, 'changed.v5');
  writeFileSync(badPack, damaged);
  assert.throws(
    () => receipt('verify', 'proof/repeat.receipt.json', '--pack', badPack),
    (e) =>
      e.status > 0 &&
      /sha256|digest|pin|mismatch|does not match/i.test(
        String(e.stderr) + String(e.stdout)
      )
  );
  console.log(
    'Verified the rebuilt image, both jobs and both negative controls.'
  );
  console.log(JSON.stringify(output, null, 2));
}
try {
  await run();
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
