import type { ApiRound } from "./types";

export type NfrMoneyLeader = {
  id: number;
  name: string;
  cents: number;
  events: string[];
  place: number;
};

// Count only NFR go-round and average prize money, never season totals or bonuses.
export function nfrMoneyLeaders(events: Record<string, Record<string, Array<Pick<ApiRound, "GoRoundLabel" | "Contestant" | "Payoff">>>> | null | undefined, event?: string): NfrMoneyLeader[] {
  const leaders = new Map<number, Omit<NfrMoneyLeader, "place">>();
  for (const [code, groups] of Object.entries(events ?? {})) {
    const normalized = ["TRHD", "TRHL"].includes(code) ? "TR" : code;
    if (event && normalized !== event) continue;
    if (normalized === "TR" && code !== "TR" && events?.TR) continue;
    for (const [period, rows] of Object.entries(groups)) {
      const isRound = /^(10|[1-9])$/.test(period);
      const isAverage = /^(0|avg|average)$/i.test(period) || rows.some(row => /^(avg|average)$/i.test(row.GoRoundLabel?.trim() ?? ""));
      if (!isRound && !isAverage) continue;
      for (const row of rows) {
        const payoff = Number(row.Payoff);
        if (!Number.isFinite(payoff) || payoff <= 0) continue;
        const seen = new Set<number>();
        for (const athlete of row.Contestant ?? []) {
          const id = athlete.ContestantId;
          if (!id || seen.has(id)) continue;
          seen.add(id);
          const name = `${athlete.NickName || athlete.FirstName || ""} ${athlete.LastName || ""}`.trim() || "Contestant";
          const current = leaders.get(id) ?? { id, name, cents: 0, events: [] };
          current.cents += Math.round(payoff * 100);
          if (!current.events.includes(normalized)) current.events.push(normalized);
          leaders.set(id, current);
        }
      }
    }
  }
  const sorted = [...leaders.values()].sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
  let place = 0;
  return sorted.map((athlete, index) => {
    if (!index || sorted[index - 1].cents !== athlete.cents) place = index + 1;
    return { ...athlete, place };
  });
}
