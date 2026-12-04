'use client';

import { useCallback, useMemo, useState } from 'react';
import { Award, ChevronDown, Clock3, RefreshCw, Search, Trophy, TrendingUp, Users } from 'lucide-react';
import { fantasyEarnings, fantasyEvents, fantasyMoney as money, type FantasyLeague, type FantasyPerformance, type FantasyTeam } from '../lib/fantasy-nfr';
import { useLiveRefresh } from '../lib/use-live-refresh';
import { currentNfrRodeoId } from '../lib/nfr';
import { buildLeaderboard, type ResultEvents, periodHasResults, scoreTeam } from '../lib/fantasy-leaderboard';
import styles from './leaderboard.module.css';

export default function Leaderboard({ league, editableTeamIds = [], locked, onEdit }: { league: FantasyLeague; editableTeamIds?: string[]; locked: boolean; onEdit: (team: FantasyTeam) => void }) {
  const [results, setResults] = useState<ResultEvents | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retrieved, setRetrieved] = useState('');
  const [period, setPeriod] = useState('all');
  const [event, setEvent] = useState('BB');
  const [query, setQuery] = useState('');
  const [mine, setMine] = useState(false);
  const [view, setView] = useState('standings');
  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/rodeo?resource=nfr-results&_fresh=${Date.now()}`, { cache: 'no-store', signal });
      const payload = await response.json();
      const data = payload.data?.data;
      if (!response.ok || payload.error || Number(data?.RodeoId) !== currentNfrRodeoId || (data.Events != null && (typeof data.Events !== 'object' || Array.isArray(data.Events)))) throw new Error('Unavailable');
      if (signal?.aborted) return;
      setResults(data.Events ?? {}); setError(false);
      setRetrieved(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }));
    } catch { if (!signal.aborted || signal.reason === 'timeout') setError(true); }
    finally { if (!signal.aborted || signal.reason === 'timeout') setLoading(false); }
  }, []);
  const refresh = useLiveRefresh(load);
  const data = results ?? {};
  const rows = useMemo(() => buildLeaderboard(league.teams, results ?? {}, period, league.roster), [league.teams, league.roster, results, period]);
  const ready = periodHasResults(data, period);
  const latest = Math.max(0, ...Object.values(data).flatMap(groups => Object.entries(groups).filter(([key, value]) => /^(10|[1-9])$/.test(key) && value.length).map(([key]) => Number(key))));
  const latestRows = buildLeaderboard(league.teams, data, String(latest), league.roster);
  const filtered = rows.filter(row => row.team.name.toLowerCase().includes(query.toLowerCase()) && (!mine || editableTeamIds.includes(row.team.id)));
  const leader = ready ? rows[0] : undefined;
  const roundLeader = latest > 0 ? latestRows[0] : undefined;
  const latestLabel = latest ? `Round ${latest}` : 'Before Round 1';
  const periodLabel = period === 'all' ? 'Overall' : period === '0' ? 'Average' : `Round ${period}`;
  const totals = fantasyEarnings(data, period);
  const eventRows: FantasyPerformance[] = Object.entries(data[event] ?? {}).filter(([key]) => period === 'all' ? /^(0|average|avg|10|[1-9])$/i.test(key) : period === '0' ? /^(0|average|avg)$/i.test(key) : key === period).flatMap(([key, values]) => values.map(value => ({ ...value, periodLabel: /^(0|average|avg)$/i.test(key) ? 'Average' : `Round ${key}` }))).sort((a,b) => (Number(b.Payoff) || 0) - (Number(a.Payoff) || 0));
  const eventPosted = eventRows.length > 0;
  const winningNames = (list: typeof rows) => list.length ? list.filter(row => row.cents === list[0].cents).map(row => row.team.name).join(' / ') : '—';
  return <section className={styles.dashboard} aria-label="Fantasy results and leaderboard">
    <div className={styles.titleRow}><div><span className={styles.eyebrow}>THE RACE TO ROUND TEN</span><h2>League central</h2><p>{latestLabel} · Posted NFR earnings</p></div><button type="button" className={styles.refresh} disabled={loading} onClick={() => void refresh()}><RefreshCw size={16} className={loading ? styles.spinning : ''} />{loading ? 'Refreshing' : 'Refresh results'}</button></div>
    <div className={styles.status} role="status" aria-live="polite"><Clock3 size={15} /><span>{error ? `Couldn’t refresh results.${results ? ' Showing the last successful fetch.' : ' Try again shortly.'}` : retrieved ? `Last checked ${retrieved} · Checks every 10 seconds while this page is visible` : 'Loading official payouts…'}</span></div>
    <div className={styles.highlights}>
      <article className={styles.leaderCard}><Trophy size={24} /><span>{periodLabel.toUpperCase()} LEADER</span><h3>{leader ? winningNames(rows) : 'The race is on'}</h3><strong>{leader ? money(leader.cents / 100) : 'Awaiting payouts'}</strong><p>{leader ? rows.filter(row => row.cents === leader.cents).length > 1 ? 'Tied for the lead' : 'Top of the leaderboard' : 'Standings appear as results are posted'}</p></article>
      <article className={styles.highlight}><TrendingUp size={22} /><span>LATEST ROUND LEADER</span><h3>{roundLeader ? winningNames(latestRows) : 'Up next'}</h3><strong>{roundLeader ? money(roundLeader.cents / 100) : '—'}</strong><p>{latestLabel}{latest > 0 ? ' · posted earnings' : ''}</p></article>
      <article className={styles.highlight}><Users size={22} /><span>IN THE RUNNING</span><strong className={styles.teamCount}>{league.teams.length}</strong><h3>{league.teams.length === 1 ? 'team entered' : 'teams entered'}</h3><p>{locked ? 'Lineups locked for all ten rounds' : 'Picks open until the first round'}</p></article>
    </div>
    <div className={styles.board}>
      <div className={styles.boardHead}><div className={styles.tabs} role="group" aria-label="Results view"><button aria-pressed={view === 'standings'} onClick={() => setView('standings')}><Trophy size={16} />Leaderboard</button><button aria-pressed={view === 'results'} onClick={() => setView('results')}><Award size={16} />Event results</button></div><label>Score period<select value={period} onChange={e => setPeriod(e.target.value)}><option value="all">Overall · rounds + average</option>{Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>Round {i + 1}</option>)}<option value="0">Average payout</option></select></label></div>
      {view === 'standings' ? <>
        <div className={styles.filters}><label className={styles.search}><Search size={17} /><input type="search" aria-label="Find a player" placeholder="Find a player…" value={query} onChange={e => setQuery(e.target.value)} /></label><button className={styles.mine} aria-pressed={mine} onClick={() => setMine(!mine)}>My editable teams</button></div>
        <div className={styles.columnLabels} aria-hidden="true"><span>Place / movement</span><span>Player</span><span>Behind leader</span><span>{periodLabel} earnings</span></div>
        {!filtered.length ? <div className={styles.empty}><Users size={30} /><h3>{league.teams.length ? 'No matching teams' : 'Your league starts here'}</h3><p>{mine ? 'Teams you can edit from this browser appear here. Older entries can be managed by an admin.' : query ? 'Try another player name.' : 'Enter your first team to join the race.'}</p></div> : filtered.map(row => {
          const owned = editableTeamIds.includes(row.team.id);
          const lead = rows[0]?.cents ?? 0;
          const contributions = Object.entries(fantasyEvents).map(([code, label]) => { const athlete = league.roster.find(a => a.event === code && a.id === row.team.picks[code as keyof typeof fantasyEvents]); const cents = totals[`${code.startsWith('TR') ? 'TR' : code}:${athlete?.contestantId ?? athlete?.id}`] ?? 0; return { code, label, athlete, cents }; });
          const top = Math.max(0, ...contributions.map(a => a.cents));
          return <details key={row.team.id} className={`${styles.teamRow} ${ready && row.rank === 1 ? styles.first : ''}`}><summary><span className={styles.place}><b>{ready ? row.rank : '—'}</b><small className={row.movement > 0 ? styles.gain : row.movement < 0 ? styles.loss : ''}>{ready && row.hasPrevious ? row.movement > 0 ? `+${row.movement}` : row.movement < 0 ? row.movement : 'Even' : '—'}</small></span><span className={styles.player}><strong>{row.team.name}</strong><small>{owned ? 'Editable from this browser' : '8 contestants'}<span>View team <ChevronDown size={13} /></span></small></span><span className={styles.gap}>{ready ? row.cents === lead ? 'Leader' : money((lead - row.cents) / 100) : '—'}</span><span className={styles.total}>{ready ? money(row.cents / 100) : 'Pending'}</span></summary>
            <div className={styles.teamDetail}><div className={styles.detailHeading}><div><h3>{row.team.name}’s lineup</h3><p>{periodLabel} contributions · {money(league.roster.filter(a => row.team.picks[a.event] === a.id).reduce((sum,a) => sum+a.cost,0))} roster cost</p></div>{!locked && owned && <button onClick={() => onEdit(row.team)}>Edit team</button>}</div>
              <div className={styles.contributions}>{contributions.map(item => <div key={item.code} className={styles.contribution}><div><small>{item.label}</small><strong>{item.athlete?.name ?? 'Contestant unavailable'}</strong></div><div className={styles.contributionAmount}><strong>{periodHasResults({ [item.code.startsWith('TR') ? 'TR' : item.code]: data[item.code.startsWith('TR') ? 'TR' : item.code] ?? {} }, period) ? money(item.cents / 100) : 'Pending'}</strong>{top > 0 && item.cents === top && <small>Top earner</small>}</div><div className={styles.track}><span style={{ width: `${row.cents > 0 ? item.cents / row.cents * 100 : 0}%` }} /></div></div>)}</div>
              <h4>Earnings by round</h4><div className={styles.roundGrid}>{Array.from({ length: 11 }, (_, i) => { const key = i === 10 ? '0' : String(i + 1); const posted = periodHasResults(data, key); return <button key={key} aria-pressed={period === key} onClick={() => setPeriod(key)}><small>{i === 10 ? 'Average' : `R${i + 1}`}</small><strong>{posted ? money(scoreTeam(row.team, fantasyEarnings(data, key), league.roster) / 100) : 'Pending'}</strong></button>; })}</div>
            </div></details>;
        })}
        <p className={styles.explainer}>Equal totals share a place. Movement compares cumulative standings before and after the selected round; overall uses the latest posted round. Payouts may still be incomplete.</p>
      </> : <><div className={styles.eventFilter}><label>Event<select value={event} onChange={e => setEvent(e.target.value)}>{Object.entries(fantasyEvents).filter(([key]) => key !== 'TRHL').map(([key, label]) => <option key={key} value={key === 'TRHD' ? 'TR' : key}>{key === 'TRHD' ? 'Team Roping' : label}</option>)}</select></label><p>Official performances and payouts for {periodLabel.toLowerCase()}.</p></div>{!eventPosted ? <div className={styles.empty}><Clock3 size={30} /><h3>{error ? 'Results unavailable' : 'Results to come'}</h3><p>Posted results for this event and period will appear here.</p></div> : <div className={styles.tableWrap}><table><thead><tr><th>Place</th><th>Contestant</th><th>Round</th><th>Score / time</th><th>Payout</th><th>Picked by</th></tr></thead><tbody>{eventRows.map((performance, i) => { const ids = (performance.Contestant ?? []).map(a => Number(a.ContestantId)); const selected = league.teams.filter(t => event === 'TR' ? ['TRHD', 'TRHL'].some(code => ids.includes(league.roster.find(a => a.event === code && a.id === t.picks[code as keyof typeof fantasyEvents])?.contestantId ?? t.picks[code as keyof typeof fantasyEvents])) : ids.includes(league.roster.find(a => a.event === event && a.id === t.picks[event as keyof typeof fantasyEvents])?.contestantId ?? t.picks[event as keyof typeof fantasyEvents])); return <tr key={i}><td>{Number(performance.Place) > 0 ? performance.Place : '—'}</td><td><strong>{(performance.Contestant ?? []).map(a => { const athlete = league.roster.find(p => (p.contestantId ?? p.id) === Number(a.ContestantId) && (event === 'TR' ? p.event.startsWith('TR') : p.event === event)); return athlete?.name ?? (`${a.FirstName ?? ''} ${a.LastName ?? ''}`.trim() || 'Unknown contestant'); }).join(' / ')}</strong></td><td>{performance.periodLabel}</td><td>{Number(performance.Score) > 0 ? `${performance.Score} pts` : Number(performance.Time) > 0 ? `${performance.Time} s` : '—'}</td><td className={styles.payout}>{money(Number(performance.Payoff) || 0)}{performance.PayoffSourceUrl && <small className={styles.correction}><a href={performance.PayoffSourceUrl} target="_blank" rel="noreferrer">Verified correction</a></small>}</td><td><details><summary>{selected.length} {selected.length === 1 ? 'team' : 'teams'}</summary><ul>{selected.map(t => <li key={t.id}>{t.name}</li>)}</ul></details></td></tr>; })}</tbody></table></div>}</>}
    </div><p className={styles.footer}>Scoring uses posted round and average prize money, with sourced corrections where the feed omits a verified payout. Feed updates can lag official results. Missing payouts are shown as pending until the event posts.</p>
  </section>;
}
