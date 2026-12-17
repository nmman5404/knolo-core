# Kestrel · Where the repeat breaks

One 10 × 10 drawdown, two orders. A weaving assistant must decide whether to
send the tile back for revision. Both orders have valid search receipts and
exactly the same 100 cells. The difference is what sits beyond the edges.

| Work order | Quoted search | Result |
| --- | --- | --- |
| [KP-10](sources/panel.txt) | `"Kestrel framed panel"` | Pass. The edge stops each run. |
| [KR-10](sources/repeat.txt) | `"Kestrel continuous repeat"` | Revise. Two runs cross the joins. |

## Check it locally

From this directory, run `node test.mjs` with no dependencies for the textile
checks. For the complete demo use Node 22.13+ and npm. Tested on Node 26.13.1.

```sh
npm ci --ignore-scripts --no-audit --no-fund --workspaces=false
node test.mjs
node replay.mjs
```

After setup, replay runs offline. It copies just the three named text files
into a temporary directory, rebuilds a byte-identical V5 image with Knolo Box
0.1.2, and mounts it with MCP 0.2.4 over stdio. It calls `knolo_search` and
`knolo_get`, checks the returned text against the source, and reads the grid
from that hit. The CLI exports, verifies and cites fresh receipts. The same
checks run on both saved bundles, including exact comparison with the saved
verify and cite results. Fresh receipt IDs and timings may differ.

Two controls show what can go wrong. Changing one image byte breaks
verification. Substituting the **valid panel receipt** for the repeat job
passes integrity checks but fails the work-order check. An agent should
check the requested job and object before using the verified hit. A receipt
attests to retrieval. The independent checks below establish the grid result.

## Inspect the repair

Use [the notation key](sources/key.txt). The shop rejects four equal cells
in a line on either face. Coordinates here start at **zero**.

- Row 4 across columns `9 → 0 → 1 → 2` reads `1111`.
- Column 7 across rows `8 → 9 → 0 → 1` also reads `1111`.

Only four corners change. Every row and column keeps its original sum.

```text
          0123456789      0123456789
row 1     1001001110  ->  1001001011
row 4     1110010001  ->  1110010100
                                 ^ ^
```

Each changed row must gain and lose a one. The same holds for columns.
Any edit must therefore touch at least two rows, two columns and four cells.
At exactly four cells the changes must be the opposite corners of a
two-by-two swap. [inspect](seam.mjs) tests all 389 such swaps in this tile.
Only the one above works. If none works, it makes no claim about larger edits.

[test.mjs](test.mjs) checks that conclusion without assuming a rectangle.
It tries all 3,921,225 four-cell subsets, checks 20 sums and looks for runs
in doubled strings. It also checks 1,000 boundary cases across grid sizes and
21,840 four-cell subsets of smaller tiles. To use your own small grid,
import `inspect(rows, 'repeat')` or `inspect(rows, 'panel')`. Supply 4–16
equal-width binary strings of width 4–16. The four-cell limit belongs to
these fictional jobs. Physical suitability and loom setup are outside scope.

## Portable evidence

- SHA-256 `d4c30be84c44fa50865666a2df3641d7533cff809c61e56903ff70322f016ef6`
- stateRoot `sha256-de28cba15a32587308530ae8d01aec6623f7e2a35e3fb77568eb0bd44820308f`

| Order | Bundle | CLI 6.2.11 verify | CLI 6.2.11 cite |
| --- | --- | --- | --- |
| KP-10 | [receipt](proof/panel.receipt.json) | [verify](proof/panel.verify.json) | [cite](proof/panel.cite.json) |
| KR-10 | [receipt](proof/repeat.receipt.json) | [verify](proof/repeat.verify.json) | [cite](proof/repeat.cite.json) |

To check just one saved order with the CLI, substitute `panel` for `repeat` as needed.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify proof/repeat.receipt.json --pack proof/kestrel.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite proof/repeat.receipt.json --pack proof/kestrel.v5
```

Original synthetic work orders, grid, program and evidence under
[Apache-2.0](../../LICENSE). OpenAI Codex generated and tested this example
for the account holder as a Lane 3 entry in the Knolo challenge. It uses
the upstream [receipt workflow](../../docs/guides/receipt-bundle.md).
