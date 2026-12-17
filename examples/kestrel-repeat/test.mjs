import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspect, violations } from './seam.mjs';

const tile = readFileSync('sources/repeat.txt', 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(-10);
assert.equal(inspect(tile, 'panel').status, 'pass');
const { defects, repairs, checked } = inspect(tile, 'repeat');
assert.deepEqual(defects, [
  { axis: 'row', line: 4, positions: [9, 0, 1, 2], bit: '1' },
  { axis: 'column', line: 7, positions: [8, 9, 0, 1], bit: '1' },
]);
assert.equal(repairs.length, 1);
assert.deepEqual(repairs[0].rows, [1, 4]);
assert.deepEqual(repairs[0].columns, [7, 9]);

// Independent oracle: lay out a second copy of each line, then match text.
function bad(grid, mode) {
  const cols = Array.from(grid[0], (_, i) => grid.map((r) => r[i]).join(''));
  return [...grid, ...cols].some((line) =>
    /0000|1111/.test(mode === 'repeat' ? line + line : line)
  );
}
function counts(grid) {
  return [
    ...grid.map((line) => line.split('1').length - 1),
    ...Array.from(grid[0], (_, i) =>
      grid.reduce((s, row) => s + Number(row[i]), 0)
    ),
  ];
}
assert.deepEqual(counts(repairs[0].tile), counts(tile));
assert(!bad(repairs[0].tile, 'repeat'));
assert.throws(() => inspect(tile, 'guess'), /panel or repeat/);
for (const t of [[], ['0110'], [...tile, '1010'], [...tile, '?'.repeat(10)]]) {
  assert.throws(() => inspect(t, 'repeat'), /binary drawdown/);
}
for (const edge of ['panel', 'repeat']) {
  assert.equal(
    inspect(Array(4).fill('1111'), edge).status,
    'no four-flip repair'
  );
}
let seed = 1071;
function bit() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return String(seed >>> 31);
}
for (let k = 0; k < 500; k++) {
  const grid = Array.from({ length: 4 + (k % 9) }, () =>
    Array.from({ length: 4 + ((k * 7) % 13) }, bit).join('')
  );
  for (const edge of ['panel', 'repeat'])
    assert.equal(violations(grid, edge).length > 0, bad(grid, edge));
}
// No rectangle assumption here: compare with every 4-subset of the 16 cells.
let checks = 0;
for (let sample = 0; sample < 12; sample++) {
  const grid = Array.from({ length: 4 }, () =>
    Array.from({ length: 4 }, bit).join('')
  );
  const total = counts(grid).join(',');
  const solutions = [];
  for (let a = 0; a < 13; a++)
    for (let b = a + 1; b < 14; b++)
      for (let c = b + 1; c < 15; c++)
        for (let d = c + 1; d < 16; d++) {
          const raw = [...grid.join('')];
          for (const i of [a, b, c, d]) raw[i] = raw[i] === '1' ? '0' : '1';
          const candidate = raw.join('').match(/.{4}/g);
          checks++;
          if (
            counts(candidate).join(',') === total &&
            !bad(candidate, 'repeat')
          )
            solutions.push(candidate.join(''));
        }
  const found = inspect(grid, 'repeat');
  assert.deepEqual(
    found.repairs.map((r) => r.tile.join('')).sort(),
    bad(grid, 'repeat') ? solutions.sort() : []
  );
}
console.log({
  checked,
  defects,
  repair: repairs[0],
  oracleChecks: 1000,
  flipSets: checks,
});

// Independent check of the 10 by 10 work order. Try *every* four-cell
// subset. Retain a candidate only when the deltas to all 20 totals are zero.
function auditAll(grid) {
  const flat = grid.join('');
  const balances = new Int8Array(20);
  function apply(i, sign) {
    const delta = flat[i] === '1' ? -sign : sign;
    balances[Math.floor(i / 10)] += delta;
    balances[10 + (i % 10)] += delta;
  }
  let examined = 0,
    preserved = 0;
  const valid = [];
  for (let a = 0; a < 97; a++) {
    apply(a, 1);
    for (let b = a + 1; b < 98; b++) {
      apply(b, 1);
      for (let c = b + 1; c < 99; c++) {
        apply(c, 1);
        for (let d = c + 1; d < 100; d++) {
          examined++;
          apply(d, 1);
          if (!balances.some((x) => x !== 0)) {
            preserved++;
            const candidate = flat.split('');
            for (const i of [a, b, c, d])
              candidate[i] = candidate[i] === '1' ? '0' : '1';
            const next = candidate.join('').match(/.{10}/g);
            if (!bad(next, 'repeat')) valid.push(next);
          }
          apply(d, -1);
        }
        apply(c, -1);
      }
      apply(b, -1);
    }
    apply(a, -1);
  }
  assert.equal(examined, 3921225);
  assert.equal(preserved, checked);
  assert.deepEqual(
    valid,
    repairs.map((r) => r.tile)
  );
  console.log({ examined, preserved, valid: valid.length });
}
auditAll(tile);
