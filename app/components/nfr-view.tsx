"use client";

import { useCallback, useRef, useState } from "react";
import { useResultsRefresh } from "../lib/use-results-refresh";
import { currentNfrRodeoId, currentNfrSeasonLabel, officialNfrUrl } from "../lib/nfr";
import { nfrMoneyLeaders } from "../lib/nfr-earnings";
import { mapNfrStandings } from "../lib/rodeo-data";
import type { ApiNfrStandingsResponse, NfrContestant } from "../lib/types";

type Projection = { Id: number; ContestantId: number; FirstName: string; LastName: string; EventType: string; WhatIfRank: number; CurrentGo: number; AveragePlace: number; AverageScore: string };
type Performance = { EventType: string; GoRound: number; Place: number; Score: number | null; Time: number | null; Payoff: number; Contestant: { ContestantId: number; FirstName: string; LastName: string }[]; StockName?: string; ContractorName?: string };
type Results = { RodeoId: number; Events: Record<string, Record<string, Performance[]>> | null };
type Feed<T> = { error?: unknown; data?: { data?: T; last_updated?: string } };
type View = "Average" | "Round Results" | "Top Earners" | "Projected World";
type Snapshot = { key: string; value: NfrContestant[] | Projection[] | Results; results: Results; retrieved: string };
const events = { BB: "Bareback Riding", SW: "Steer Wrestling", TR: "Team Roping", SB: "Saddle Bronc Riding", TD: "Tie-Down Roping", GB: "Barrel Racing", BR: "Bull Riding" };
const ranked = (value: unknown) => Number(value) > 0 ? Number(value) : Number.MAX_SAFE_INTEGER;
const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);

