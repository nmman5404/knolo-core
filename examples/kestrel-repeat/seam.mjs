// Rows are weft picks, columns are warp ends. Coordinates start at zero.
export function violations(tile, boundary) {
  if (!['panel', 'repeat'].includes(boundary))
    throw new Error('Choose panel or repeat');
  if (
    !Array.isArray(tile) ||
    tile.length < 4 ||
    tile.length > 16 ||
    tile.some(
      (row) =>
        typeof row !== 'string' ||
        !/^[01]{4,16}$/.test(row) ||
        row.length !== tile[0].length
    )
  )
    throw new Error('Expected a 4..16 by 4..16 binary drawdown');
  const bad = [];
  function check(axis, line, bits) {
    const n = bits.length;
    const starts = boundary === 'repeat' ? n : n - 3;
    for (let start = 0; start < starts; start++) {
      const positions = [0, 1, 2, 3].map((i) => (i + start) % n);
      if (positions.every((i) => bits[i] === bits[start])) {
        bad.push({ axis, line, positions, bit: bits[start] });
      }
    }
  }
  tile.forEach((bits, r) => check('row', r, bits));
  for (let c = 0; c < tile[0].length; c++)
    check('column', c, tile.map((row) => row[c]).join(''));
  return bad;
}

function* pairs(n) {
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) yield [i, j];
}

// Every changed row and column must gain and lose a one. Four changes
// therefore force a rectangle with opposite corners equal. Check all of them.
export function inspect(tile, boundary) {
  const defects = violations(tile, boundary);
  if (!defects.length)
    return { status: 'pass', defects, checked: 0, repairs: [] };
  let checked = 0;
  const repairs = [];
  for (const [r, s] of pairs(tile.length)) {
    for (const [c, d] of pairs(tile[0].length)) {
      if (
        tile[r][c] !== tile[s][d] ||
        tile[r][d] !== tile[s][c] ||
        tile[r][c] === tile[r][d]
      )
        continue;
      checked++;
      const patched = tile.slice();
      for (const row of [r, s]) {
        const bits = [...tile[row]];
        [bits[c], bits[d]] = [bits[d], bits[c]];
        patched[row] = bits.join('');
      }
      if (!violations(patched, boundary).length)
        repairs.push({ rows: [r, s], columns: [c, d], tile: patched });
    }
  }
  return {
    status: repairs.length ? 'four flips' : 'no four-flip repair',
    defects,
    checked,
    repairs,
  };
}
