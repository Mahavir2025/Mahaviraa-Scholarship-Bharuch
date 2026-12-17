import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createLocalHallTicketPortal } from '../lib/server/hall-ticket-portal.mjs';
import { createLiveHallTicketService, LiveHallTicketError } from '../lib/server/hall-ticket-live.mjs';
import {
  acceptanceHost, acceptanceOrigin, acceptancePort, approvedRecordReferences, localAcceptanceConfig,
} from '../lib/server/hall-ticket-local-policy.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const authority = new URL(acceptanceOrigin).host;
const entry = '/hall-ticket-acceptance';
const api = '/api/hall-ticket';
const pdfPath = /^\/api\/hall-ticket\/pdf\/([a-f0-9]{32})$/;

class AcceptanceSetupError extends Error {}

function send(res, status, headers = {}) {
  res.writeHead(status, { 'Cache-Control': 'private, no-store', ...headers }).end();
}

function isDirectLoopback(req) {
  return req.socket.remoteAddress === acceptanceHost && req.headers.host === authority &&
    (!req.headers.origin || req.headers.origin === acceptanceOrigin) && req.headers['sec-fetch-site'] !== 'cross-site' &&
    !Object.keys(req.headers).some(name => name === 'forwarded' || name === 'x-real-ip' || name.startsWith('x-forwarded-'));
}

export function acceptanceHandler({ config, store, portal, render }) {
  return async (req, res) => {
    try {
      if (!isDirectLoopback(req) || !req.url?.startsWith('/')) return send(res, 403);
      const url = new URL(req.url, acceptanceOrigin);
      if (url.origin !== acceptanceOrigin) return send(res, 403);

      const { pathname } = url;
      const pdfRef = pdfPath.exec(pathname)?.[1];
      const operation = pathname === api || pdfRef;
      const page = pathname === '/' || pathname === entry;
      if (!operation && !page && !pathname.startsWith('/_next/')) return send(res, 404);

      if (!config.isOperator(req.headers.authorization)) {
        const retry = await store.consume('operator-login', 8, 60);
        if (retry > 0) return send(res, 429, { 'Retry-After': String(retry) });
        return send(res, 401, { 'WWW-Authenticate': 'Basic realm="Mahaviraa local acceptance", charset="UTF-8"' });
      }

      if (operation) {
        if (req.method !== 'POST') return send(res, 405, { Allow: 'POST' });
        const headers = new Headers();
        for (const name of ['authorization', 'content-type', 'cookie', 'origin', 'sec-fetch-site']) {
          if (typeof req.headers[name] === 'string') headers.set(name, req.headers[name]);
        }
        const request = new Request(url, { method: 'POST', headers, body: Readable.toWeb(req), duplex: 'half' });
        const response = await portal.handle(request, pdfRef);
        const body = await response.text();
        res.writeHead(response.status, Object.fromEntries(response.headers)).end(body);
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { Allow: 'GET, HEAD' });
      if (pathname === '/') return send(res, 302, { Location: entry });
      // Next only renders the UI and assets here. The operator credential and session stay at the gateway.
      delete req.headers.authorization;
      delete req.headers.cookie;
      req.rawHeaders = req.rawHeaders.filter((_, index, headers) => {
        const name = headers[index - index % 2].toLowerCase();
        return name !== 'authorization' && name !== 'cookie';
      });
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, nosnippet');
      if (page) res.setHeader('Cache-Control', 'private, no-store');
      await render(req, res);
    } catch {
      if (res.headersSent) res.destroy();
      else send(res, 503);
    }
  };
}

export async function startHallTicketAcceptance({ env = process.env, transport, dbPath } = {}) {
  if ([process.env.NODE_ENV, env.NODE_ENV].some(value => value && value !== 'development')) {
    throw new AcceptanceSetupError('Hall Ticket acceptance can only start in development.');
  }
  const localEnv = { ...env, NODE_ENV: 'development' };
  const config = localAcceptanceConfig(localEnv);
  if (!config) {
    throw new AcceptanceSetupError('Configure live mode with MAHAVIRAA_LOCAL_OPERATOR_SECRET and MAHAVIRAA_LOCAL_APPROVED_REFS, and keep MAHAVIRAA_LIVE_PDF_RELEASE=false.');
  }
  // Stop before opening a browser listener if the Apps Script release gate is open or the signed health check fails.
  const health = await createLiveHallTicketService({ env: localEnv, transport }).health();
  if (health.released) throw new AcceptanceSetupError('The Apps Script PDF release gate must be closed for local acceptance.');

  let path = dbPath;
  if (!path) {
    const directory = new URL('../private/hall-ticket-acceptance/', import.meta.url);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    path = fileURLToPath(new URL('state.sqlite', directory));
  }
  const { openAcceptanceStore } = await import('../lib/server/hall-ticket-local-store.mjs');
  const store = openAcceptanceStore(path);
  const portal = createLocalHallTicketPortal({ env: localEnv, store, transport });

  process.env.NODE_ENV = 'development';
  process.env.MAHAVIRAA_LOCAL_ACCEPTANCE_RENDER = '1';
  const { default: next } = await import('next');
  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 });
  const app = next({ dev: true, dir: root, hostname: acceptanceHost, port: acceptancePort, httpServer: server });
  try {
    await app.prepare();
    server.on('request', acceptanceHandler({ config, store, portal, render: app.getRequestHandler() }));
    server.prependListener('upgrade', (req, socket) => {
      if (!isDirectLoopback(req) || !config.isOperator(req.headers.authorization)) socket.destroy();
    });
    await new Promise((ready, reject) => {
      server.once('error', reject);
      server.listen(acceptancePort, acceptanceHost, ready);
    });
  } catch (error) {
    await app.close();
    store.close();
    throw error;
  }
  return {
    server,
    async close() {
      server.closeAllConnections();
      await new Promise(done => server.close(done));
      await app.close();
      store.close();
    },
  };
}

async function command() {
  if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') {
    throw new AcceptanceSetupError('Hall Ticket acceptance can only run in development.');
  }
  const args = process.argv.slice(2);
  if (args.length === 2 && args[0] === '--references') {
    let records;
    try {
      const raw = await readFile(args[1], 'utf8');
      records = JSON.parse(raw.replace(/^\uFEFF/u, ''));
    } catch {
      throw new AcceptanceSetupError('Could not read the private approved registrations JSON file.');
    }
    if (process.env.MAHAVIRAA_LIVE_DATASET !== 'mahaviraa') throw new AcceptanceSetupError('Select the mahaviraa dataset.');
    console.log(approvedRecordReferences(records, process.env.MAHAVIRAA_APPS_SCRIPT_SIGNING_SECRET).join(','));
    return;
  }
  if (args.length) throw new AcceptanceSetupError('Use no arguments to start, or --references followed by the approved JSON file path.');
  await startHallTicketAcceptance();
  console.log('Local Hall Ticket acceptance runs at ' + acceptanceOrigin + entry);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  command().catch(error => {
    if (error instanceof AcceptanceSetupError) console.error(error.message);
    else if (error instanceof LiveHallTicketError) console.error('Hall Ticket acceptance failed (' + error.code + ').');
    else if (error?.code === 'EADDRINUSE') console.error('Port 3107 is already in use.');
    else console.error('Hall Ticket acceptance failed. Check the approved-list file, local configuration and aggregate health.');
    process.exitCode = 1;
  });
}
