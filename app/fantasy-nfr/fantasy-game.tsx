'use client';
import { useEffect, useState } from 'react';
import { emptyLeague, fantasyCap, fantasyDeadline, fantasyEvents, fantasyMoney as money, type FantasyEvent, type FantasyLeague, type FantasyTeam } from '../lib/fantasy-nfr';
import Leaderboard from './leaderboard';
import styles from './fantasy.module.css';
const tokenStorageKey = 'rodeodaily.newsAdminToken';
type Stored = { state: FantasyLeague; revision: number; isAdmin?: boolean; editableTeamIds?: string[] };
export default function FantasyGame() {
  const [access, setAccess] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [connected, setConnected] = useState(false);
  const [stored, setStored] = useState<Stored>({ state: emptyLeague, revision: 0 });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [team, setTeam] = useState<Partial<FantasyTeam>>({ name: '', picks: {} as FantasyTeam['picks'] });
  const [clock, setClock] = useState(Date.now());
  const [confirmLock, setConfirmLock] = useState(false);
  useEffect(() => { const id = setInterval(() => setClock(Date.now()), 1000); return () => clearInterval(id); }, []);
  useEffect(() => {
    const token = window.localStorage.getItem(tokenStorageKey);
    if (token) setAccess(token);
    void request(undefined, token ?? '');
    const sync = (event: StorageEvent) => {
      if (event.key !== tokenStorageKey && event.key !== null) return;
      clearSession(false);
      if (event.newValue) setAccess(event.newValue);
      void request(undefined, event.newValue ?? '');
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
    // Reuse the existing admin session once on mount and when another tab changes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function clearSession(remove = true) {
    if (remove) window.localStorage.removeItem(tokenStorageKey);
    setAccess(''); setConnected(false); setStored({ state: emptyLeague, revision: 0 });
    setTeam({ name: '', picks: {} as FantasyTeam['picks'] });
  }
  async function login() {
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/admin/news/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const data = await response.json();
      if (!response.ok || !data.accessToken) throw new Error(data.error || 'Unable to sign in.');
      window.localStorage.setItem(tokenStorageKey, data.accessToken);
      setAccess(data.accessToken); setPassword('');
      await request(undefined, data.accessToken);
    } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); }
  }
  const league = stored.state;
  const locked = league.locked || clock >= Date.parse(fantasyDeadline);
  async function request(action?: string, activeToken = access) {
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/fantasy-nfr', { method: action ? 'POST' : 'GET', cache: 'no-store', headers: { Authorization: `Bearer ${activeToken}`, 'Content-Type': 'application/json' }, ...(action ? { body: JSON.stringify({ action, revision: stored.revision, team }) } : {}) });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) clearSession();
        throw new Error(data.error || 'Unable to save.');
      }
      setStored(data); setConnected(true);
      if (action === 'save') setTeam({ name: '', picks: {} as FantasyTeam['picks'] });
      setMessage(action === 'save' ? 'Team saved to Supabase.' : action === 'refresh-names' ? `${data.nameRefresh?.changed ?? 0} qualifier names updated. ${data.nameRefresh?.unmatched ?? 0} unmatched. Teams, picks, ranks, and prices preserved.` : action === 'roster' ? 'Qualifier prices frozen in Supabase.' : action === 'lock' ? 'All teams are locked.' : 'League loaded from Supabase.');
    } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); }
  }
  const spend = Object.entries(team.picks ?? {}).reduce((sum, [event, id]) => sum + (league.roster.find(a => a.event === event && a.id === id)?.cost ?? 0), 0);
  return <main className={styles.game}>
    <header className={styles.hero}><span className={styles.eyebrow}>PERSONAL LEAGUE · LAS VEGAS</span><h1>2026 NFR Fantasy</h1><p>Your crew. Eight picks. Ten nights.</p><div className={styles.stats}><div><small>SALARY CAP</small><strong>$650,000</strong></div><div><small>FORMAT</small><strong>8 contestants · 10 rounds</strong></div><div><small>LINEUPS</small><strong>{locked ? 'Locked' : 'Open until Round 1'}</strong></div></div></header>
    <section className={styles.panel}><h2>Play with your crew</h2><p>Enter your name and choose your team below. No account needed. Teams you create can be edited from this browser until picks lock.</p><div className={styles.toolbar}><button disabled={busy} onClick={() => request()}>{busy ? 'Loading…' : 'Refresh league'}</button><button className={styles.secondary} onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); setMessage('Game link copied.'); } catch { setMessage('Share the address in your browser to invite players.'); } }}>Copy invite link</button></div><details><summary>League admin</summary><p>Use your existing Rodeo Daily admin login for league management.</p>{access ? <button className={styles.secondary} disabled={busy} onClick={() => { clearSession(); void request(undefined, ''); }}>Sign out</button> : <form onSubmit={e => { e.preventDefault(); void login(); }} className={styles.toolbar}><label>Admin email<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label><button disabled={busy}>{busy ? 'Signing in…' : 'Admin sign in'}</button></form>}{stored.isAdmin && league.roster.length > 0 && <div className={styles.toolbar}><button disabled={busy} onClick={() => request('refresh-names')}>Refresh qualifier names</button><span>Updates names only; preserves all teams, picks, prices, and ranks.</span></div>}</details><p role="status" aria-live="polite">{message}</p></section>
    {connected && <><Leaderboard league={league} editableTeamIds={stored.editableTeamIds} locked={locked} onEdit={entry => { setTeam({ ...entry, picks: { ...entry.picks } }); document.getElementById('fantasy-team-entry')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} /><section className={styles.panel}><h2>The ground rules</h2><p>Pick one contestant in each event, including one header and one heeler. Prices run from $150,000 for first to $10,000 for fifteenth, based on the standings saved when you freeze qualifiers. Spend up to $650,000. Teams score their contestants’ posted NFR round and average prize money. Season earnings and qualification bonuses do not count. Equal totals share a place.</p><p>Teams lock December 3 at 5:45 p.m. Pacific (7:45 p.m. Central), or when you lock them earlier. No substitutions, tie-breaker teams, or extras.</p>{!league.roster.length && stored.isAdmin && <><p>Freeze the pre-NFR standings before entering teams. Prices stay fixed as results arrive.</p><button disabled={busy || locked} onClick={() => request('roster')}>Load &amp; freeze qualifiers</button></>}</section>
    {league.roster.length > 0 && <section id="fantasy-team-entry" className={styles.panel}><div className={styles.heading}><h2>{team.id ? 'Edit team' : 'Enter a team'}</h2><strong>{locked ? 'Picks locked' : `${money(fantasyCap - spend)} remaining`}</strong></div>{!locked ? <form onSubmit={e => { e.preventDefault(); request('save'); }}><label>Player name<input required maxLength={80} value={team.name ?? ''} onChange={e => setTeam({ ...team, name: e.target.value })} placeholder="Who is playing?" /></label><div className={styles.picks}>{Object.entries(fantasyEvents).map(([event, label]) => <label key={event}>{label}<select required value={team.picks?.[event as FantasyEvent] ?? ''} onChange={e => setTeam({ ...team, picks: { ...team.picks!, [event]: Number(e.target.value) } })}><option value="">Choose a contestant</option>{league.roster.filter(a => a.event === event).sort((a,b) => a.rank - b.rank).map(a => <option key={a.id} value={a.id}>#{a.rank} {a.name} · {money(a.cost)}</option>)}</select></label>)}</div><div className={styles.toolbar}><button disabled={busy || spend > fantasyCap}>Save team</button>{team.id && <button type="button" className={styles.secondary} onClick={() => setTeam({ name: '', picks: {} as FantasyTeam['picks'] })}>Cancel edit</button>}<span className={spend > fantasyCap ? styles.error : ''}>{money(spend)} / $650,000</span></div></form> : <p>Lineups are fixed for all ten rounds.</p>}</section>}
    {stored.isAdmin && !locked && league.teams.length > 0 && <section className={styles.panel}><h2>Ready for the first round?</h2><p>Lock every team now. This cannot be undone from the game.</p>{confirmLock ? <div className={styles.toolbar}><button disabled={busy} onClick={() => { request('lock'); setConfirmLock(false); }}>Confirm: lock all teams</button><button className={styles.secondary} onClick={() => setConfirmLock(false)}>Keep editing</button></div> : <button className={styles.secondary} onClick={() => setConfirmLock(true)}>Lock all teams</button>}</section>}</>}
    <p className={styles.note}>Unlisted game · Anyone with the link can play and view names and picks. Your browser remembers which teams you created. Keep this browser’s cookies to edit your teams.</p>
  </main>;
}
