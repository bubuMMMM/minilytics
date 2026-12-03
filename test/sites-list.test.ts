import { beforeAll, describe, expect, it, vi } from 'vitest';
import app from '../src/worker/index';
import { forgetSiteListStats, siteListStats } from '../src/worker/insights';
import { makeDb, type PgliteD1 } from './helpers/pglite-d1';

const ORIGIN = 'https://minilytics-six.vercel.app';
const PASSWORD = 'correct horse battery staple';
let db: PgliteD1;
const D1 = () => db as unknown as D1Database;
const env = () => ({ DB: db, ADMIN_PASSWORD: PASSWORD, SESSION_SECRET: 'test-secret', ASSETS: { fetch: () => new Response('') } });
const call = (path: string, init: RequestInit = {}) => app.fetch(new Request(ORIGIN + path, init), env() as any);
let cookie = '';
const list = async () => (await call('/api/sites', { headers: { cookie } })).json<any[]>();

const addSite = (id: string, domain: string) =>
  db.prepare('INSERT INTO sites (id, name, domain, timezone, currency, api_key, dodo_webhook_secret, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, id, domain, 'Europe/Paris', 'EUR', 'ml_secretkey_' + id, 'whsec_' + id, Date.now()).run();
const addSession = (site: string, id: string, visitor: string, at: number) =>
  db.prepare("INSERT INTO sessions (site_id, id, visitor_id, started_at, last_seen_at, source, channel) VALUES (?, ?, ?, ?, ?, 'direct', 'Direct')")
    .bind(site, id, visitor, at, at).run();

beforeAll(async () => {
  db = await makeDb();
  await addSite('live', 'live.test');
  await addSite('empty', 'empty.test');
  const now = Date.now();
  await addSession('live', 's1', 'v1', now - 60_000);
  await addSession('live', 's2', 'v2', now - 3 * 3_600_000);
  await addSession('live', 's3', 'v3', now - 3 * 86_400_000);
  const r = await call('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: JSON.stringify({ password: PASSWORD }) });
  cookie = (r.headers.get('set-cookie') ?? '').split(';')[0];
}, 60_000);

describe('GET /api/sites', () => {
  it('never sends secrets, even to the owner', async () => {
    const sites = await list();
    expect(sites).toHaveLength(2);
    for (const s of sites) {
      expect(s).not.toHaveProperty('api_key');
      expect(s).not.toHaveProperty('dodo_webhook_secret');
      expect(s).not.toHaveProperty('integrations');
    }
    expect(JSON.stringify(sites)).not.toMatch(/ml_secretkey_|whsec_/);
    // The detail endpoint (Settings) still has the key.
    const one = await (await call('/api/sites/live', { headers: { cookie } })).json<any>();
    expect(one.api_key).toBe('ml_secretkey_live');
  });

  it('tells sites without any visit (script not installed) apart', async () => {
    const sites = await list();
    const live = sites.find((s) => s.id === 'live');
    const empty = sites.find((s) => s.id === 'empty');
    expect(empty).toMatchObject({ last_seen_at: null, visitors24h: 0, online: 0 });
    expect(empty.spark).toHaveLength(14);
    expect(typeof live.last_seen_at).toBe('number');
    expect(live).toMatchObject({ visitors24h: 2, online: 1 });
    expect(live.spark.reduce((a: number, b: number) => a + b, 0)).toBe(3);
  });
});

describe('siteListStats cache', () => {
  it('reuses the figures within the TTL, then refreshes them', async () => {
    forgetSiteListStats(D1());
    const t0 = Date.now();
    const first = await siteListStats(D1(), t0);
    db.resetQueries();
    expect(await siteListStats(D1(), t0 + 10_000)).toBe(first);
    expect(db.queries).toBe(0);

    await addSession('empty', 'e1', 've1', t0);
    expect((await siteListStats(D1(), t0 + 10_000)).get('empty')?.lastSeenAt).toBeNull();
    const fresh = await siteListStats(D1(), t0 + 31_000);
    expect(fresh).not.toBe(first);
    expect(fresh.get('empty')?.lastSeenAt).toBe(t0);
    expect(db.queries).toBeGreaterThan(0);
  });

  it('is dropped when a site is deleted', async () => {
    const t0 = Date.now();
    const before = await siteListStats(D1(), t0);
    const del = await call('/api/sites/empty', { method: 'DELETE', headers: { cookie, origin: ORIGIN, 'sec-fetch-site': 'same-origin' } });
    expect(del.status).toBe(200);
    expect(await siteListStats(D1(), t0)).not.toBe(before);
    expect((await list()).map((s) => s.id)).toEqual(['live']);
  });
});

vi.setConfig({ testTimeout: 30_000 });
