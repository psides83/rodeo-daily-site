import { fantasyEarnings, type FantasyAthlete, type FantasyPerformance, type FantasyTeam } from './fantasy-nfr';
export type ResultEvents = Record<string, Record<string, FantasyPerformance[]>>;
export function periodHasResults(events: ResultEvents, period: string): boolean {
  return Object.values(events).some(groups => Object.entries(groups).some(([key, rows]) => rows.length > 0 && (period === 'all' ? /^(0|average|avg|10|[1-9])$/i.test(key) : period === '0' ? /^(0|average|avg)$/i.test(key) : key === period)));
}
export function scoreTeam(team: FantasyTeam, earnings: Record<string, number>, roster: FantasyAthlete[] = []) {
  return Object.entries(team.picks).reduce((sum, [event, id]) => sum + (earnings[`${event.startsWith('TR') ? 'TR' : event}:${roster.find(a => a.event === event && a.id === id)?.contestantId ?? id}`] ?? 0), 0);
}
function ranked(teams: FantasyTeam[], events: ResultEvents, period: string, roster: FantasyAthlete[] = []) {
  const totals = fantasyEarnings(events, period);
  const ordered = teams.map(team => ({ team, cents: scoreTeam(team, totals, roster) })).sort((a,b) => b.cents - a.cents || a.team.name.localeCompare(b.team.name));
  return ordered.map(row => ({ ...row, rank: ordered.findIndex(other => other.cents === row.cents) + 1 }));
}
export function buildLeaderboard(teams: FantasyTeam[], events: ResultEvents, period: string, roster: FantasyAthlete[] = []) {
  const latest = Math.max(0, ...Object.values(events).flatMap(groups => Object.entries(groups).filter(([key, rows]) => /^(10|[1-9])$/.test(key) && rows.length).map(([key]) => Number(key))));
  const target = period === 'all' || period === '0' ? latest : Number(period);
  const before: ResultEvents = {}, after: ResultEvents = {};
  for (const [event, groups] of Object.entries(events)) {
    before[event] = Object.fromEntries(Object.entries(groups).filter(([key]) => Number(key) >= 1 && Number(key) < target));
    after[event] = Object.fromEntries(Object.entries(groups).filter(([key]) => Number(key) >= 1 && Number(key) <= target));
  }
  const hasPrevious = period !== '0' && periodHasResults(before, 'all') && periodHasResults(events, String(target));
  const prior = ranked(teams, before, 'all', roster);
  const current = ranked(teams, after, 'all', roster);
  return ranked(teams, events, period, roster).map(row => ({ ...row, hasPrevious, movement: hasPrevious ? (prior.find(p => p.team.id === row.team.id)!.rank - (period === 'all' ? row.rank : current.find(p => p.team.id === row.team.id)!.rank)) : 0 }));
}
