import { Favicon } from './Icons';
import { Link } from './Link';
import { LiveDot, Trend } from './Sparkline';
import type { Site } from '../lib/api';
import { fmtNumber } from '../lib/format';

const DAY = 86_400_000;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** A site that never received a single visit: its tracking script is not installed (or not working). */
export const scriptMissing = (s: Site) => s.last_seen_at === null;

/** Visitors per day summed over every site (oldest first), aligned on the 14-day sparklines. */
export function combinedDaily(sites: Site[]): number[] {
  const len = Math.max(0, ...sites.map((s) => s.spark?.length ?? 0));
  return Array.from({ length: len }, (_, i) => sum(sites.map((s) => { const sp = s.spark ?? []; return sp[sp.length - len + i] ?? 0; })));
}

const dayLabel = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** Sparklines are bucketed per UTC day, the last bucket being today. */
const labelFor = (i: number, len: number, now = Date.now()) => dayLabel.format(new Date(now - (len - 1 - i) * DAY));

/** « Vue globale »: every site added together — KPIs, 14-day bars and each site's share of the week. */
export function SitesOverview({ sites }: { sites: Site[] | null }) {
  if (!sites) {
    return (
      <div className="mt-6 h-[268px] rounded-xl border border-line bg-surface p-5" role="status" aria-label="Chargement de la vue globale">
        <div className="ml-skeleton h-4 w-28" />
        <div className="ml-skeleton mt-6 h-10 w-full" />
        <div className="ml-skeleton mt-6 h-24 w-full" />
      </div>
    );
  }
  if (!sites.length) return null;

  const daily = combinedDaily(sites);
  const last7 = sum(daily.slice(-7));
  const prev7 = sum(daily.slice(-14, -7));
  const day24 = sum(sites.map((s) => s.visitors24h ?? 0));
  const online = sum(sites.map((s) => s.online ?? 0));
  const missing = sites.filter(scriptMissing).length;
  const max = Math.max(1, ...daily);
  const peak = daily.indexOf(Math.max(...daily));

  const shares = sites
    .map((s) => ({ site: s, n: sum((s.spark ?? []).slice(-7)) }))
    .sort((a, b) => b.n - a.n);
  const top = shares.slice(0, 5);
  const rest = shares.length - top.length;

  const kpis = [
    { label: 'Visiteurs · 7 j', value: fmtNumber(last7), extra: <Trend cur={last7} prev={prev7} /> },
    { label: 'Visiteurs · 24 h', value: fmtNumber(day24) },
    { label: 'En ligne', value: fmtNumber(online), dot: true },
    {
      label: 'Sites',
      value: fmtNumber(sites.length),
      extra: missing ? <span className="text-[12px] font-medium text-warning">{missing} sans script</span> : null,
    },
  ];

  const summary = daily.length
    ? `Visiteurs par jour, tous sites confondus, sur ${daily.length} jours : ${fmtNumber(sum(daily))} au total, pic de ${fmtNumber(daily[peak])} le ${labelFor(peak, daily.length)}.`
    : 'Pas encore de données.';

  return (
    <section aria-labelledby="vue-globale" className="mt-6 overflow-hidden rounded-xl border border-line bg-surface shadow-xs">
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 id="vue-globale" className="text-[14px] font-semibold tracking-tight">Vue globale</h2>
        <p className="text-[12px] text-ink-3">{sites.length > 1 ? `${sites.length} sites additionnés` : '1 site'} · 14 derniers jours</p>
      </div>

      <dl className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="min-w-0 bg-surface px-4 py-3.5 sm:px-5">
            <dt className="flex items-center gap-1.5 truncate text-[12px] text-ink-3">{k.dot && <LiveDot on={online > 0} />}{k.label}</dt>
            <dd className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="tnum text-xl font-semibold tracking-tight sm:text-2xl">{k.value}</span>
              {k.extra}
            </dd>
          </div>
        ))}
      </dl>

      <div className={sites.length > 1 ? 'grid lg:grid-cols-[minmax(0,1fr)_320px]' : ''}>
        <figure className="px-4 py-4 sm:px-5">
          <figcaption className="text-[12px] text-ink-3">Visiteurs par jour</figcaption>
          <div className="mt-3 flex h-[96px] items-end gap-[3px] border-b border-line sm:gap-1" role="img" aria-label={summary}>
            {daily.map((v, i) => {
              const today = i === daily.length - 1;
              return (
                <div
                  key={i}
                  className={`flex-1 rounded-t-[3px] transition-colors ${today ? 'bg-accent/40 hover:bg-accent/60' : 'bg-accent/80 hover:bg-accent'}`}
                  style={{ height: `${(v / max) * 100}%`, minHeight: v ? 2 : 0 }}
                  title={`${labelFor(i, daily.length)}${today ? ' (en cours)' : ''} : ${fmtNumber(v)} visiteur${v > 1 ? 's' : ''}`}
                />
              );
            })}
          </div>
          {daily.length > 1 && (
            <div className="mt-1.5 flex justify-between text-[11px] text-ink-4" aria-hidden>
              <span>{labelFor(0, daily.length)}</span>
              <span>Aujourd’hui</span>
            </div>
          )}
        </figure>

        {sites.length > 1 && (
          <div className="border-t border-line px-4 py-4 sm:px-5 lg:border-l lg:border-t-0">
            <h3 className="text-[12px] text-ink-3">Répartition · 7 j</h3>
            <ul className="mt-3 space-y-2.5">
              {top.map(({ site, n }) => (
                <li key={site.id}>
                  <Link href={'/site/' + site.id} className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                    <div className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="flex min-w-0 items-center gap-2">
                        <Favicon domain={site.domain} size={14} />
                        <span className="truncate group-hover:underline">{site.name}</span>
                      </span>
                      <span className="tnum shrink-0 text-ink-2">
                        {fmtNumber(n)} <span className="text-ink-4">· {last7 ? Math.round((n / last7) * 100) : 0} %</span>
                      </span>
                    </div>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-well">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${last7 ? (n / last7) * 100 : 0}%` }} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            {rest > 0 && <p className="mt-3 text-[12px] text-ink-3">+ {rest} autre{rest > 1 ? 's' : ''} site{rest > 1 ? 's' : ''}</p>}
          </div>
        )}
      </div>
    </section>
  );
}
