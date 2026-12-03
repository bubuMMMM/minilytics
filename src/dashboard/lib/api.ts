export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: init?.json !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const data = await res.json().catch(() => ({})) as { error?: string };
  if (res.status === 401 && !path.startsWith('/api/auth')) {
    window.dispatchEvent(new Event('ml:logout'));
  }
  if (!res.ok) throw new ApiError(res.status, data.error ?? res.statusText);
  return data as T;
}

export interface Site {
  id: string;
  name: string;
  domain: string;
  timezone: string;
  currency: string;
  /** Only in GET /api/sites/:id (Settings); the /api/sites list never carries secrets. */
  api_key?: string;
  dodo_webhook_secret?: string | null;
  created_at: number;
  is_public?: number;
  visitors24h?: number;
  online?: number;
  spark?: number[];
  /** Last visit seen on this site; null when the tracking script never sent anything (list only). */
  last_seen_at?: number | null;
}

export interface Kpis {
  visitors: number;
  sessions: number;
  pageviews: number;
  bounceRate: number;
  avgDuration: number;
  revenue: number;
  payments: number;
  customers: number;
  conversionRate: number;
  revenuePerVisitor: number;
}

export interface Overview {
  range: { from: number; to: number; granularity: 'hour' | 'day' | 'week' | 'month' };
  currency: string;
  decimals: number;
  current: Kpis;
  previous: Kpis;
  online: number;
  series: {
    bucket: string; visitors: number; pageviews: number; revenue: number; payments: number; prevVisitors?: number;
    sessions?: number; customers?: number; conversionRate?: number; revenuePerVisitor?: number; bounceRate?: number; avgDuration?: number;
  }[];
}

export interface BreakdownRow {
  label: string | null;
  visitors: number;
  pageviews?: number;
  revenue: number;
  customers: number;
  extra?: string | null;
}

export type FilterOp = 'is' | 'not' | 'contains';
/** A filter value: a plain string means « est » (legacy URLs keep working). */
export type FilterValue = string | { op: FilterOp; v: string };
export type Filters = Record<string, FilterValue>;
export const filterParts = (v: FilterValue): { op: FilterOp; v: string } => (typeof v === 'string' ? { op: 'is', v } : v);

export interface Query {
  period: string;
  from?: string;
  to?: string;
  granularity?: string;
  filters: Filters;
}

export function qs(q: Query, extra: Record<string, string | number> = {}) {
  const p = new URLSearchParams();
  p.set('period', q.period);
  if (q.from) p.set('from', q.from);
  if (q.to) p.set('to', q.to);
  if (q.granularity) p.set('granularity', q.granularity);
  if (Object.keys(q.filters).length) p.set('filters', JSON.stringify(q.filters));
  for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
  return p.toString();
}

export interface Realtime {
  now: number;
  online: number;
  perMinute: number[];
  pages: { label: string | null; visitors: number }[];
  sources: { label: string | null; visitors: number }[];
  recent: { ts: number; type: string; name: string | null; path: string | null; visitor_id: string; country: string | null; source: string | null; device: string | null; browser: string | null }[];
}
