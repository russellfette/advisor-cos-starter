// Advisor chief of staff starter: a Cloudflare Worker that serves shared state to Claude as a
// remote MCP connector. Minimal Streamable HTTP transport: JSON-RPC over POST, JSON responses.
//
// Connector URL: https://<your-worker>.workers.dev/mcp/<token>
// The token picks the client. Register one connector per client, each in that client's project.

import { TOOLS, callTool } from './tools.js';

const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER_INFO = { name: 'advisor-cos-state', version: '0.1.0' };

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function clientForToken(db, token) {
  if (!token || token.length < 32) return null;
  const hash = await sha256Hex(token);
  return db
    .prepare('SELECT c.id, c.slug, c.name FROM credentials k JOIN clients c ON c.id = k.client_id WHERE k.token_hash = ? AND k.revoked = 0')
    .bind(hash).first();
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

async function handleMessage(msg, env, client) {
  const { id, method, params = {} } = msg;
  const isNotification = id === undefined || id === null;

  switch (method) {
    case 'initialize': {
      const asked = params.protocolVersion;
      const protocolVersion = PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0];
      return rpcResult(id, {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
        instructions: `Shared state for ${client.name}. Call whoami first and stop if it is not the client you expect.`,
      });
    }
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, { tools: TOOLS });
    case 'tools/call': {
      try {
        const out = await callTool(env.DB, client, params.name, params.arguments || {});
        return rpcResult(id, { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] });
      } catch (e) {
        return rpcResult(id, { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true });
      }
    }
    default:
      if (isNotification) return null; // notifications/initialized and friends need no reply
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/mcp\/([A-Za-z0-9_-]+)\/?$/);
    if (!m) return new Response('Not found', { status: 404 });

    const client = await clientForToken(env.DB, m[1]);
    // 404, not 401: a 401 makes MCP clients start an OAuth flow this starter does not serve.
    if (!client) return new Response('Not found', { status: 404 });

    if (request.method === 'GET') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });
    if (request.method === 'DELETE') return new Response(null, { status: 204 });
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    let body;
    try {
      body = await request.json();
    } catch {
      return json(rpcError(null, -32700, 'Parse error'), 400);
    }

    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map((msg) => handleMessage(msg, env, client)))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202 });
    }
    const out = await handleMessage(body, env, client);
    return out ? json(out) : new Response(null, { status: 202 });
  },
};