export function NfrStandingsView() {
  const [event, setEvent] = useState("BB");
  const [view, setView] = useState<View>("Average");
  const [earningsScope, setEarningsScope] = useState("event");
  const [sort, setSort] = useState("Average");
  const [round, setRound] = useState(1);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const cache = useRef(new Map<string, Snapshot>());
  const [status, setStatus] = useState<{ key: string; loading: boolean; error: boolean }>({ key: "", loading: true, error: false });
  const key = `${view}:${event}`;
  const active = snapshot?.key === key ? snapshot : null;
  const loading = status.key !== key || status.loading;
  const error = status.key === key && status.error;

  const load = useCallback(async (signal: AbortSignal) => {
    setSnapshot(cache.current.get(key) ?? null);
    setStatus({ key, loading: true, error: false });
    try {
      const resource = view === "Average" ? "nfr-standings" : view === "Projected World" ? "nfr-projections" : "nfr-results";
      const fetchFeed = async (resource: string) => {
        const response = await fetch(`/api/rodeo?${new URLSearchParams({ resource, event, _fresh: String(Date.now()) })}`, { signal, cache: "no-store" });
        if (!response.ok) throw new Error("Unavailable");
        const feed = await response.json() as Feed<unknown>;
        if (feed.error || feed.data?.data == null) throw new Error("Unavailable");
        return feed;
      };
      const [feed, resultFeed] = await Promise.all([
        fetchFeed(resource),
        resource === "nfr-results" ? Promise.resolve(null) : fetchFeed("nfr-results")
      ]);
      if (signal.aborted) return;
      const results = (resultFeed ?? feed).data!.data as Results;
      if (Number(results.RodeoId) !== currentNfrRodeoId || (results.Events != null && (typeof results.Events !== "object" || Array.isArray(results.Events)))) throw new Error("Wrong NFR");
      let value: Snapshot["value"];
      if (view === "Round Results" || view === "Top Earners") {
        value = results;
        const rounds = Object.entries(results.Events?.[event] ?? {}).filter(([r, rows]) => Number(r) >= 1 && Number(r) <= 10 && rows.length > 0).map(([r]) => Number(r));
        if (!cache.current.has(key)) setRound(rounds.length ? Math.max(...rounds) : 1);
      } else {
        if (!Array.isArray(feed.data!.data)) throw new Error("Unavailable");
        value = view === "Average" ? mapNfrStandings(feed as ApiNfrStandingsResponse) : feed.data!.data as Projection[];
      }
      if (signal.aborted) return;
      const next = { key, value, results, retrieved: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) };
      cache.current.set(key, next);
      setSnapshot(next);
      setStatus({ key, loading: false, error: false });
    } catch {
      if (!signal.aborted || signal.reason === "timeout") setStatus({ key, loading: false, error: true });
    }
  }, [key, event, view]);
  const refresh = useResultsRefresh(load);

  const standings = view === "Average" && active ? [...active.value as NfrContestant[]].sort((a, b) => ranked(sort === "Average" ? a.averagePlace : a.worldPlace) - ranked(sort === "Average" ? b.averagePlace : b.worldPlace) || a.name.localeCompare(b.name)) : [];
  const projections = view === "Projected World" && active ? [...active.value as Projection[]].sort((a, b) => ranked(a.WhatIfRank) - ranked(b.WhatIfRank) || `${a.LastName}`.localeCompare(`${b.LastName}`)) : [];
  const performances = view === "Round Results" && active ? [...((active.value as Results).Events?.[event]?.[String(round)] ?? [])].sort((a, b) => ranked(a.Place) - ranked(b.Place)) : [];
  const earnings = active ? nfrMoneyLeaders(active.results.Events, event) : [];
  const earningsById = new Map(earnings.map(athlete => [athlete.id, athlete.cents]));
  const moneyLeaders = view === "Top Earners" && active ? nfrMoneyLeaders(active.results.Events, earningsScope === "all" ? undefined : event) : [];
  const earningsLabel = (id: number) => `NFR earnings: ${money((earningsById.get(id) ?? 0) / 100)}`;
  const count = standings.length + projections.length + performances.length + moneyLeaders.length;
  const currentRound = Math.max(0, ...standings.map(row => row.currentRound), ...projections.map(row => Number(row.CurrentGo) || 0), ...Object.values(active?.results.Events ?? {}).flatMap(groups => Object.entries(groups).filter(([period, rows]) => /^(10|[1-9])$/.test(period) && rows.length).map(([period]) => Number(period))));

  return <div className="nfr-view">
    <section className="app-card nfr-info-card">
      <span className="nfr-eyebrow">LAS VEGAS · TEN ROUNDS</span>
      <h2>{currentNfrSeasonLabel}</h2>
      <p className="nfr-date">December 3–12 · Thomas &amp; Mack Center</p>
      <p>Follow the average, each night’s results, NFR money leaders, and the projected world-title race.</p>
      <details><summary>Plan your NFR</summary><p>Round 1 is December 3, with one round each night through Round 10 on December 12. Check the official schedule for performance times and event details.</p><a href={officialNfrUrl} target="_blank" rel="noreferrer">Official NFR schedule &amp; details</a></details>
    </section>
    <section className="app-card nfr-controls" aria-label="NFR controls">
      <label>Event<select value={event} onChange={e => setEvent(e.target.value)}>{Object.entries(events).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
      <div className="nfr-tabs" role="group" aria-label="NFR view">{(["Average", "Round Results", "Top Earners", "Projected World"] as View[]).map(tab => <button key={tab} type="button" aria-pressed={view === tab} onClick={() => setView(tab)}>{tab}</button>)}</div>
      <div className="nfr-toolbar">
        {view === "Average" ? <label>Rank by<select value={sort} onChange={e => setSort(e.target.value)}><option>Average</option><option>World Standings</option></select></label> : null}
        {view === "Round Results" ? <label>Round<select value={round} onChange={e => setRound(Number(e.target.value))}>{Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>Round {i + 1}</option>)}</select></label> : null}
        {view === "Top Earners" ? <label>Rank earnings<select value={earningsScope} onChange={e => setEarningsScope(e.target.value)}><option value="event">Selected event</option><option value="all">All events</option></select></label> : null}
        <button type="button" className="nfr-refresh" disabled={loading} onClick={() => void refresh()}>{loading ? "Refreshing…" : "Refresh"}</button>
      </div>
    </section>
    <div className="nfr-feed-status" aria-live="polite" role="status">
      {active ? <span>{view === "Round Results" ? `Round ${round}` : currentRound > 0 ? `Results through Round ${currentRound}` : "Before Round 1"} · Checked {active.retrieved}</span> : null}
      {error ? <p>Couldn’t refresh {view.toLowerCase()}.{active ? " Showing previously retrieved data for this event." : " Please try again."}</p> : null}
    </div>
    {loading && !active ? <div className="app-card nfr-empty" role="status">Loading {view.toLowerCase()}…</div> : !count ? <section className="app-card nfr-empty"><h3>{error ? "NFR feed unavailable" : view === "Round Results" ? `Round ${round} results coming soon` : view === "Top Earners" ? "NFR earnings coming soon" : "Standings coming soon"}</h3><p>{error ? "We couldn’t load the NFR feed. Use Refresh to try again." : "Qualifiers, rankings, and results will appear when the official feed posts them."}</p><a href={officialNfrUrl} target="_blank" rel="noreferrer">Official NFR schedule &amp; details</a></section> : null}
    <div className="nfr-card-list" key={key} aria-label={view === "Top Earners" ? "NFR earnings leaders" : undefined}>
      {moneyLeaders.map(athlete => <article className="app-card nfr-contestant-card" key={athlete.id}><div className="nfr-contestant-main"><span className="nfr-world-place" aria-label="NFR earnings rank">{athlete.place}</span><div><h3>{athlete.name}</h3><p>{athlete.events.map(code => events[code as keyof typeof events] ?? code).join(" · ")}</p><p className="nfr-earnings-total">{money(athlete.cents / 100)}</p></div></div></article>)}
      {standings.map(row => <article className="app-card nfr-contestant-card" key={row.id}>
        <div className="nfr-contestant-main"><span className="nfr-world-place" aria-label={sort === "Average" ? "Average rank" : "World rank"}>{(sort === "Average" ? row.currentRound > 0 && row.averagePlace : row.worldPlace) || "—"}</span><div><h3>{row.name}</h3><p>{row.averageDisplayValue}</p><p>{earningsLabel(row.contestantId)}</p></div></div>
        <details className="nfr-round-details"><summary>Round results</summary><div className="nfr-round-grid">{row.rounds.map(result => <div className={result.pending ? "nfr-round pending" : "nfr-round"} key={result.round}><span>Round {result.round}</span><strong>{result.displayValue}</strong></div>)}</div></details>
      </article>)}
      {projections.map(row => <article className="app-card nfr-contestant-card" key={row.Id || `${row.ContestantId}-${row.EventType}`}><div className="nfr-contestant-main"><span className="nfr-world-place">{Number(row.WhatIfRank) || "—"}</span><div><h3>{row.FirstName} {row.LastName}</h3><p>Projected world rank · {row.EventType}</p><p>{earningsLabel(row.ContestantId)}</p><p>{Number(row.CurrentGo) > 0 ? `Average: ${Number(row.AveragePlace) || "—"} · ${row.AverageScore || "—"}` : "Awaiting Round 1"}</p></div></div></article>)}
      {performances.map((row, i) => <article className="app-card nfr-contestant-card" key={`${row.GoRound}-${row.Contestant?.map(a => a.ContestantId).join("-")}-${i}`}><div className="nfr-contestant-main"><span className="nfr-world-place">{Number(row.Place) || "—"}</span><div><h3>{row.Contestant?.map(a => `${a.FirstName} ${a.LastName}`).join(" / ") || "Contestant"}</h3><p>{performanceValue(row)}{Number(row.Payoff) > 0 ? ` · ${money(Number(row.Payoff))}` : ""}</p>{row.StockName ? <p>{row.StockName}{row.ContractorName ? ` · ${row.ContractorName}` : ""}</p> : null}</div></div></article>)}
    </div>
    <p className="nfr-explainer">{view === "Top Earners" ? "Ranked by posted NFR round and average prize money. Season earnings and qualification bonuses are excluded. Team roping payouts count for each contestant; equal earnings share a rank. Totals may change as payouts are posted." : view === "Projected World" ? "Projected world standings are estimates from the feed, not final championship results." : view === "Average" ? "The average ranks combined scores or times across rounds. World standings reflect season earnings. Pending rounds have not been completed; awaiting results have not been posted." : "Round placings, scores or times, and payouts appear as they are posted. Times are in seconds; roughstock scores are in points."}</p>
  </div>;
}

function performanceValue(row: Performance) {
  const rough = ["BB", "SB", "BR"].includes(row.EventType?.toUpperCase());
  const raw = rough ? row.Score : row.Time;
  if (raw == null || String(raw).trim() === "") return "Awaiting result";
  const value = Number(raw);
  if (!Number.isFinite(value)) return "Awaiting result";
  return value > 0 ? `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${rough ? "pts" : "s"}` : rough ? "No score" : "No time";
}
