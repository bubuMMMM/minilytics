import { AccountHeader } from '../components/AppNav';
import { WaitlistCard } from '../components/WaitlistCard';
import { useEffect, useRef, useState } from 'react';
import { navigate } from '../App';
import { Favicon } from '../components/Icons';
import { Link } from '../components/Link';
import { SitesOverview, scriptMissing } from '../components/SitesOverview';
import { Badge } from '../components/ui';
import { Modal } from '../components/Modal';
import { Sparkline, Trend } from '../components/Sparkline';
import { UiIcon } from '../components/UiIcon';
import { api, type Site } from '../lib/api';
import { fmtNumber } from '../lib/format';
import { useMe } from '../lib/me';

export function Sites() {
  const [sites, setSites] = useState<Site[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const me = useMe();
  const isOwner = me?.role === 'owner';
  // Owners and admins can open Settings › Installation; read-only members cannot.
  const canInstall = !!me && me.role !== 'viewer';

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    api<Site[]>('/api/sites', { signal: controller.signal }).then(setSites).catch((err: Error) => {
      if (!controller.signal.aborted) setLoadError(err.message || 'Impossible de charger les sites.');
    });
    return () => controller.abort();
  }, [attempt]);

  const visibleSites = sites?.filter((site) => (site.name + ' ' + site.domain).toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="min-h-screen bg-canvas">
      <a href="#contenu" className="ml-skip">Aller au contenu</a>
      <AccountHeader current="sites" />

      <main id="contenu" className="mx-auto max-w-[1200px] px-4 pb-24 pt-8 sm:px-6 sm:pt-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] sm:text-[26px]">Mes sites</h1>
            <p className="mt-1 text-[13px] text-ink-3">Choisissez un site pour ouvrir ses statistiques.</p>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            {sites && sites.length > 3 && <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-4"><UiIcon name="search" size={15}/></span><input aria-label="Rechercher un site" className="input !pl-9" type="search" placeholder="Rechercher…" value={search} onChange={(e) => setSearch(e.target.value)}/></div>}
            {isOwner && <button className="btn-dark shrink-0" onClick={() => setAdding(true)}><UiIcon name="plus" size={15}/>Ajouter un site</button>}
          </div>
        </div>

        {!loadError && <SitesOverview sites={sites} />}

        {loadError && <div className="mt-5 rounded-xl border border-line bg-surface p-5" role="alert"><p className="text-sm text-danger">{loadError}</p><button className="btn mt-4" onClick={() => setAttempt(n => n + 1)}>Réessayer</button></div>}
        {!sites && !loadError && <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Chargement des sites">{[0,1,2].map((i)=><div key={i} className="h-[184px] rounded-xl border border-line bg-surface p-5"><div className="ml-skeleton h-4 w-32" /><div className="ml-skeleton mt-2 h-3 w-24" /><div className="ml-skeleton mt-8 h-12 w-full" /></div>)}</div>}

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleSites?.map((site) => {
            const sp = site.spark ?? [];
            const last7 = sp.slice(-7).reduce((x, y) => x + y, 0);
            const prev7 = sp.slice(-14, -7).reduce((x, y) => x + y, 0);
            const missing = scriptMissing(site);
            return (
              <article key={site.id}
                className="group relative flex flex-col rounded-xl border border-line bg-surface p-5 shadow-xs transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas"><Favicon domain={site.domain} size={18} /></span>
                    <div className="min-w-0">
                      {/* Stretched link: the whole card opens the dashboard; the install link below sits above it. */}
                      <Link href={'/site/' + site.id} className="block truncate text-[15px] font-semibold tracking-tight after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent">{site.name}</Link>
                      <p className="truncate font-mono text-[12px] text-ink-3" translate="no">{site.domain}</p>
                    </div>
                  </div>
                  {missing
                    ? <Badge tone="warning" dot>Script non détecté</Badge>
                    : <span className="flex shrink-0 items-center gap-1.5 text-[12px] text-ink-3" aria-label={`${site.online ?? 0} en ligne`}><i className={'inline-block h-1.5 w-1.5 rounded-full ' + (site.online ? 'bg-success' : 'bg-line-strong')} aria-hidden />{site.online ?? 0}</span>}
                </div>
                {missing ? (
                  <div className="mt-5 flex flex-1 flex-col justify-between gap-4 border-t border-line pt-4">
                    <p className="text-[13px] leading-relaxed text-ink-3">Aucune visite reçue pour l’instant. {canInstall ? <>Installez le script sur <span className="font-mono text-ink-2" translate="no">{site.domain}</span> : les statistiques arrivent en quelques secondes.</> : 'Le propriétaire doit encore installer le script de suivi.'}</p>
                    {canInstall && <Link href={`/site/${site.id}/settings/installation`} className="btn-dark relative z-10 self-start">Installer le script <UiIcon name="arrow-right" size={15} /></Link>}
                  </div>
                ) : (<>
                  <div className="mt-5 h-12 text-accent" title="Visiteurs par jour, 14 derniers jours">{sp.length > 1 ? <Sparkline data={sp} height={48} className="text-accent" /> : <div className="mt-11 h-px bg-line" />}</div>
                  <div className="mt-4 flex items-end justify-between gap-3 border-t border-line pt-3 text-[12px] text-ink-3">
                    <div><span className="tnum text-[15px] font-semibold text-ink">{fmtNumber(last7)}</span> <span>visiteurs · 7 j</span> <Trend cur={last7} prev={prev7} /></div>
                    <div className="text-right"><span className="tnum font-medium text-ink-2">{fmtNumber(site.visitors24h ?? 0)}</span> · 24 h</div>
                  </div>
                </>)}
              </article>
            );
          })}

          {sites && sites.length === 0 && <section className="col-span-full rounded-xl border border-line bg-surface p-6 sm:p-10">
            <h2 className="text-xl font-semibold tracking-tight">Connectez votre premier site</h2>
            <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-ink-3">Quelques minutes suffisent pour commencer à voir de vraies visites.</p>
            <ol className="mt-8 grid gap-6 border-t border-line pt-6 sm:grid-cols-3">
              {[
                ['Ajoutez votre domaine', 'Nom, fuseau horaire et devise.'],
                ['Installez le script', 'Une balise dans le <head> de votre site.'],
                ['Explorez les visites', 'Les premières statistiques arrivent en quelques secondes.'],
              ].map(([title, detail], index) => <li key={title}><span className="flex h-6 w-6 items-center justify-center rounded-full border border-line font-mono text-[12px] text-ink-3">{index+1}</span><h3 className="mt-3 text-[14px] font-semibold">{title}</h3><p className="mt-1 text-[13px] leading-relaxed text-ink-3">{detail}</p></li>)}
            </ol>
            <button className="btn-dark mt-8" onClick={() => setAdding(true)}>Ajouter un site <UiIcon name="arrow-right" size={15}/></button>
          </section>}

          {sites && sites.length > 0 && visibleSites?.length === 0 && <p className="col-span-full py-10 text-sm text-ink-3">Aucun site ne correspond à « {search} ».</p>}
        </div>
        {isOwner && <WaitlistCard />}
      </main>
      <AddSite open={adding} onClose={() => setAdding(false)}/>
    </div>
  );
}

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'SGD', 'JPY', 'BRL'];

