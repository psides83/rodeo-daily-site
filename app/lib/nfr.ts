export const currentNfrSeason = "2026";
export const currentNfrSeasonLabel = `${currentNfrSeason} NFR`;
export const currentNfrRodeoId = 18296;
export const officialNfrUrl = "https://www.nfrexperience.com/performance-times";

export function nfrFeedUrl(resource: "standings" | "results" | "projectedstandings", event = "BB") {
  const url = new URL(`https://d1kfpvgfupbmyo.cloudfront.net/services/nfr.ashx/${resource}`);
  url.searchParams.set("id", String(currentNfrRodeoId));
  if (resource !== "results") url.searchParams.set("event", ["TRHD", "TRHL"].includes(event) ? "TR" : event);
  // Force a fresh cache key through upstream CDN layers, including previously cached responses.
  url.searchParams.set("_fresh", String(Date.now()));
  return url;
}
