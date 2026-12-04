import { correctNfrPayouts } from "./nfr-payouts";
import { currentNfrRodeoId, nfrFeedUrl } from "./nfr";
import type { ApiRodeoResults } from "./types";

// The general PRCA feed can contain only an unpaid average during the NFR.
// Use the same round-by-round feed as the NFR page for that rodeo.
export async function fetchRodeoResults(rodeoId: number): Promise<ApiRodeoResults> {
  const isNfr = rodeoId === currentNfrRodeoId;
  const url = isNfr
    ? nfrFeedUrl("results")
    : new URL("https://d1kfpvgfupbmyo.cloudfront.net/services/pro_rodeo.ashx/results");
  if (!isNfr) url.searchParams.set("rodeoid", String(rodeoId));

  const response = await fetch(url, {
    cache: "no-store",
    headers: { "Cache-Control": "no-cache", Pragma: "no-cache" }
  });
  if (!response.ok) throw new Error(`Rodeo service returned ${response.status}`);
  const payload = await response.json();
  if (payload.error) throw new Error("Rodeo results unavailable");
  if (!isNfr) return payload as ApiRodeoResults;

  const detail = payload.data?.data;
  if (!detail?.Events) throw new Error("NFR results unavailable");
  return { data: [correctNfrPayouts(detail)] };
}