function AddSite({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [domain, setDomain] = useState('');
  const [name, setName] = useState('');
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [currency, setCurrency] = useState('USD');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current) return;
    setError('');
    if (!domain.trim()) return;
    try { new Intl.DateTimeFormat('en', { timeZone: timezone.trim() }); }
    catch { setError('Fuseau horaire invalide (exemple : Europe/Paris).'); return; }
    submitting.current = true;
    setBusy(true);
    try {
      const site = await api<Site>('/api/sites', { method: 'POST', json: { domain: domain.trim(), name: name.trim(), timezone: timezone.trim(), currency } });
      navigate(`/site/${site.id}/settings`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={() => { if (!submitting.current) onClose(); }} title="Ajouter un site" width="max-w-md">
      <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
        <p className="text-sm text-ink-3">Un petit script à installer, et les premières statistiques arriveront automatiquement.</p>
        <fieldset disabled={busy} className="space-y-4">
        <div>
          <label className="label" htmlFor="site-domain">Domaine</label>
          <input id="site-domain" required autoCapitalize="none" spellCheck={false} aria-describedby="domain-help" className="input" placeholder="example.com" value={domain} onChange={(e) => setDomain(e.target.value)} autoFocus />
          <p id="domain-help" className="mt-1 text-xs text-ink-3">Saisissez un domaine ou une URL complète. Les sous-domaines sont aussi suivis.</p>
        </div>
        <div>
          <label className="label" htmlFor="site-name">Nom du site (facultatif)</label>
          <input id="site-name" maxLength={100} className="input" placeholder="Mon site" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="site-timezone">Fuseau horaire</label>
            <input id="site-timezone" required className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="site-currency">Devise</label>
            <select id="site-currency" className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button className="btn-dark w-full" disabled={busy || !domain.trim()}>
          {busy ? 'Connexion…' : 'Ajouter le site et obtenir le script'}
        </button>
      </form>
    </Modal>
  );
}
