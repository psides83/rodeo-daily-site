export const fantasyEvents = { BB: 'Bareback Riding', SW: 'Steer Wrestling', TRHD: 'Team Roping · Header', TRHL: 'Team Roping · Heeler', SB: 'Saddle Bronc Riding', TD: 'Tie-Down Roping', GB: 'Barrel Racing', BR: 'Bull Riding' };
export type FantasyEvent = keyof typeof fantasyEvents;
export const fantasyCap = 650000;
export const fantasyDeadline = '2026-12-04T01:45:00Z';
export type FantasyAthlete = { id: number; contestantId?: number; event: FantasyEvent; name: string; rank: number; cost: number };
export type FantasyTeam = { id: string; name: string; picks: Record<FantasyEvent, number> };
export type FantasyLeague = { roster: FantasyAthlete[]; teams: FantasyTeam[]; locked: boolean };
export const emptyLeague: FantasyLeague = { roster: [], teams: [], locked: false };
export const fantasyMoney = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(n);
export function validateTeam(team: FantasyTeam, roster: FantasyAthlete[]) {
  if (!team.name?.trim() || team.name.length > 80) throw new Error('Enter a player name of 1–80 characters.');
  const picks = Object.keys(fantasyEvents).map(event => roster.find(a => a.event === event && a.id === team.picks?.[event as FantasyEvent]));
  if (picks.some(a => !a)) throw new Error('Pick one contestant in each of the eight events.');
  if (picks.reduce((sum, a) => sum + a!.cost, 0) > fantasyCap) throw new Error('This team exceeds the $650,000 salary cap.');
}
export type FantasyPerformance = { PayoffSource?: string; PayoffSourceUrl?: string; Payoff?: number; Place?: number; Score?: number | null; Time?: number | null; periodLabel?: string; Contestant?: { ContestantId?: number; FirstName?: string; LastName?: string }[] };
export function fantasyEarnings(events: Record<string, Record<string, FantasyPerformance[]>>, round: string) {
  const totals: Record<string, number> = {};
  for (const [event, groups] of Object.entries(events)) {
    for (const [key, rows] of Object.entries(groups)) {
      // Only explicit rounds and average groups; ignore summary/total groups.
      const average = /^(0|average|avg)$/i.test(key);
      if (round !== 'all' ? (round === '0' ? !average : key !== round) : !(average || /^(10|[1-9])$/.test(key))) continue;
      for (const row of rows) {
        const payoff = Number(row.Payoff);
        if (!Number.isFinite(payoff) || payoff < 0) continue;
        for (const contestant of row.Contestant ?? []) {
          if (!contestant.ContestantId) continue;
          const scoreKey = `${event}:${contestant.ContestantId}`;
          totals[scoreKey] = (totals[scoreKey] ?? 0) + Math.round(payoff * 100);
        }
      }
    }
  }
  return totals;
}
