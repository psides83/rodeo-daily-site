import { currentNfrRodeoId } from './nfr';

export const bullRoundOneSource = 'https://www.nfrexperience.com/news/stetson-wright-shows-out-on-opening-night-of-nfr';
export const nfrPayoutScheduleSource = 'https://nfrexperience.com/news/2026-national-finals-rodeo-adjusts-winning-payoffs-for-each-go-round-average-payoff-remains-the-same';
// Official 2026 eight-place schedule plus $456.78 ground money per qualified ride.
// The official recap confirms Hutchings' $34,350.03 total; API places 6/7 confirm the same ground money.
// Scoped to the seven verified Round 1 identities, scores, and places. Never infer future rounds.
const bullRoundOne = [
  { id: 100747, place: 1, score: 88.5, cents: 3435003 },
  { id: 113900, place: 2, score: 88.25, cents: 2795508 },
  { id: 113876, place: 3, score: 87.75, cents: 2219962 },
  { id: 110689, place: 4, score: 87.25, cents: 1644416 },
  { id: 108538, place: 5, score: 85.25, cents: 1196769 },
  { id: 96898, place: 6, score: 84.25, cents: 877022 },
  { id: 109350, place: 7, score: 81, cents: 621223 }
];
type PayoutRow = { Payoff?: number; Place?: number; Score?: number | null; Contestant?: { ContestantId?: number }[]; PayoffSource?: string; PayoffSourceUrl?: string };
type Detail = { RodeoId?: number; Events?: Record<string, Record<string, PayoutRow[]> | undefined> | null };
export function correctNfrPayouts<T extends Detail>(detail: T): T {
  const rows = detail.Events?.BR?.['1'];
  if (Number(detail.RodeoId) !== currentNfrRodeoId || !rows) return detail;
  const matches = (row: PayoutRow, expected: typeof bullRoundOne[number]) => row.Contestant?.length === 1 && Number(row.Contestant[0].ContestantId) === expected.id && Number(row.Place) === expected.place && Number(row.Score) === expected.score;
  if (!bullRoundOne.every(expected => rows.filter(row => matches(row, expected)).length === 1)) return detail;
  const corrected = rows.map(row => {
    if (Number(row.Payoff) > 0) return row;
    const expected = bullRoundOne.find(value => matches(row, value));
    return expected ? { ...row, Payoff: expected.cents / 100, PayoffSource: 'official-round-report', PayoffSourceUrl: bullRoundOneSource } : row;
  });
  return { ...detail, Events: { ...detail.Events, BR: { ...detail.Events!.BR, '1': corrected } } };
}
