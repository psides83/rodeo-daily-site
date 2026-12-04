"use client";

import { useHasInternalBack } from "../../components/internal-navigation";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { RodeoDetailView } from "../../components/rodeo-views";
import { eventCodes, events, fetchJson, mapDaysheets, mapResultRounds, mapWinners } from "../../lib/rodeo-data";
import type { ApiDaysheetResponse, ApiRodeoResults, DaysheetRow, EventName, LoadState, RodeoRow } from "../../lib/types";

type ScheduleRodeoClientProps = {
  rodeoId: number;
  initialRodeo: RodeoRow;
};

function eventParam(value: string | null): EventName {
  return events.includes(value as EventName) ? (value as EventName) : "Tie-Down Roping";
}

export function ScheduleRodeoClient({ rodeoId, initialRodeo }: ScheduleRodeoClientProps) {
  const router = useRouter();
  const hasInternalBack = useHasInternalBack();
  const searchParams = useSearchParams();
  const [event, setEvent] = useState<EventName>(() => eventParam(searchParams.get("event")));
  const [state, setState] = useState<LoadState>("idle");
  const [daysheetState, setDaysheetState] = useState<LoadState>("idle");
  const [daysheets, setDaysheets] = useState<DaysheetRow[]>([]);
  const [rodeo, setRodeo] = useState<RodeoRow>(initialRodeo);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    let loaded = false;
    setState("loading");
    async function loadWinners() {
      if (!rodeoId || cancelled || inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      try {
        const query = new URLSearchParams({ resource: "rodeo-results", rodeoId: String(rodeoId), live: "1" });
        const payload = await fetchJson<ApiRodeoResults>(`/api/rodeo?${query}`, { cache: "no-store" });
        const winners = mapWinners(payload, eventCodes[event]);
        const resultRounds = mapResultRounds(payload, eventCodes[event]);
        if (!cancelled) {
          setRodeo((current) => ({ ...current, winners, resultRounds }));
          loaded = true;
          setState("loaded");
        }
      } catch {
        if (!cancelled && !loaded) setState("error");
      } finally {
        inFlight = false;
      }
    }
    loadWinners();
    const timer = window.setInterval(loadWinners, 10000);
    window.addEventListener("focus", loadWinners);
    window.addEventListener("online", loadWinners);
    document.addEventListener("visibilitychange", loadWinners);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", loadWinners);
      window.removeEventListener("online", loadWinners);
      document.removeEventListener("visibilitychange", loadWinners);
    };
  }, [event, rodeoId]);

  useEffect(() => {
    let cancelled = false;
    async function loadDaysheets() {
      if (!rodeoId || !rodeo.hasDaysheets) return;
      setDaysheetState("loading");
      try {
        const query = new URLSearchParams({ resource: "daysheet", rodeoId: String(rodeoId) });
        const payload = await fetchJson<ApiDaysheetResponse>(`/api/rodeo?${query}`);
        if (!cancelled) {
          setDaysheets(mapDaysheets(payload));
          setDaysheetState("loaded");
        }
      } catch {
        if (!cancelled) setDaysheetState("error");
      }
    }
    loadDaysheets();
    return () => {
      cancelled = true;
    };
  }, [rodeo.hasDaysheets, rodeoId]);

  return (
    <RodeoDetailView
      rodeo={rodeo}
      state={state}
      daysheetState={daysheetState}
      daysheets={daysheets}
      event={event}
      setEvent={setEvent}
      source="schedule"
      onBack={hasInternalBack ? () => router.back() : undefined}
    />
  );
}
