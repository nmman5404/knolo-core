import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

export async function mounted(config, work) {
  const server = spawn(
    process.execPath,
    ['node_modules/@knolo/mcp/bin/knolo-mcp.mjs', '--config', resolve(config)],
    { stdio: ['pipe', 'pipe', 'inherit'], timeout: 20000 }
  );
  const lines = createInterface({ input: server.stdout })[
    Symbol.asyncIterator
  ]();
  let id = 0;
  function send(body) {
    server.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...body }) + '\n');
  }
  async function call(method, params) {
    send({ id: ++id, method, params });
    while (true) {
      const { value, done } = await lines.next();
      assert.ok(!done, 'MCP stream ended before response');
      const data = JSON.parse(value);
      if (data.id === undefined) continue;
      assert.equal(data.id, id);
      if (data.error) throw new Error(data.error.message);
      if (data.result.isError) throw new Error(data.result.content[0].text);
      return data.result;
    }
  }
  try {
    await call('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'kestrel', version: '1.0.0' },
    });
    send({ method: 'notifications/initialized' });
    return await work(
      async (name, args) =>
        (await call('tools/call', { name, arguments: args })).structuredContent
    );
  } finally {
    server.stdin.end();
    server.kill();
  }
}
