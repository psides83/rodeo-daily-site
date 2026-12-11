import type { FantasyAthlete, FantasyPerformance } from './fantasy-nfr';
import type { ApiNfrContestant } from './types';
import type { ResultEvents } from './fantasy-leaderboard';
export type EventResultRow = FantasyPerformance & { averageDisplay?: string; missingResult?: boolean; roundEarnings?: number; averageEarnings?: number };
const isAverage = (key: string) => /^(0|avg|average)$/i.test(key);
const ids = (row: FantasyPerformance) => (row.Contestant ?? []).map(c => Number(c.ContestantId));
const identity = (row: FantasyPerformance) => ids(row).sort((a,b) => a-b).join(':');
const place = (row: FantasyPerformance) => Number(row.Place) > 0 ? Number(row.Place) : Number.MAX_SAFE_INTEGER;

// Display-only completion: added average rows never enter fantasy payout calculations.
export function fantasyEventResults(events: ResultEvents, event: string, period: string, roster: FantasyAthlete[], averages: ApiNfrContestant[] = []): EventResultRow[] {
  const groups = events[event] ?? {};
  const rounds = Object.entries(groups).filter(([key]) => /^(10|[1-9])$/.test(key));
  if (period === 'all') {
    const contestants = new Map<number, { row: EventResultRow; rounds: number; average: number }>();
    for (const athlete of roster.filter(a => event === 'TR' ? a.event.startsWith('TR') : a.event === event)) {
      const id = athlete.contestantId ?? athlete.id;
      contestants.set(id, { row: { Contestant: [{ ContestantId: id }], periodLabel: 'Overall' }, rounds: 0, average: 0 });
    }
    const seenAverage = new Set<number>();
    for (const [key, performances] of Object.entries(groups)) {
      if (!isAverage(key) && !/^(10|[1-9])$/.test(key)) continue;
      for (const performance of performances) {
        const amount = Number(performance.Payoff);
        const cents = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0;
        for (const contestant of performance.Contestant ?? []) {
          const id = Number(contestant.ContestantId);
          if (!Number.isSafeInteger(id) || id <= 0 || (isAverage(key) && seenAverage.has(id))) continue;
          if (isAverage(key)) seenAverage.add(id);
          const entry = contestants.get(id) ?? { row: { Contestant: [contestant], periodLabel: 'Overall' }, rounds: 0, average: 0 };
          entry.row.Contestant = [contestant];
          if (cents > 0 && performance.PayoffSourceUrl) {
            entry.row.PayoffSource = performance.PayoffSource;
            entry.row.PayoffSourceUrl = performance.PayoffSourceUrl;
          }
          if (isAverage(key)) entry.average += cents;
          else entry.rounds += cents;
          contestants.set(id, entry);
        }
      }
    }
    const ordered = [...contestants.values()].sort((a,b) => (b.rounds + b.average) - (a.rounds + a.average) || identity(a.row).localeCompare(identity(b.row), undefined, { numeric: true }));
    return ordered.map(entry => ({ ...entry.row, roundEarnings: entry.rounds / 100, averageEarnings: entry.average / 100, Payoff: (entry.rounds + entry.average) / 100, Place: ordered.findIndex(other => other.rounds + other.average === entry.rounds + entry.average) + 1 }));
  }
  const averageRows = new Map<string, EventResultRow>();
  for (const [key, rows] of Object.entries(groups)) {
    if (isAverage(key)) for (const row of rows) averageRows.set(identity(row), { ...row, periodLabel: 'Average' });
  }
  if (period === '0') {
    // Real round entries supply roping partnerships, rather than guessing partners from average rank.
    const pairRows = [...rounds].sort(([a],[b]) => Number(b)-Number(a)).flatMap(([,rows]) => rows);
    const needed = averages.filter(a => event !== 'TR' || a.EventType !== 'TRHL');
    for (const average of needed) {
      const id = Number(average.ContestantId);
      if (!Number.isSafeInteger(id) || id <= 0) continue;
      const existing = [...averageRows.values()].find(row => ids(row).includes(id));
      const pair = event === 'TR' ? pairRows.find(row => ids(row).includes(id)) : undefined;
      const contestants = existing?.Contestant ?? pair?.Contestant ?? [{ ContestantId: id, FirstName: average.FirstName, LastName: average.LastName }];
      const row: EventResultRow = { ...existing, Contestant: contestants, periodLabel: 'Average', missingResult: !existing, Place: Number(average.AveragePlace) > 0 ? Number(average.AveragePlace) : existing?.Place };
      const [total, count] = String(average.AverageScore ?? '').split('/');
      if (total && Number.isFinite(Number(total))) {
        const roughstock = ['BB','SB','BR'].includes(event);
        row.averageDisplay = `${Number(total)} ${roughstock ? 'pts' : 's'}${count ? ` / ${count} ${roughstock ? 'rides' : 'runs'}` : ''}`;
      }
      averageRows.set(identity(row), row);
    }
    for (const athlete of roster.filter(a => event === 'TR' ? a.event === 'TRHD' : a.event === event)) {
      const id = athlete.contestantId ?? athlete.id;
      if ([...averageRows.values()].some(row => ids(row).includes(id))) continue;
      const pair = event === 'TR' ? pairRows.find(row => ids(row).includes(id)) : undefined;
      const row: EventResultRow = { Contestant: pair?.Contestant ?? [{ ContestantId: id }], periodLabel: 'Average', missingResult: true };
      averageRows.set(identity(row), row);
    }
  }
  const selectedRounds = rounds.filter(([key]) => key === period).flatMap(([key, rows]) => rows.map(row => ({ ...row, periodLabel: `Round ${key}` })));
  const rows = period === '0' ? [...averageRows.values()] : selectedRounds;
  return rows.sort((a,b) => place(a)-place(b) || (a.periodLabel ?? '').localeCompare(b.periodLabel ?? '', undefined, { numeric: true }) || identity(a).localeCompare(identity(b), undefined, { numeric: true }));
}
